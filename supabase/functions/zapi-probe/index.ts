import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { requireApprovedUser } from "../_shared/auth.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  try { await requireApprovedUser(req); } catch (r) { if (r instanceof Response) return r; throw r; }

  const INSTANCE = Deno.env.get("ZAPI_INSTANCE_ID")!;
  const TOKEN = Deno.env.get("ZAPI_TOKEN")!;
  const CLIENT = Deno.env.get("ZAPI_CLIENT_TOKEN")!;
  const BASE = `https://api.z-api.io/instances/${INSTANCE}/token/${TOKEN}`;
  const H = { "Client-Token": CLIENT };

  const candidates = [
    "webhook",
    "webhooks",
    "get-webhook-received",
    "get-webhook",
    "webhook-received-get",
    "received-webhook",
    "webhook-received-url",
  ];
  const out: any = {};
  for (const p of candidates) {
    try {
      const r = await fetch(`${BASE}/${p}`, { headers: H });
      const t = await r.text();
      out[p] = { status: r.status, body: t.replace(/token=[a-f0-9]{32,}/gi, "token=***").slice(0, 500) };
    } catch (e) { out[p] = { error: String(e) }; }
  }
  return new Response(JSON.stringify(out, null, 2), {
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
});
