import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { requireApprovedUser } from "../_shared/auth.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const WEBHOOK_ENDPOINTS = [
  { key: "received", path: "webhook-received" },
  { key: "delivery", path: "webhook-delivery" },
  { key: "messageStatus", path: "webhook-message-status" },
  { key: "connected", path: "webhook-connected" },
  { key: "disconnected", path: "webhook-disconnected" },
];

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  // Onda 1 — guardião de autenticação centralizado
  try {
    await requireApprovedUser(req);
  } catch (resp) {
    if (resp instanceof Response) return resp;
    throw resp;
  }

  try {
    const INSTANCE_ID = Deno.env.get("ZAPI_INSTANCE_ID");
    const TOKEN = Deno.env.get("ZAPI_TOKEN");
    const CLIENT_TOKEN = Deno.env.get("ZAPI_CLIENT_TOKEN");

    const BASE_URL = `https://api.z-api.io/instances/${INSTANCE_ID}/token/${TOKEN}`;
    const ZAPI_HEADERS = {
      "Client-Token": CLIENT_TOKEN!,
      "Content-Type": "application/json",
    };

    // Read current webhook config via GET
    const webhookReads: Record<string, any> = {};
    await Promise.all(
      WEBHOOK_ENDPOINTS.map(async ({ key, path }) => {
        try {
          const res = await fetch(`${BASE_URL}/${path}`, { headers: ZAPI_HEADERS });
          const data = await res.json().catch(() => null);
          webhookReads[key] = { status: res.status, data };
        } catch (e) {
          webhookReads[key] = { error: String(e) };
        }
      })
    );

    // Also check instance status
    const statusRes = await fetch(`${BASE_URL}/status`, { headers: ZAPI_HEADERS });
    const status = await statusRes.json().catch(() => null);

    return new Response(JSON.stringify({
      instanceId: INSTANCE_ID,
      hasToken: !!TOKEN,
      hasClientToken: !!CLIENT_TOKEN,
      instanceStatus: status,
      configuredWebhooks: webhookReads,
    }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    return new Response(JSON.stringify({ error: String(error) }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
