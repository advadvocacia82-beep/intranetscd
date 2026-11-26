// Conexão da instância Z-API (status / QR Code / desconectar) — mesma função
// para as duas contas: o setor escolhe as credenciais no servidor.
// Ações: status | qr | disconnect
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { requireApprovedUser } from "../_shared/auth.ts";
import {
  getZapiCredentials,
  normalizeSector,
  zapiCall,
  ZapiConfigError,
} from "../_shared/zapi-client.ts";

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

  let ctx: Awaited<ReturnType<typeof requireApprovedUser>>;
  try {
    ctx = await requireApprovedUser(req);
  } catch (resp) {
    if (resp instanceof Response) return resp;
    throw resp;
  }

  const url = new URL(req.url);
  let action = url.searchParams.get("action") || "status";
  let sectorRaw: unknown = url.searchParams.get("sector") || "atendimento";
  if (req.method === "POST") {
    try {
      const body = await req.json();
      if (body?.action) action = String(body.action);
      if (body?.sector) sectorRaw = body.sector;
    } catch { /* corpo vazio */ }
  }
  const sector = normalizeSector(sectorRaw);

  let creds;
  try {
    creds = getZapiCredentials(sector);
  } catch (e) {
    if (e instanceof ZapiConfigError) {
      return json({ ok: false, sector, error: e.message, missing: e.missing });
    }
    throw e;
  }

  try {
    if (action === "disconnect") {
      // Desconectar derruba o WhatsApp da conta: só administrador.
      if (!ctx.isAdmin) return new Response(JSON.stringify({ error: "Forbidden: apenas administradores" }), { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      const r = await zapiCall(creds, "/disconnect");
      return json({ ok: r.ok, sector, status: "disconnected", raw: r.data });
    }

    const statusCall = await zapiCall(creds, "/status");
    const sData: any = statusCall.data || {};
    const connected = sData?.connected === true || sData?.smartphoneConnected === true;

    if (action === "qr") {
      if (connected) {
        const device = await zapiCall(creds, "/device");
        const pData: any = device.data || {};
        return json({
          ok: true,
          sector,
          status: "connected",
          phone: pData?.phone || pData?.phoneNumber || sData?.phone || null,
          qrCodeBase64: null,
        });
      }
      const qr = await zapiCall(creds, "/qr-code/image");
      const qData: any = qr.data;
      const value =
        qData?.value ||
        (typeof qData === "string" && qData.startsWith("data:image") ? qData : null);
      return json({
        ok: !!value,
        sector,
        status: value ? "waiting_scan" : "disconnected",
        qrCodeBase64: value,
        error: value ? null : qr.error || "Não foi possível gerar o QR Code",
      });
    }

    let phone: string | null = null;
    if (connected) {
      const device = await zapiCall(creds, "/device");
      const pData: any = device.data || {};
      phone = pData?.phone || pData?.phoneNumber || null;
    }
    return json({
      ok: true,
      sector,
      status: connected ? "connected" : "disconnected",
      phone,
      raw: sData,
    });
  } catch (e: any) {
    return json({ ok: false, sector, error: String(e?.message || e) });
  }
});
