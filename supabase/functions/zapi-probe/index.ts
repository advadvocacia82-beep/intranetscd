import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { requireApprovedUser } from "../_shared/auth.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  try { await requireApprovedUser(req); } catch (r) { if (r instanceof Response) return r; throw r; }

  const which = new URL(req.url).searchParams.get("sector") === "comercial" ? "comercial" : "atendimento";
  const INSTANCE = which === "comercial"
    ? Deno.env.get("ZAPI_INSTANCE_ID_COMERCIAL")!
    : Deno.env.get("ZAPI_INSTANCE_ID")!;
  const TOKEN = which === "comercial"
    ? Deno.env.get("ZAPI_TOKEN_COMERCIAL")!
    : Deno.env.get("ZAPI_TOKEN")!;
  const CLIENT = which === "comercial"
    ? Deno.env.get("ZAPI_CLIENT_TOKEN_COMERCIAL")!
    : Deno.env.get("ZAPI_CLIENT_TOKEN")!;
  const SUPA = Deno.env.get("SUPABASE_URL")!;
  const SHADOW = Deno.env.get("ZAPI_WEBHOOK_TOKEN")!;
  const target = `${SUPA}/functions/v1/zapi-multi-webhook?token=${SHADOW}&instanceId=${INSTANCE}`;
  const H = { "Client-Token": CLIENT, "Content-Type": "application/json" };
  const BASE = `https://api.z-api.io/instances/${INSTANCE}/token/${TOKEN}`;

  // PUT update-every-webhooks
  const putR = await fetch(`${BASE}/update-every-webhooks`, {
    method: "PUT", headers: H, body: JSON.stringify({ value: target }),
  });
  const putBody = await putR.text();

  // GET /me to confirm all callback fields
  const meR = await fetch(`${BASE}/me`, { headers: { "Client-Token": CLIENT } });
  const me = await meR.json().catch(async () => ({ raw: await meR.text() }));

  const mask = (v: any) => typeof v === "string" ? v.replace(/token=[a-f0-9]{32,}/gi, "token=***") : v;
  for (const k of Object.keys(me)) me[k] = mask(me[k]);

  return new Response(JSON.stringify({
    sector: which,
    instance: INSTANCE,
    put_every: { status: putR.status, body: putBody },
    me_status: meR.status,
    callbacks: {
      receivedCallbackUrl: me.receivedCallbackUrl,
      deliveryCallbackUrl: me.deliveryCallbackUrl,
      messageStatusCallbackUrl: me.messageStatusCallbackUrl,
      connectedCallbackUrl: me.connectedCallbackUrl,
      disconnectedCallbackUrl: me.disconnectedCallbackUrl,
      presenceChatCallbackUrl: me.presenceChatCallbackUrl,
      receivedAndDeliveryCallbackUrl: me.receivedAndDeliveryCallbackUrl,
      receivedStatusCallbackUrl: me.receivedStatusCallbackUrl,
    },
  }, null, 2), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
});
