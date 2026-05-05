import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { requireApprovedUser } from "../_shared/auth.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  // ── Onda 2 SHADOW MODE — apenas LOGA, não rejeita ────────────────────────
  try {
    const SHADOW_TOKEN_LOG = Deno.env.get("ZAPI_WEBHOOK_TOKEN");
    const _shadowUrl = new URL(req.url);
    const incomingToken = _shadowUrl.searchParams.get("token");
    console.log(JSON.stringify({
      source: "zapi-webhook-shadow",
      fn: "zapi-setup-webhook",
      shadow_mode: true,
      has_secret_configured: !!SHADOW_TOKEN_LOG,
      has_incoming_token: !!incomingToken,
      token_match: !!SHADOW_TOKEN_LOG && incomingToken === SHADOW_TOKEN_LOG,
      url_path: _shadowUrl.pathname,
      url_search: _shadowUrl.search,
      ts: new Date().toISOString(),
    }));
  } catch (_shadowErr) {
    console.error("[zapi-webhook-shadow] log failure", _shadowErr);
  }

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
    const SUPABASE_URL = Deno.env.get("SUPABASE_URL");
    const SHADOW_TOKEN = Deno.env.get("ZAPI_WEBHOOK_TOKEN");

    if (!INSTANCE_ID || !TOKEN || !CLIENT_TOKEN || !SUPABASE_URL) {
      return new Response(JSON.stringify({ error: "Z-API secrets not configured", instanceId: INSTANCE_ID }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const BASE_URL = `https://api.z-api.io/instances/${INSTANCE_ID}/token/${TOKEN}`;
    // Onda 2 — anexa ?token=<SHADOW_TOKEN> na URL configurada na Z-API.
    // Em shadow mode, o webhook ainda aceita chamadas sem token; após validação,
    // será promovido a fail-closed.
    const webhookUrl = SHADOW_TOKEN
      ? `${SUPABASE_URL}/functions/v1/zapi-webhook?token=${encodeURIComponent(SHADOW_TOKEN)}`
      : `${SUPABASE_URL}/functions/v1/zapi-webhook`;

    const ZAPI_HEADERS = {
      "Client-Token": CLIENT_TOKEN,
      "Content-Type": "application/json",
    };

    // 1. Verificar status atual da instância ANTES de configurar
    const statusRes = await fetch(`${BASE_URL}/status`, { headers: ZAPI_HEADERS });
    const statusData = await statusRes.json().catch(() => null);
    console.log("Instance status:", JSON.stringify(statusData));

    // 2. Usar update-every-webhooks — endpoint confirmado como funcional
    const bulkRes = await fetch(`${BASE_URL}/update-every-webhooks`, {
      method: "PUT",
      headers: ZAPI_HEADERS,
      body: JSON.stringify({ 
        value: webhookUrl,
        notifySentByMe: true,
      }),
    });
    const bulkData = await bulkRes.json().catch(() => null);
    console.log("Bulk webhook update:", JSON.stringify(bulkData));

    // 3. Também configurar received explicitamente (formato atual da Z-API)
    const receivedRes = await fetch(`${BASE_URL}/update-webhook-received`, {
      method: "PUT",
      headers: ZAPI_HEADERS,
      body: JSON.stringify({ value: webhookUrl }),
    });
    const receivedData = await receivedRes.json().catch(() => null);
    console.log("Received webhook update:", JSON.stringify(receivedData));

    // 4. Também configurar received-delivery (mensagens enviadas por mim)
    const deliveryRes = await fetch(`${BASE_URL}/update-webhook-received-delivery`, {
      method: "PUT",
      headers: ZAPI_HEADERS,
      body: JSON.stringify({ value: webhookUrl }),
    });
    const deliveryData = await deliveryRes.json().catch(() => null);
    console.log("Delivery webhook update:", JSON.stringify(deliveryData));

    // 5. Verificação pós-configuração: checar se a URL ficou gravada via GET
    let verificationResult: Record<string, any> = {};
    const getEndpoints = [
      { key: "received", path: "webhook-received" },
      { key: "delivery", path: "webhook-delivery" },
    ];
    
    await Promise.all(getEndpoints.map(async ({ key, path }) => {
      try {
        const vRes = await fetch(`${BASE_URL}/${path}`, { headers: ZAPI_HEADERS });
        const vData = await vRes.json().catch(() => null);
        verificationResult[key] = { status: vRes.status, data: vData };
      } catch (e) {
        verificationResult[key] = { error: String(e) };
      }
    }));
    
    console.log("Post-setup verification:", JSON.stringify(verificationResult));

    const allOk = bulkRes.ok || receivedRes.ok;

    return new Response(JSON.stringify({ 
      webhookUrl, 
      allOk,
      instanceId: INSTANCE_ID,
      instanceStatus: statusData,
      results: {
        bulkUpdate: { status: bulkRes.status, ok: bulkRes.ok, data: bulkData },
        received: { status: receivedRes.status, ok: receivedRes.ok, data: receivedData },
        receivedDelivery: { status: deliveryRes.status, ok: deliveryRes.ok, data: deliveryData },
      },
      verification: verificationResult,
    }), {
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
