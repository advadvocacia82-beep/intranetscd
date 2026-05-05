// Edge function: google-meet-create — cria evento de Calendar com link Meet
// Onda 4 — requer escopo calendar.events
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
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: GOOGLE_CLIENT_ID, client_secret: GOOGLE_CLIENT_SECRET, refresh_token: row.refresh_token, grant_type: "refresh_token" }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error("refresh_failed");
  await sb.from("google_drive_tokens").update({ access_token: data.access_token, expires_at: new Date(Date.now() + data.expires_in * 1000).toISOString() }).eq("user_id", userId);
  return data.access_token;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  try {
    const ctx = await requireApprovedUser(req);
    const body = await req.json().catch(() => ({}));
    const accessToken = await getAccessToken(ctx.userId);

    const start = new Date(Date.now() + 5 * 60_000);
    const end = new Date(start.getTime() + 30 * 60_000);
    const event = {
      summary: body.summary ?? "Reunião ScD Advocacia",
      start: { dateTime: start.toISOString() },
      end: { dateTime: end.toISOString() },
      conferenceData: {
        createRequest: { requestId: `scd-${Date.now()}`, conferenceSolutionKey: { type: "hangoutsMeet" } },
      },
    };
    const r = await fetch(
      "https://www.googleapis.com/calendar/v3/calendars/primary/events?conferenceDataVersion=1",
      { method: "POST", headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" }, body: JSON.stringify(event) }
    );
    if (!r.ok) {
      return new Response(JSON.stringify({ error: "calendar_error", detail: await r.text() }), { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    const created = await r.json();
    const meetLink = created.hangoutLink ?? created.conferenceData?.entryPoints?.find((e: any) => e.entryPointType === "video")?.uri;
    return new Response(JSON.stringify({ ok: true, meetLink, eventId: created.id }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (resp) {
    if (resp instanceof Response) return resp;
    return new Response(JSON.stringify({ error: String((resp as Error).message ?? resp) }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }
});
