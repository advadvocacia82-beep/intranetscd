import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { adminClient, isUserAdmin } from "../_shared/drive-global.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const GOOGLE_CLIENT_ID = Deno.env.get("GOOGLE_CLIENT_ID")!;
const GOOGLE_CLIENT_SECRET = Deno.env.get("GOOGLE_CLIENT_SECRET")!;
const SCOPES = ["https://www.googleapis.com/auth/drive", "https://www.googleapis.com/auth/userinfo.email"].join(" ");
const CALLBACK_PATH = "/auth/google/drive/callback";

function validateRedirectUri(uri: string | null | undefined): string | null {
  if (!uri) return null;
  try {
    const u = new URL(uri);
    if (u.protocol !== "https:") return null;
    if (u.pathname !== CALLBACK_PATH) return null;
    const host = u.hostname;
    if (host.endsWith(".lovable.app") || host.endsWith(".lovableproject.com")) {
      return `${u.protocol}//${u.host}${u.pathname}`;
    }
    return null;
  } catch { return null; }
}

async function getUserId(req: Request): Promise<string | null> {
  const authHeader = req.headers.get("Authorization");
  if (!authHeader) return null;
  const token = authHeader.replace("Bearer ", "");
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!);
  const { data, error } = await sb.auth.getUser(token);
  if (error || !data?.user) return null;
  return data.user.id;
}

function jsonError(status: number, msg: string) {
  return new Response(JSON.stringify({ error: msg }), {
    status, headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  const url = new URL(req.url);
  const action = url.searchParams.get("action");

  try {
    // ───────── STATUS (qualquer usuário aprovado) ─────────
    if (action === "status") {
      const userId = await getUserId(req);
      if (!userId) {
        return new Response(JSON.stringify({ connected: false }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const sb = adminClient();

      // Checa aprovação passando userId explicitamente (evita auth.uid()=NULL c/ service role)
      const { data: approved } = await sb.rpc("is_approved", { _user_id: userId });
      const isAdmin = await isUserAdmin(userId);
      if (!approved && !isAdmin) {
        return new Response(JSON.stringify({ connected: false, is_admin: false }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Lê estado global direto da tabela (service role bypassa RLS)
      const { data: row } = await sb
        .from("system_integrations")
        .select("refresh_token, connected_email, folder_id")
        .eq("provider", "google_drive")
        .maybeSingle();

      return new Response(JSON.stringify({
        connected: !!row?.refresh_token,
        email: row?.connected_email ?? null,
        folder_id: row?.folder_id ?? null,
        is_admin: isAdmin,
      }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    // ───────── AUTHORIZE (admin only) ─────────
    if (action === "authorize") {
      const userId = await getUserId(req);
      if (!userId) return jsonError(401, "Unauthorized");
      if (!(await isUserAdmin(userId))) return jsonError(403, "Apenas administradores podem conectar o Google Drive");

      let redirectUri: string | null = null;
      if (req.method === "POST") {
        const body = await req.json().catch(() => ({}));
        redirectUri = validateRedirectUri(body.redirect_uri);
      } else {
        redirectUri = validateRedirectUri(url.searchParams.get("redirect_uri"));
      }
      if (!redirectUri) return jsonError(400, "redirect_uri inválido. Domínio precisa ser *.lovable.app.");

      const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
      authUrl.searchParams.set("client_id", GOOGLE_CLIENT_ID);
      authUrl.searchParams.set("redirect_uri", redirectUri);
      authUrl.searchParams.set("response_type", "code");
      authUrl.searchParams.set("scope", SCOPES);
      authUrl.searchParams.set("access_type", "offline");
      authUrl.searchParams.set("prompt", "consent");
      authUrl.searchParams.set("include_granted_scopes", "true");
      return new Response(JSON.stringify({ url: authUrl.toString() }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // ───────── CALLBACK (admin only) ─────────
    if (action === "callback") {
      const userId = await getUserId(req);
      if (!userId) return jsonError(401, "Unauthorized");
      if (!(await isUserAdmin(userId))) return jsonError(403, "Apenas administradores podem conectar o Google Drive");

      const body = await req.json();
      const code = body.code;
      const redirectUri = validateRedirectUri(body.redirect_uri);
      if (!code) return jsonError(400, "Missing code");
      if (!redirectUri) return jsonError(400, "redirect_uri inválido no callback");

      const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          code,
          client_id: GOOGLE_CLIENT_ID,
          client_secret: GOOGLE_CLIENT_SECRET,
          redirect_uri: redirectUri,
          grant_type: "authorization_code",
        }),
      });
      const tokenData = await tokenRes.json();
      if (tokenData.error) {
        console.error("[drive-auth] token error:", tokenData);
        return jsonError(400, tokenData.error_description || tokenData.error);
      }

      const sb = adminClient();

      // refresh_token (Google só envia na primeira autorização — preservar se faltar)
      let refreshToken = tokenData.refresh_token;
      if (!refreshToken) {
        const { data: existing } = await sb
          .from("system_integrations")
          .select("refresh_token")
          .eq("provider", "google_drive")
          .maybeSingle();
        refreshToken = existing?.refresh_token;
        if (!refreshToken) {
          return jsonError(400, "Refresh token ausente. Revogue o app em myaccount.google.com e tente novamente.");
        }
      }

      // Descobrir email da conta conectada
      let connectedEmail: string | null = null;
      try {
        const uRes = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", {
          headers: { Authorization: `Bearer ${tokenData.access_token}` },
        });
        const u = await uRes.json();
        connectedEmail = u?.email ?? null;
      } catch (_) { /* noop */ }

      const expiresAt = new Date(Date.now() + tokenData.expires_in * 1000).toISOString();

      const { error: upsertErr } = await sb
        .from("system_integrations")
        .upsert({
          provider: "google_drive",
          access_token: tokenData.access_token,
          refresh_token: refreshToken,
          expires_at: expiresAt,
          connected_email: connectedEmail,
          connected_by_user_id: userId,
          updated_at: new Date().toISOString(),
        }, { onConflict: "provider" });

      if (upsertErr) {
        console.error("[drive-auth] upsert error:", upsertErr);
        return jsonError(500, "Failed to save tokens");
      }
      return new Response(JSON.stringify({ success: true, email: connectedEmail }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // ───────── DISCONNECT (admin only) ─────────
    if (action === "disconnect") {
      const userId = await getUserId(req);
      if (!userId) return jsonError(401, "Unauthorized");
      if (!(await isUserAdmin(userId))) return jsonError(403, "Apenas administradores podem desconectar o Google Drive");

      const sb = adminClient();
      const { data: row } = await sb
        .from("system_integrations")
        .select("access_token")
        .eq("provider", "google_drive")
        .maybeSingle();
      if (row?.access_token) {
        try { await fetch(`https://oauth2.googleapis.com/revoke?token=${row.access_token}`, { method: "POST" }); }
        catch (_) { /* noop */ }
      }
      await sb.from("system_integrations").delete().eq("provider", "google_drive");
      return new Response(JSON.stringify({ success: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return jsonError(400, "Invalid action");
  } catch (err) {
    console.error("[drive-auth] error:", err);
    return jsonError(500, (err as Error).message);
  }
});
