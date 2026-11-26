import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { requireApprovedUser } from "../_shared/auth.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  let ctx: Awaited<ReturnType<typeof requireApprovedUser>>;
  try { ctx = await requireApprovedUser(req); } catch (r) { if (r instanceof Response) return r; throw r; }
  // O probe faz PUT em vários endpoints da instância: só administrador.
  if (!ctx.isAdmin) return new Response(JSON.stringify({ error: "Forbidden: apenas administradores" }), { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } });

  const INSTANCE = Deno.env.get("ZAPI_INSTANCE_ID")!;
  const TOKEN = Deno.env.get("ZAPI_TOKEN")!;
  const CLIENT = Deno.env.get("ZAPI_CLIENT_TOKEN")!;
  const SUPA = Deno.env.get("SUPABASE_URL")!;
  const SHADOW = Deno.env.get("ZAPI_WEBHOOK_TOKEN")!;
  const target = `${SUPA}/functions/v1/zapi-multi-webhook?token=${SHADOW}&instanceId=${INSTANCE}`;
  const H = { "Client-Token": CLIENT, "Content-Type": "application/json" };
  const BASE = `https://api.z-api.io/instances/${INSTANCE}/token/${TOKEN}`;

  const paths = [
    "update-webhook-received-delivery",
    "update-webhook-receive-and-delivery",
    "update-webhook-received-and-delivery",
    "update-on-message-send",
    "update-webhook-on-send",
    "update-webhook-send",
    "update-webhook-message-send",
    "update-webhook-sent",
  ];
  const out: any = {};
  for (const p of paths) {
    const r = await fetch(`${BASE}/${p}`, {
      method: "PUT", headers: H, body: JSON.stringify({ value: target }),
    });
    out[p] = { status: r.status, body: (await r.text()).slice(0, 200) };
  }
  // Also try PUT with empty string to update-every-webhooks for the campo
  // and final /me snapshot
  const meR = await fetch(`${BASE}/me`, { headers: { "Client-Token": CLIENT } });
  const me = await meR.json();
  const mask = (v: any) => typeof v === "string" ? v.replace(/token=[a-f0-9]{32,}/gi, "token=***") : v;
  return new Response(JSON.stringify({
    probes: out,
    me_callbacks: {
      receivedAndDeliveryCallbackUrl: mask(me.receivedAndDeliveryCallbackUrl),
      receivedStatusCallbackUrl: mask(me.receivedStatusCallbackUrl),
      receivedCallbackUrl: mask(me.receivedCallbackUrl),
    },
  }, null, 2), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
});
