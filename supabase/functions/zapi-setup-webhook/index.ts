import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// All Z-API webhook endpoints to configure
const WEBHOOK_ENDPOINTS = [
  { key: "received",         path: "update-webhook-received",          label: "Mensagens Recebidas" },
  { key: "delivery",         path: "update-webhook-delivery",          label: "Confirmação de Entrega" },
  { key: "messageStatus",    path: "update-webhook-message-status",    label: "Status da Mensagem" },
  { key: "connected",        path: "update-webhook-connected",         label: "Conexão Estabelecida" },
  { key: "disconnected",     path: "update-webhook-disconnected",      label: "Desconexão" },
  { key: "onParticipants",   path: "update-webhook-on-participants",   label: "Participantes de Grupo" },
  { key: "order",            path: "update-webhook-order",             label: "Pedidos" },
  { key: "statusStory",      path: "update-webhook-status-story",      label: "Status/Stories" },
  { key: "chatPresence",     path: "update-webhook-chat-presence",     label: "Presença no Chat" },
  { key: "onRevocation",     path: "update-webhook-on-revocation",     label: "Revogação de Mensagem" },
  { key: "onReaction",       path: "update-webhook-on-reaction",       label: "Reações" },
  { key: "labelChange",      path: "update-webhook-label-change",      label: "Mudança de Label" },
];

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const INSTANCE_ID = Deno.env.get("ZAPI_INSTANCE_ID");
    const TOKEN = Deno.env.get("ZAPI_TOKEN");
    const CLIENT_TOKEN = Deno.env.get("ZAPI_CLIENT_TOKEN");
    const SUPABASE_URL = Deno.env.get("SUPABASE_URL");

    if (!INSTANCE_ID || !TOKEN || !CLIENT_TOKEN || !SUPABASE_URL) {
      return new Response(JSON.stringify({ error: "Z-API secrets not configured" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const BASE_URL = `https://api.z-api.io/instances/${INSTANCE_ID}/token/${TOKEN}`;
    const webhookUrl = `${SUPABASE_URL}/functions/v1/zapi-webhook`;

    const ZAPI_HEADERS = {
      "Client-Token": CLIENT_TOKEN,
      "Content-Type": "application/json",
    };

    const results: Record<string, any> = {};

    // Configure all webhooks in parallel
    await Promise.all(
      WEBHOOK_ENDPOINTS.map(async ({ key, path, label }) => {
        try {
          const res = await fetch(`${BASE_URL}/${path}`, {
            method: "PUT",
            headers: ZAPI_HEADERS,
            body: JSON.stringify({ value: webhookUrl }),
          });
          const data = await res.json().catch(() => null);
          results[key] = { status: res.status, ok: res.ok, label, data };
        } catch (e) {
          results[key] = { status: 0, ok: false, label, error: String(e) };
        }
      })
    );

    const allOk = Object.values(results).every((r: any) => r.ok);

    return new Response(JSON.stringify({ webhookUrl, allOk, results }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Setup webhook error:", error);
    return new Response(JSON.stringify({ error: String(error) }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
