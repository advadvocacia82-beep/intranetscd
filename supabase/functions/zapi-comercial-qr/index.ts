// Edge function: Z-API Comercial QR / Status / Disconnect
// Actions: status | qr | disconnect
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { requireApprovedUser } from "../_shared/auth.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    await requireApprovedUser(req);
  } catch (resp) {
    if (resp instanceof Response) return resp;
    throw resp;
  }

  const url = new URL(req.url);
  let action = url.searchParams.get("action") || "status";
  if (req.method === "POST") {
    try {
      const body = await req.json();
      if (body?.action) action = body.action;
    } catch {/* ignore */}
  }

  const INSTANCE_ID = Deno.env.get("ZAPI_INSTANCE_ID_COMERCIAL");
  const TOKEN = Deno.env.get("ZAPI_TOKEN_COMERCIAL");
  const CLIENT_TOKEN = Deno.env.get("ZAPI_CLIENT_TOKEN_COMERCIAL");

  if (!INSTANCE_ID || !TOKEN || !CLIENT_TOKEN) {
    return json({
      ok: false,
      error: "Secrets Z-API Comercial não configurados",
    }, 200);
  }

  const BASE = `https://api.z-api.io/instances/${INSTANCE_ID}/token/${TOKEN}`;
  const headers = { "Client-Token": CLIENT_TOKEN, "Content-Type": "application/json" };

  try {
    if (action === "disconnect") {
      const r = await fetch(`${BASE}/disconnect`, { method: "GET", headers });
      const txt = await r.text();
      let data: any = null; try { data = JSON.parse(txt); } catch { data = txt; }
      return json({ ok: r.ok, status: "disconnected", raw: data });
    }

    if (action === "qr") {
      // First check status — if already connected, no QR
      const sRes = await fetch(`${BASE}/status`, { headers });
      const sData = await sRes.json().catch(() => ({}));
      const connected = sData?.connected === true || sData?.smartphoneConnected === true;
      if (connected) {
        const pRes = await fetch(`${BASE}/device`, { headers }).catch(() => null);
        const pData = pRes ? await pRes.json().catch(() => ({})) : {};
        return json({
          ok: true,
          status: "connected",
          phone: pData?.phone || pData?.phoneNumber || sData?.phone || null,
          qrCodeBase64: null,
        });
      }
      const qRes = await fetch(`${BASE}/qr-code/image`, { headers });
      const qText = await qRes.text();
      let qData: any = null; try { qData = JSON.parse(qText); } catch { qData = qText; }
      const value = qData?.value || (typeof qData === "string" && qData.startsWith("data:image") ? qData : null);
      return json({
        ok: !!value,
        status: value ? "waiting_scan" : "disconnected",
        qrCodeBase64: value,
        error: value ? null : (qData?.error || qData?.message || `HTTP ${qRes.status}`),
      });
    }

    // default: status
    const r = await fetch(`${BASE}/status`, { headers });
    const data = await r.json().catch(() => ({}));
    const connected = data?.connected === true || data?.smartphoneConnected === true;
    let phone: string | null = null;
    if (connected) {
      const pRes = await fetch(`${BASE}/device`, { headers }).catch(() => null);
      const pData = pRes ? await pRes.json().catch(() => ({})) : {};
      phone = pData?.phone || pData?.phoneNumber || null;
    }
    return json({
      ok: true,
      status: connected ? "connected" : "disconnected",
      phone,
      raw: data,
    });
  } catch (e: any) {
    return json({ ok: false, error: String(e?.message || e) }, 200);
  }
});
