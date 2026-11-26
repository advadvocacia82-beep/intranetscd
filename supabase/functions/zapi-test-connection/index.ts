import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { requireApprovedUser } from "../_shared/auth.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    await requireApprovedUser(req);
  } catch (resp) {
    if (resp instanceof Response) return resp;
    throw resp;
  }

  const url = new URL(req.url);
  const sector = (url.searchParams.get("sector") || "comercial").toLowerCase();
  const suffix = sector === "comercial" ? "_COMERCIAL" : "";

  const INSTANCE_ID = Deno.env.get(`ZAPI_INSTANCE_ID${suffix}`);
  const TOKEN = Deno.env.get(`ZAPI_TOKEN${suffix}`);
  const CLIENT_TOKEN = Deno.env.get(`ZAPI_CLIENT_TOKEN${suffix}`);

  const missing: string[] = [];
  if (!INSTANCE_ID) missing.push(`ZAPI_INSTANCE_ID${suffix}`);
  if (!TOKEN) missing.push(`ZAPI_TOKEN${suffix}`);
  if (!CLIENT_TOKEN) missing.push(`ZAPI_CLIENT_TOKEN${suffix}`);

  if (missing.length) {
    return new Response(JSON.stringify({
      ok: false,
      sector,
      stage: "secrets",
      error: `Secrets ausentes: ${missing.join(", ")}`,
      missing,
    }), { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }

  const BASE_URL = `https://api.z-api.io/instances/${INSTANCE_ID}/token/${TOKEN}`;
  const headers = { "Client-Token": CLIENT_TOKEN!, "Content-Type": "application/json" };

  const started = Date.now();
  try {
    const res = await fetch(`${BASE_URL}/status`, { headers });
    const text = await res.text();
    let data: any = null;
    try { data = JSON.parse(text); } catch { data = text; }
    const latencyMs = Date.now() - started;

    if (!res.ok) {
      return new Response(JSON.stringify({
        ok: false,
        sector,
        stage: "http",
        httpStatus: res.status,
        latencyMs,
        instanceId: INSTANCE_ID,
        error: typeof data === "object" ? (data?.error || data?.message || `HTTP ${res.status}`) : `HTTP ${res.status}`,
        raw: data,
      }), { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const connected = data?.connected === true || data?.smartphoneConnected === true;
    return new Response(JSON.stringify({
      ok: connected,
      sector,
      stage: connected ? "connected" : "disconnected",
      httpStatus: res.status,
      latencyMs,
      instanceId: INSTANCE_ID,
      status: data,
      error: connected ? null : (data?.error || "Instância não conectada (escaneie o QR code)"),
    }), { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch (e) {
    return new Response(JSON.stringify({
      ok: false,
      sector,
      stage: "network",
      error: String((e as any)?.message || e),
      latencyMs: Date.now() - started,
    }), { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }
});
