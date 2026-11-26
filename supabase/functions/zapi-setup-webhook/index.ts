import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { requireApprovedUser } from "../_shared/auth.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// 7 endpoints PUT da Z-API. O 7º (received-delivery) controla o campo legado
// `receivedAndDeliveryCallbackUrl` que NÃO é tocado por update-every-webhooks
// nem pelos PUTs individuais comuns — e era a causa do tráfego continuar no
// webhook legado. Verificação real é via GET /me lendo cada *CallbackUrl.
const WEBHOOK_ENDPOINTS = [
  { key: "received",        path: "update-webhook-received",          meField: "receivedCallbackUrl" },
  { key: "delivery",        path: "update-webhook-delivery",          meField: "deliveryCallbackUrl" },
  { key: "messageStatus",   path: "update-webhook-message-status",    meField: "messageStatusCallbackUrl" },
  { key: "connected",       path: "update-webhook-connected",         meField: "connectedCallbackUrl" },
  { key: "disconnected",    path: "update-webhook-disconnected",      meField: "disconnectedCallbackUrl" },
  { key: "chatPresence",    path: "update-webhook-chat-presence",     meField: "presenceChatCallbackUrl" },
  { key: "receivedDelivery", path: "update-webhook-received-delivery", meField: "receivedAndDeliveryCallbackUrl" },
];

function mask(s: string | null | undefined): string {
  if (!s) return "";
  if (s.length <= 8) return "***";
  return `${s.slice(0, 4)}…${s.slice(-4)}`;
}

function maskUrl(u: string | null | undefined): string | null {
  if (!u) return u ?? null;
  return u.replace(/token=[a-f0-9]{32,}/gi, "token=***");
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  let ctx: Awaited<ReturnType<typeof requireApprovedUser>>;
  try { ctx = await requireApprovedUser(req); }
  catch (resp) { if (resp instanceof Response) return resp; throw resp; }
  // Reconfigura os callbacks da instância: só administrador.
  if (!ctx.isAdmin) return new Response(JSON.stringify({ error: "Forbidden: apenas administradores" }), { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } });

  try {
    const body = await req.json().catch(() => ({}));
    const sectorRaw = (body?.sector || "atendimento").toString().toLowerCase();
    const sector: "atendimento" | "comercial" =
      sectorRaw === "comercial" ? "comercial" : "atendimento";

    const SUPABASE_URL = Deno.env.get("SUPABASE_URL");
    const SHADOW_TOKEN = Deno.env.get("ZAPI_WEBHOOK_TOKEN");

    let INSTANCE_ID: string | undefined;
    let TOKEN: string | undefined;
    let CLIENT_TOKEN: string | undefined;
    const missing: string[] = [];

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
      }), { status: 503, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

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

    // ── 7 PUTs ──────────────────────────────────────────────────────────────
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

    // ── Verificação REAL via GET /me ────────────────────────────────────────
    let me: any = null;
    let meStatus = 0;
    try {
      const meRes = await fetch(`${BASE_URL}/me`, { headers: { "Client-Token": CLIENT_TOKEN! } });
      meStatus = meRes.status;
      me = await meRes.json().catch(() => null);
    } catch (e) {
      me = { error: String(e) };
    }

    const verification: Record<string, any> = {};
    let persistedCount = 0;
    for (const { key, meField } of WEBHOOK_ENDPOINTS) {
      const persistedUrl = me?.[meField] ?? null;
      const matches = !!persistedUrl && persistedUrl === webhookUrl;
      if (matches) persistedCount++;
      verification[key] = {
        me_field: meField,
        persisted_matches: matches,
        persisted_url_masked: maskUrl(persistedUrl),
      };
    }

    console.log(`[zapi-setup-webhook] sector=${sector} instanceId=${INSTANCE_ID} configured=${okCount}/${WEBHOOK_ENDPOINTS.length} persisted=${persistedCount}/${WEBHOOK_ENDPOINTS.length} url=${maskedUrl}`);

    return new Response(JSON.stringify({
      sector,
      instance_id: INSTANCE_ID,
      webhook_url_configured: maskedUrl,
      webhooks_set: Object.entries(results).filter(([_, r]: any) => r.ok).map(([k]) => k),
      webhooks_failed: Object.entries(results).filter(([_, r]: any) => !r.ok).map(([k]) => k),
      configured_count: okCount,
      persisted_count: persistedCount,
      total_endpoints: WEBHOOK_ENDPOINTS.length,
      all_persisted: persistedCount === WEBHOOK_ENDPOINTS.length,
      instance_status: { connected: me?.connected, name: me?.name },
      zapi_response: results,
      verification,
      me_status: meStatus,
    }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch (error) {
    console.error("Setup webhook error:", error);
    return new Response(JSON.stringify({ error: String(error) }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
