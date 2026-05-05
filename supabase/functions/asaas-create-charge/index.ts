// Cria/sincroniza cliente no Asaas e gera uma cobrança (BOLETO/PIX/CREDIT_CARD/UNDEFINED).
// Requer JWT do usuário autenticado.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { requireApprovedUser } from "../_shared/auth.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

const ASAAS_BASE = "https://api.asaas.com/v3";
const ASAAS_API_KEY = Deno.env.get("ASAAS_API_KEY");

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

async function asaasFetch(path: string, init: RequestInit = {}) {
  const res = await fetch(`${ASAAS_BASE}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      "User-Agent": "IntranetSCD/1.0",
      access_token: ASAAS_API_KEY!,
      ...(init.headers || {}),
    },
  });
  const text = await res.text();
  let data: any = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { raw: text };
  }
  return { ok: res.ok, status: res.status, data };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  // Onda 1 — guardião de autenticação centralizado
  try {
    await requireApprovedUser(req);
  } catch (resp) {
    if (resp instanceof Response) return resp;
    throw resp;
  }

  if (!ASAAS_API_KEY) {
    return json({ error: "ASAAS_API_KEY não configurada" }, 500);
  }

  const authHeader = req.headers.get("Authorization");
  if (!authHeader?.startsWith("Bearer ")) {
    return json({ error: "Unauthorized" }, 401);
  }

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_ANON_KEY")!,
    { global: { headers: { Authorization: authHeader } } }
  );
  const token = authHeader.replace("Bearer ", "");
  const { data: claims, error: cErr } = await supabase.auth.getClaims(token);
  if (cErr || !claims?.claims) return json({ error: "Unauthorized" }, 401);
  const userId = claims.claims.sub;

  let body: any;
  try { body = await req.json(); } catch { return json({ error: "Invalid JSON" }, 400); }

  const {
    customer_name,
    customer_cpf_cnpj,
    customer_email,
    customer_phone,
    billing_type = "UNDEFINED", // BOLETO | PIX | CREDIT_CARD | UNDEFINED
    value,
    due_date, // YYYY-MM-DD
    description,
    external_reference,
    interest_percent, // % ao mês
    fine_percent, // % multa
    discount_value,
    discount_due_days,
    installment_count,
    installment_value,
  } = body || {};

  if (!customer_name || !value || !due_date) {
    return json({ error: "Campos obrigatórios: customer_name, value, due_date" }, 400);
  }

  console.log("[asaas-create-charge] start", { customer_name, value, due_date, billing_type });

  // 1. Buscar/criar cliente
  let asaasCustomerId: string | null = null;
  try {
    if (customer_cpf_cnpj) {
      const search = await asaasFetch(`/customers?cpfCnpj=${encodeURIComponent(customer_cpf_cnpj)}`);
      if (search.ok && search.data?.data?.length > 0) {
        asaasCustomerId = search.data.data[0].id;
        console.log("[asaas-create-charge] existing customer", asaasCustomerId);
      }
    }
    if (!asaasCustomerId) {
      const create = await asaasFetch("/customers", {
        method: "POST",
        body: JSON.stringify({
          name: customer_name,
          cpfCnpj: customer_cpf_cnpj || undefined,
          email: customer_email || undefined,
          mobilePhone: customer_phone || undefined,
        }),
      });
      if (!create.ok) {
        console.error("[asaas-create-charge] customer create failed", create);
        return json({ error: "Falha ao criar cliente no Asaas", detail: create.data }, 400);
      }
      asaasCustomerId = create.data.id;
      console.log("[asaas-create-charge] created customer", asaasCustomerId);
    }
  } catch (e) {
    console.error("[asaas-create-charge] customer error", e);
    return json({ error: "Erro ao processar cliente", detail: String(e) }, 500);
  }

  // 2. Criar cobrança
  const payload: any = {
    customer: asaasCustomerId,
    billingType: billing_type,
    value: Number(value),
    dueDate: due_date,
    description: description || undefined,
    externalReference: external_reference || undefined,
  };
  if (interest_percent) payload.interest = { value: Number(interest_percent) };
  if (fine_percent) payload.fine = { value: Number(fine_percent) };
  if (discount_value && discount_due_days != null) {
    payload.discount = { value: Number(discount_value), dueDateLimitDays: Number(discount_due_days) };
  }
  if (installment_count && installment_value) {
    payload.installmentCount = Number(installment_count);
    payload.installmentValue = Number(installment_value);
  }

  const charge = await asaasFetch("/payments", {
    method: "POST",
    body: JSON.stringify(payload),
  });

  if (!charge.ok) {
    console.error("[asaas-create-charge] charge failed", charge);
    return json({ error: "Falha ao criar cobrança", detail: charge.data }, 400);
  }

  const p = charge.data;
  console.log("[asaas-create-charge] created", p.id, p.status);

  // 3. Buscar QR PIX se aplicável
  let pixPayload: string | null = null;
  let pixEncodedImage: string | null = null;
  if (billing_type === "PIX" || billing_type === "UNDEFINED") {
    try {
      const pix = await asaasFetch(`/payments/${p.id}/pixQrCode`);
      if (pix.ok) {
        pixPayload = pix.data?.payload ?? null;
        pixEncodedImage = pix.data?.encodedImage ?? null;
      }
    } catch (e) {
      console.warn("[asaas-create-charge] pix qr fetch failed", e);
    }
  }

  // 4. Salvar no banco
  const service = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false } }
  );

  const row = {
    asaas_id: p.id,
    asaas_customer_id: asaasCustomerId,
    customer_name,
    customer_cpf_cnpj: customer_cpf_cnpj || null,
    customer_email: customer_email || null,
    customer_phone: customer_phone || null,
    billing_type: p.billingType,
    value: p.value,
    net_value: p.netValue ?? null,
    due_date: p.dueDate,
    description: p.description ?? null,
    external_reference: p.externalReference ?? null,
    status: p.status ?? "PENDING",
    invoice_url: p.invoiceUrl ?? null,
    bank_slip_url: p.bankSlipUrl ?? null,
    pix_qr_code: pixPayload,
    pix_qr_image: pixEncodedImage,
    raw_payload: p,
    created_by: userId,
  };

  const { error: dbErr } = await service
    .from("asaas_charges")
    .upsert(row, { onConflict: "asaas_id" });

  if (dbErr) {
    console.error("[asaas-create-charge] db error", dbErr);
  }

  return json({
    ok: true,
    charge: {
      ...row,
      invoice_url: p.invoiceUrl,
      bank_slip_url: p.bankSlipUrl,
      pix_payload: pixPayload,
      pix_image: pixEncodedImage,
    },
  });
});
