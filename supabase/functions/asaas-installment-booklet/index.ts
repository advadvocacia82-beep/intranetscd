import { requireApprovedUser, corsHeaders } from "../_shared/auth.ts";

const ASAAS_BASE = "https://api.asaas.com/v3";
const ASAAS_API_KEY = Deno.env.get("ASAAS_API_KEY");

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    await requireApprovedUser(req);
  } catch (resp) {
    if (resp instanceof Response) return resp;
    throw resp;
  }

  if (!ASAAS_API_KEY) {
    return json({ error: "ASAAS_API_KEY não configurada" }, 500);
  }

  let body: { installment_id?: string; filename?: string };
  try {
    body = await req.json();
  } catch {
    return json({ error: "JSON inválido" }, 400);
  }

  const installmentId = body?.installment_id?.trim();
  if (!installmentId) {
    return json({ error: "installment_id é obrigatório" }, 400);
  }

  const asaasRes = await fetch(`${ASAAS_BASE}/installments/${encodeURIComponent(installmentId)}/paymentBook`, {
    method: "GET",
    headers: {
      access_token: ASAAS_API_KEY,
      Accept: "application/pdf",
      "User-Agent": "IntranetSCD/1.0",
    },
  });

  if (!asaasRes.ok) {
    const contentType = asaasRes.headers.get("content-type") ?? "";
    let detail: unknown = null;
    if (contentType.includes("application/json")) {
      detail = await asaasRes.json().catch(() => null);
    } else {
      detail = await asaasRes.text().catch(() => null);
    }

    return json(
      {
        error: "Falha ao gerar PDF do carnê no Asaas",
        detail,
        status: asaasRes.status,
      },
      asaasRes.status,
    );
  }

  const pdfBytes = await asaasRes.arrayBuffer();
  const filename = (body?.filename || `carne-${installmentId}.pdf`).replace(/[^a-zA-Z0-9._-]/g, "-");

  return new Response(pdfBytes, {
    status: 200,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
});