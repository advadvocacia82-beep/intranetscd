import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { requireApprovedUser } from "../_shared/auth.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const WEBHOOK_ENDPOINTS = [
  { key: "received",       path: "update-webhook-received" },
  { key: "delivery",       path: "update-webhook-delivery" },
  { key: "messageStatus",  path: "update-webhook-message-status" },
  { key: "connected",      path: "update-webhook-connected" },
  { key: "disconnected",   path: "update-webhook-disconnected" },
  { key: "onParticipants", path: "update-webhook-on-participants" },
  { key: "statusStory",    path: "update-webhook-status-story" },
  { key: "chatPresence",   path: "update-webhook-chat-presence" },
  { key: "onRevocation",   path: "update-webhook-on-revocation" },
  { key: "onReaction",     path: "update-webhook-on-reaction" },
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
    const body = await req.json();
    const { agentId, instanceId, token, clientToken } = body;

    if (!agentId || !instanceId || !token || !clientToken) {
      return new Response(JSON.stringify({ error: "Missing required fields: agentId, instanceId, token, clientToken" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    const BASE_URL = `https://api.z-api.io/instances/${instanceId}/token/${token}`;

    // Webhook URL com instanceId como parâmetro para roteamento
    const webhookUrl = `${SUPABASE_URL}/functions/v1/zapi-multi-webhook?instanceId=${instanceId}`;

    const ZAPI_HEADERS = {
      "Client-Token": clientToken,
      "Content-Type": "application/json",
    };

    const results: Record<string, any> = {};

    // Configure all webhooks in parallel
    await Promise.all(
      WEBHOOK_ENDPOINTS.map(async ({ key, path }) => {
        try {
          const res = await fetch(`${BASE_URL}/${path}`, {
            method: "PUT",
            headers: ZAPI_HEADERS,
            body: JSON.stringify({ value: webhookUrl }),
          });
          const data = await res.json().catch(() => null);
          results[key] = { status: res.status, ok: res.ok, data };
        } catch (e) {
          results[key] = { status: 0, ok: false, error: String(e) };
        }
      })
    );

    const allOk = Object.values(results).every((r: any) => r.ok);

    // Update webhook_configured status in database
    const supabase = createClient(
      SUPABASE_URL,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    if (allOk) {
      await supabase
        .from("whatsapp_agents")
        .update({ webhook_configured: true })
        .eq("id", agentId);
    }

    return new Response(JSON.stringify({ webhookUrl, allOk, results }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Agent setup error:", error);
    return new Response(JSON.stringify({ error: String(error) }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
