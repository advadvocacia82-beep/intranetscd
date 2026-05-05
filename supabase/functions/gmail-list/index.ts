// Edge function: gmail-list — lista emails recentes via Gmail API
// Onda 4 — usa tokens armazenados em google_drive_tokens (mesmo OAuth do Drive)
// Requer escopo gmail.readonly. Se o token não tiver esse escopo, a Google retorna 403
// e respondemos { error: "missing_scope" } para a UI orientar reconexão.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { requireApprovedUser, corsHeaders } from "../_shared/auth.ts";

const GOOGLE_CLIENT_ID = Deno.env.get("GOOGLE_CLIENT_ID")!;
const GOOGLE_CLIENT_SECRET = Deno.env.get("GOOGLE_CLIENT_SECRET")!;

async function getAccessToken(userId: string): Promise<string> {
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: row } = await sb.from("google_drive_tokens").select("access_token, refresh_token, expires_at").eq("user_id", userId).maybeSingle();
  if (!row) throw new Error("Google não conectado");
  if (new Date(row.expires_at).getTime() > Date.now() + 60_000) return row.access_token;

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: GOOGLE_CLIENT_ID, client_secret: GOOGLE_CLIENT_SECRET,
      refresh_token: row.refresh_token, grant_type: "refresh_token",
    }),
  });
  const data = await res.json();
  if (!res.ok || !data.access_token) throw new Error("Falha ao renovar token Google");
  await sb.from("google_drive_tokens").update({
    access_token: data.access_token,
    expires_at: new Date(Date.now() + data.expires_in * 1000).toISOString(),
  }).eq("user_id", userId);
  return data.access_token;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const ctx = await requireApprovedUser(req);
    const accessToken = await getAccessToken(ctx.userId);

    // Listagem de mensagens recentes
    const listRes = await fetch(
      "https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=10&labelIds=INBOX",
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );

    if (listRes.status === 403) {
      return new Response(JSON.stringify({ error: "missing_scope", scope: "gmail.readonly" }), {
        status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    if (!listRes.ok) {
      return new Response(JSON.stringify({ error: "gmail_error", detail: await listRes.text() }), {
        status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const list = await listRes.json();
    const ids: string[] = (list.messages ?? []).map((m: any) => m.id);

    // Busca metadados em paralelo
    const messages = await Promise.all(ids.map(async (id) => {
      const r = await fetch(
        `https://gmail.googleapis.com/gmail/v1/users/me/messages/${id}?format=metadata&metadataHeaders=From&metadataHeaders=Subject&metadataHeaders=Date`,
        { headers: { Authorization: `Bearer ${accessToken}` } }
      );
      if (!r.ok) return null;
      const m = await r.json();
      const headers = (m.payload?.headers ?? []) as { name: string; value: string }[];
      const get = (n: string) => headers.find(h => h.name.toLowerCase() === n.toLowerCase())?.value ?? "";
      return {
        id: m.id, from: get("From"), subject: get("Subject"), date: get("Date"),
        read: !((m.labelIds ?? []) as string[]).includes("UNREAD"),
      };
    }));

    return new Response(JSON.stringify({ ok: true, messages: messages.filter(Boolean) }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (resp) {
    if (resp instanceof Response) return resp;
    console.error("gmail-list error:", resp);
    return new Response(JSON.stringify({ error: String((resp as Error).message ?? resp) }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
