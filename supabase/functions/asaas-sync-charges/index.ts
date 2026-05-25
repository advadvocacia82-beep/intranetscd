// Sincroniza cobranças do Asaas para a tabela local asaas_charges.
// - Pagina /v3/payments?limit=100 filtrando dateCreated[ge]=últimos 180 dias.
// - Faz upsert por asaas_id mantendo o mesmo shape do webhook.
// - Para PIX/UNDEFINED sem QR no banco, busca /payments/{id}/pixQrCode.
// Pode ser chamada por usuário autenticado (botão Atualizar) ou pelo cron (sem JWT).

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const ASAAS_BASE = "https://api.asaas.com/v3";
const ASAAS_API_KEY = Deno.env.get("ASAAS_API_KEY");

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

async function asaasFetch(path: string) {
  const res = await fetch(`${ASAAS_BASE}${path}`, {
    headers: {
      "Content-Type": "application/json",
      "User-Agent": "IntranetSCD/1.0",
      access_token: ASAAS_API_KEY!,
    },
  });
  const text = await res.text();
  let data: any = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = { raw: text }; }
  return { ok: res.ok, status: res.status, data };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  if (!ASAAS_API_KEY) return json({ error: "ASAAS_API_KEY não configurada" }, 500);

  const service = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false } }
  );

  // Janela de busca (últimos N dias) — configurável via query
  const url = new URL(req.url);
  const days = Math.max(1, Math.min(Number(url.searchParams.get("days") || "1825"), 3650));
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

  console.log("[asaas-sync-charges] start", { since, days });

  let offset = 0;
  const limit = 100;
  let fetched = 0;
  let upserted = 0;
  const errors: string[] = [];
  const customerCache = new Map<string, { name: string; phone: string | null; email: string | null; cpfCnpj: string | null }>();

  async function getCustomer(id: string) {
    if (!id) return null;
    if (customerCache.has(id)) return customerCache.get(id)!;
    try {
      const r = await asaasFetch(`/customers/${id}`);
      if (r.ok && r.data) {
        const info = {
          name: r.data.name || id,
          phone: r.data.mobilePhone || r.data.phone || null,
          email: r.data.email || null,
          cpfCnpj: r.data.cpfCnpj || null,
        };
        customerCache.set(id, info);
        return info;
      }
    } catch (_) { /* ignore */ }
    return null;
  }

  while (true) {
    const r = await asaasFetch(
      `/payments?limit=${limit}&offset=${offset}&dateCreated[ge]=${since}`
    );
    if (!r.ok) {
      errors.push(`fetch offset=${offset}: ${r.status} ${JSON.stringify(r.data)}`);
      break;
    }
    const list: any[] = r.data?.data ?? [];
    fetched += list.length;
    if (list.length === 0) break;

    for (const p of list) {
      // PIX QR (apenas quando aplicável e ainda não tivermos)
      let pixPayload: string | null = null;
      let pixEncodedImage: string | null = null;
      if (p.billingType === "PIX" || p.billingType === "UNDEFINED") {
        try {
          const pix = await asaasFetch(`/payments/${p.id}/pixQrCode`);
          if (pix.ok) {
            pixPayload = pix.data?.payload ?? null;
            pixEncodedImage = pix.data?.encodedImage ?? null;
          }
        } catch (_) { /* ignore */ }
      }

      const cust = await getCustomer(p.customer);

      const row = {
        asaas_id: p.id,
        asaas_customer_id: p.customer ?? null,
        customer_name: cust?.name ?? p.customerName ?? p.customer ?? "—",
        customer_phone: cust?.phone ?? null,
        customer_email: cust?.email ?? null,
        customer_cpf_cnpj: cust?.cpfCnpj ?? null,
        billing_type: p.billingType ?? "UNDEFINED",
        value: p.value ?? 0,
        net_value: p.netValue ?? null,
        due_date: p.dueDate ?? new Date().toISOString().slice(0, 10),
        description: p.description ?? null,
        external_reference: p.externalReference ?? null,
        status: p.status ?? "PENDING",
        payment_date: p.paymentDate ?? p.confirmedDate ?? p.clientPaymentDate ?? null,
        client_payment_date: p.clientPaymentDate ?? p.paymentDate ?? p.confirmedDate ?? null,

        paid_value: p.netValue ?? p.value ?? null,
        invoice_url: p.invoiceUrl ?? null,
        bank_slip_url: p.bankSlipUrl ?? null,
        transaction_receipt_url: p.transactionReceiptUrl ?? null,
        pix_qr_code: pixPayload,
        pix_qr_image: pixEncodedImage,
        bank_slip_barcode: p.identificationField ?? p.nossoNumero ?? null,
        raw_payload: p,
      };

      const { error: upErr } = await service
        .from("asaas_charges")
        .upsert(row, { onConflict: "asaas_id" });

      if (upErr) {
        errors.push(`upsert ${p.id}: ${upErr.message}`);
      } else {
        upserted++;
      }
    }

    if (list.length < limit) break;
    offset += limit;
    if (offset > 100000) break; // hard cap defensivo
  }

  console.log("[asaas-sync-charges] done", { fetched, upserted, errors: errors.length });

  return json({ ok: true, fetched, upserted, errors });
});
