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
  const SUPA = Deno.env.get("SUPABASE_URL")!;
  const SHADOW = Deno.env.get("ZAPI_WEBHOOK_TOKEN")!;

  const targetUrl = `${SUPA}/functions/v1/zapi-multi-webhook?token=${SHADOW}&instanceId=${INSTANCE}`;
  const BASE = `https://api.z-api.io/instances/${INSTANCE}/token/${TOKEN}`;
  const H = { "Client-Token": CLIENT, "Content-Type": "application/json" };

  const out: any = { target_url_masked: targetUrl.replace(/token=[^&]+/, "token=***") };

  // Step 1: GET current state
  const g0 = await fetch(`${BASE}/webhook-received`, { headers: H });
  out.get_before = { status: g0.status, body: await g0.text() };

  // Step 2: PUT with {value: url}
  const p1 = await fetch(`${BASE}/update-webhook-received`, {
    method: "PUT", headers: H, body: JSON.stringify({ value: targetUrl }),
  });
  out.put_value = { status: p1.status, body: await p1.text() };

  const g1 = await fetch(`${BASE}/webhook-received`, { headers: H });
  out.get_after_value = { status: g1.status, body: await g1.text() };

  // Step 3: PUT with {url: url}
  const p2 = await fetch(`${BASE}/update-webhook-received`, {
    method: "PUT", headers: H, body: JSON.stringify({ url: targetUrl }),
  });
  out.put_url = { status: p2.status, body: await p2.text() };

  const g2 = await fetch(`${BASE}/webhook-received`, { headers: H });
  out.get_after_url = { status: g2.status, body: await g2.text() };

  // Step 4: PUT with {webhookUrl: url}
  const p3 = await fetch(`${BASE}/update-webhook-received`, {
    method: "PUT", headers: H, body: JSON.stringify({ webhookUrl: targetUrl }),
  });
  out.put_webhookUrl = { status: p3.status, body: await p3.text() };

  const g3 = await fetch(`${BASE}/webhook-received`, { headers: H });
  out.get_after_webhookUrl = { status: g3.status, body: await g3.text() };

  // Mask
  const mask = (s: string) => s.replace(/token=[a-f0-9]{32,}/gi, "token=***");
  for (const k of Object.keys(out)) {
    if (typeof out[k] === "object" && out[k]?.body) out[k].body = mask(out[k].body);
  }

  return new Response(JSON.stringify(out, null, 2), {
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
});
