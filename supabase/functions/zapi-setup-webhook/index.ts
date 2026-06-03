import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { requireApprovedUser } from "../_shared/auth.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// Endpoints individuais de webhook na Z-API (6 oficiais).
// update-every-webhooks NÃO existe no painel "Comercial" novo; usamos PUTs individuais.
const WEBHOOK_ENDPOINTS = [
  { key: "received",      path: "update-webhook-received",          getPath: "webhook-received" },          // Ao receber
  { key: "delivery",      path: "update-webhook-delivery",          getPath: "webhook-delivery" },          // Ao enviar (delivery)
  { key: "messageStatus", path: "update-webhook-message-status",    getPath: "webhook-message-status" },    // Status mensagem
  { key: "connected",     path: "update-webhook-connected",         getPath: "webhook-connected" },         // Ao conectar
  { key: "disconnected",  path: "update-webhook-disconnected",      getPath: "webhook-disconnected" },      // Ao desconectar
  { key: "chatPresence",  path: "update-webhook-chat-presence",     getPath: "webhook-chat-presence" },     // Presença
];

function mask(s: string | null | undefined): string {
  if (!s) return "";
  if (s.length <= 8) return "***";
  return `${s.slice(0, 4)}…${s.slice(-4)}`;
}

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
    // ── Parse body para sector ─────────────────────────────────────────────
    const body = await req.json().catch(() => ({}));
    const sectorRaw = (body?.sector || "atendimento").toString().toLowerCase();
    const sector: "atendimento" | "comercial" =
      sectorRaw === "comercial" ? "comercial" : "atendimento";

    // ── Resolver secrets por sector ────────────────────────────────────────
    const SUPABASE_URL = Deno.env.get("SUPABASE_URL");
    const SHADOW_TOKEN = Deno.env.get("ZAPI_WEBHOOK_TOKEN");

    let INSTANCE_ID: string | undefined;
    let TOKEN: string | undefined;
    let CLIENT_TOKEN: string | undefined;
    let missing: string[] = [];

    if (sector === "comercial") {
      INSTANCE_ID  = Deno.env.get("ZAPI_INSTANCE_ID_COMERCIAL");
      TOKEN        = Deno.env.get("ZAPI_TOKEN_COMERCIAL");
      CLIENT_TOKEN = Deno.env.get("ZAPI_CLIENT_TOKEN_COMERCIAL");
      if (!INSTANCE_ID)  missing.push("ZAPI_INSTANCE_ID_COMERCIAL");
      if (!TOKEN)        missing.push("ZAPI_TOKEN_COMERCIAL");
      if (!CLIENT_TOKEN) missing.push("ZAPI_CLIENT_TOKEN_COMERCIAL");
    } else {
      INSTANCE_ID  = Deno.env.get("ZAPI_INSTANCE_ID");
      TOKEN        = Deno.env.get("ZAPI_TOKEN");
      CLIENT_TOKEN = Deno.env.get("ZAPI_CLIENT_TOKEN");
      if (!INSTANCE_ID)  missing.push("ZAPI_INSTANCE_ID");
      if (!TOKEN)        missing.push("ZAPI_TOKEN");
      if (!CLIENT_TOKEN) missing.push("ZAPI_CLIENT_TOKEN");
    }

    if (!SUPABASE_URL) missing.push("SUPABASE_URL");

    if (missing.length > 0) {
      return new Response(JSON.stringify({
        error: "Missing secrets for requested sector",
        sector_requested: sector,
        missing_secrets: missing,
      }), {
        status: 503,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // ── Monta URL alvo (zapi-multi-webhook + ?token=&instanceId=) ──────────
    const qs = new URLSearchParams();
    if (SHADOW_TOKEN) qs.set("token", SHADOW_TOKEN);
    qs.set("instanceId", INSTANCE_ID!);
    const webhookUrl = `${SUPABASE_URL}/functions/v1/zapi-multi-webhook?${qs.toString()}`;
    const maskedUrl  = `${SUPABASE_URL}/functions/v1/zapi-multi-webhook?token=${mask(SHADOW_TOKEN)}&instanceId=${INSTANCE_ID}`;

    const BASE_URL = `https://api.z-api.io/instances/${INSTANCE_ID}/token/${TOKEN}`;
    const ZAPI_HEADERS = {
      "Client-Token": CLIENT_TOKEN!,
      "Content-Type": "application/json",
    };

    // ── 1. Status atual (diagnóstico) ──────────────────────────────────────
    let statusData: any = null;
    try {
      const statusRes = await fetch(`${BASE_URL}/status`, { headers: ZAPI_HEADERS });
      statusData = await statusRes.json().catch(() => null);
    } catch (_e) { /* não bloqueia */ }

    // ── 2. PUTs individuais (6 webhooks) ───────────────────────────────────
    const results: Record<string, any> = {};
    let okCount = 0;
    await Promise.all(WEBHOOK_ENDPOINTS.map(async ({ key, path }) => {
      try {
        const res = await fetch(`${BASE_URL}/${path}`, {
          method: "PUT",
          headers: ZAPI_HEADERS,
          body: JSON.stringify({ value: webhookUrl }),
        });
        const data = await res.json().catch(() => null);
        results[key] = { status: res.status, ok: res.ok, data };
        if (res.ok) okCount++;
      } catch (e) {
        results[key] = { status: 0, ok: false, error: String(e) };
      }
    }));

    // ── 3. Verificação via GET (persistência) ──────────────────────────────
    const verification: Record<string, any> = {};
    await Promise.all(WEBHOOK_ENDPOINTS.map(async ({ key, getPath }) => {
      try {
        const vRes = await fetch(`${BASE_URL}/${getPath}`, { headers: ZAPI_HEADERS });
        const vData = await vRes.json().catch(() => null);
        const persistedUrl =
          (vData && (vData.value || vData.url || vData.webhook)) || null;
        verification[key] = {
          status: vRes.status,
          persisted_matches: !!persistedUrl && persistedUrl === webhookUrl,
          persisted_url_masked: persistedUrl
            ? persistedUrl.replace(/token=[^&]+/, `token=${mask(SHADOW_TOKEN)}`)
            : null,
        };
      } catch (e) {
        verification[key] = { error: String(e) };
      }
    }));

    console.log(`[zapi-setup-webhook] sector=${sector} instanceId=${INSTANCE_ID} configured_webhooks=${okCount}/${WEBHOOK_ENDPOINTS.length} url=${maskedUrl}`);

    return new Response(JSON.stringify({
      sector,
      instance_id: INSTANCE_ID,
      webhook_url_configured: maskedUrl,
      webhooks_set: Object.entries(results).filter(([_, r]: any) => r.ok).map(([k]) => k),
      webhooks_failed: Object.entries(results).filter(([_, r]: any) => !r.ok).map(([k]) => k),
      configured_count: okCount,
      total_endpoints: WEBHOOK_ENDPOINTS.length,
      instance_status: statusData,
      zapi_response: results,
      verification,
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
