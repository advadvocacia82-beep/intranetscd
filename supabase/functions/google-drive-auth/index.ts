import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const GOOGLE_CLIENT_ID = Deno.env.get("GOOGLE_CLIENT_ID")!;
const GOOGLE_CLIENT_SECRET = Deno.env.get("GOOGLE_CLIENT_SECRET")!;
const SCOPES = ["https://www.googleapis.com/auth/drive"].join(" ");
const CALLBACK_PATH = "/auth/google/drive/callback";

// Allowlist: apenas domínios *.lovable.app são aceitos como redirect_uri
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
  } catch {
    return null;
  }
}

async function getUserId(req: Request): Promise<string | null> {
  const authHeader = req.headers.get("Authorization");
  if (!authHeader) return null;
  const token = authHeader.replace("Bearer ", "");
  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_ANON_KEY")!,
  );
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data?.user) return null;
  return data.user.id;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  const url = new URL(req.url);
  const action = url.searchParams.get("action");

  try {
    if (action === "authorize") {
      // redirect_uri vem do client (preview, prod ou custom)
      let redirectUri: string | null = null;
      if (req.method === "POST") {
        const body = await req.json().catch(() => ({}));
        redirectUri = validateRedirectUri(body.redirect_uri);
      } else {
        redirectUri = validateRedirectUri(url.searchParams.get("redirect_uri"));
      }
      if (!redirectUri) {
        return new Response(JSON.stringify({ error: "redirect_uri inválido. Domínio precisa ser *.lovable.app." }), {
          status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      console.log("[drive-auth] authorize redirect_uri:", redirectUri);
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

    if (action === "callback") {
      const userId = await getUserId(req);
      if (!userId) {
        return new Response(JSON.stringify({ error: "Unauthorized" }), {
          status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const body = await req.json();
      const code = body.code;
      const redirectUri = validateRedirectUri(body.redirect_uri);
      if (!code) {
        return new Response(JSON.stringify({ error: "Missing code" }), {
          status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      if (!redirectUri) {
        return new Response(JSON.stringify({ error: "redirect_uri inválido no callback" }), {
          status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      console.log("[drive-auth] callback redirect_uri:", redirectUri);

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
      console.log("[drive-auth] token exchange status:", tokenRes.status);

      if (tokenData.error) {
        console.error("[drive-auth] token error:", tokenData);
        return new Response(JSON.stringify({ error: tokenData.error_description || tokenData.error }), {
          status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      if (!tokenData.refresh_token) {
        console.warn("[drive-auth] missing refresh_token; tentaremos manter o existente");
      }

      const expiresAt = new Date(Date.now() + tokenData.expires_in * 1000).toISOString();
      const adminClient = createClient(
        Deno.env.get("SUPABASE_URL")!,
        Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      );

      let refreshToken = tokenData.refresh_token;
      if (!refreshToken) {
        const { data: existing } = await adminClient
          .from("google_drive_tokens")
          .select("refresh_token")
          .eq("user_id", userId)
          .maybeSingle();
        refreshToken = existing?.refresh_token;
        if (!refreshToken) {
          return new Response(JSON.stringify({ error: "Refresh token ausente. Revogue o app em myaccount.google.com e tente novamente." }), {
            status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }
      }

      const { error: upsertErr } = await adminClient
        .from("google_drive_tokens")
        .upsert({
          user_id: userId,
          access_token: tokenData.access_token,
          refresh_token: refreshToken,
          expires_at: expiresAt,
          scope: tokenData.scope || SCOPES,
        }, { onConflict: "user_id" });

      if (upsertErr) {
        console.error("[drive-auth] upsert error:", upsertErr);
        return new Response(JSON.stringify({ error: "Failed to save tokens" }), {
          status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      return new Response(JSON.stringify({ success: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "status") {
      const userId = await getUserId(req);
      if (!userId) {
        return new Response(JSON.stringify({ connected: false }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const adminClient = createClient(
        Deno.env.get("SUPABASE_URL")!,
        Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      );
      const { data } = await adminClient
        .from("google_drive_tokens")
        .select("id, expires_at")
        .eq("user_id", userId)
        .maybeSingle();
      return new Response(JSON.stringify({ connected: !!data }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "disconnect") {
      const userId = await getUserId(req);
      if (!userId) {
        return new Response(JSON.stringify({ error: "Unauthorized" }), {
          status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const adminClient = createClient(
        Deno.env.get("SUPABASE_URL")!,
        Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      );
      const { data: row } = await adminClient
        .from("google_drive_tokens")
        .select("access_token")
        .eq("user_id", userId)
        .maybeSingle();
      if (row?.access_token) {
        try {
          await fetch(`https://oauth2.googleapis.com/revoke?token=${row.access_token}`, { method: "POST" });
        } catch (_) { /* noop */ }
      }
      await adminClient.from("google_drive_tokens").delete().eq("user_id", userId);
      return new Response(JSON.stringify({ success: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ error: "Invalid action" }), {
      status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("[drive-auth] error:", err);
    return new Response(JSON.stringify({ error: (err as Error).message }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
