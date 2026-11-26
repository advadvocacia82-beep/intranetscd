// Full paginated Asaas sync for Boletos & Cobranças.
// - Percorre TODAS as páginas de /payments (sem filtro de status).
// - Resolve nomes/CPF/e-mail/telefone dos clientes.
// - Faz upsert em asaas_charges por asaas_id (evita duplicidade).
// - Retorna relatório detalhado {analyzed, created, updated, linked, errors}.
//
// Body opcional:
//   { page_size?: number (max 100),
//     max_pages?: number (max 500),
//     date_from?: "YYYY-MM-DD" (dueDate >=),
//     date_to?:   "YYYY-MM-DD" (dueDate <=) }
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { asaasFetch, AsaasRateLimitError } from "../_shared/asaas-client.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function isValidName(name: string | null | undefined): boolean {
  if (!name) return false;
  const v = String(name).trim();
  if (!v) return false;
  if (["—", "-", "–", "null", "NULL", "Cliente não identificado"].includes(v)) return false;
  if (/^cus_[0-9a-z]+$/i.test(v)) return false;
  if (/^customer_[0-9a-z]+$/i.test(v)) return false;
  return true;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  const service = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false } },
  );

  const body: any = await req.json().catch(() => ({}));
  const pageSize = Math.min(Math.max(Number(body.page_size ?? 100), 10), 100);
  const maxPages = Math.min(Math.max(Number(body.max_pages ?? 300), 1), 500);
  const dateFrom: string | null = body.date_from || null;
  const dateTo: string | null = body.date_to || null;

  let analyzed = 0;
  let created = 0;
  let updated = 0;
  let linked = 0;
  let pages = 0;
  const errors: string[] = [];

  // Cache de clientes desta execução
  type CustomerInfo = { name: string; cpfCnpj: string | null; email: string | null; phone: string | null; mobile: string | null };
  const custCache = new Map<string, CustomerInfo>();

  async function resolveCustomer(cid: string | null | undefined): Promise<CustomerInfo> {
    const empty: CustomerInfo = { name: "", cpfCnpj: null, email: null, phone: null, mobile: null };
    if (!cid) return empty;
    if (custCache.has(cid)) return custCache.get(cid)!;
    // 1) cache local
    try {
      const { data } = await service
        .from("asaas_customers")
        .select("name, cpf_cnpj, email, phone, mobile_phone")
        .eq("asaas_id", cid)
        .maybeSingle();
      if (data && isValidName(data.name)) {
        const info: CustomerInfo = {
          name: data.name!,
          cpfCnpj: data.cpf_cnpj ?? null,
          email: data.email ?? null,
          phone: data.phone ?? null,
          mobile: data.mobile_phone ?? null,
        };
        custCache.set(cid, info);
        return info;
      }
    } catch { /* ignore */ }
    // 2) Asaas API
    try {
      const c = await asaasFetch(`/customers/${encodeURIComponent(cid)}`);
      if (c.ok && c.data) {
        const rawName = String(c.data.name ?? "").trim();
        const info: CustomerInfo = {
          name: isValidName(rawName) ? rawName : "",
          cpfCnpj: c.data.cpfCnpj ?? null,
          email: c.data.email ?? null,
          phone: c.data.phone ?? null,
          mobile: c.data.mobilePhone ?? null,
        };
        await service.from("asaas_customers").upsert({
          asaas_id: cid,
          name: info.name || null,
          cpf_cnpj: info.cpfCnpj,
          email: info.email,
          phone: info.phone,
          mobile_phone: info.mobile,
          raw_payload: c.data,
          last_synced_at: new Date().toISOString(),
        }, { onConflict: "asaas_id" });
        custCache.set(cid, info);
        return info;
      }
    } catch (e) {
      if (e instanceof AsaasRateLimitError) throw e;
    }
    custCache.set(cid, empty);
    return empty;
  }

  try {
    let offset = 0;
    for (let i = 0; i < maxPages; i++) {
      const params = new URLSearchParams();
      params.set("limit", String(pageSize));
      params.set("offset", String(offset));
      if (dateFrom) params.set("dueDate[ge]", dateFrom);
      if (dateTo) params.set("dueDate[le]", dateTo);
      const r = await asaasFetch(`/payments?${params.toString()}`);
      pages += 1;
      if (!r.ok) {
        errors.push(`page@${offset}: HTTP ${r.status}`);
        break;
      }
      const list: any[] = r.data?.data ?? [];
      analyzed += list.length;

      // Pré-carrega existentes desta página para diferenciar created vs updated
      const ids = list.map((p) => p.id).filter(Boolean);
      let existing = new Set<string>();
      if (ids.length > 0) {
        const { data: existRows } = await service
          .from("asaas_charges")
          .select("asaas_id")
          .in("asaas_id", ids);
        existing = new Set((existRows ?? []).map((r: any) => r.asaas_id));
      }

      for (const p of list) {
        try {
          const cust = await resolveCustomer(p.customer);
          if (cust.name) linked += 1;
          const row: Record<string, unknown> = {
            asaas_id: p.id,
            asaas_customer_id: p.customer ?? null,
            billing_type: p.billingType ?? "UNDEFINED",
            value: p.value ?? 0,
            net_value: p.netValue ?? null,
            due_date: p.dueDate ?? null,
            description: p.description ?? null,
            external_reference: p.externalReference ?? null,
            status: p.deleted === true ? "DELETED" : (p.status ?? "PENDING"),
            last_synced_status: p.deleted === true ? "DELETED" : (p.status ?? null),
            last_sync_at: new Date().toISOString(),
            payment_date: p.paymentDate ?? p.confirmedDate ?? p.clientPaymentDate ?? null,
            client_payment_date: p.clientPaymentDate ?? p.paymentDate ?? null,
            paid_value: ["RECEIVED", "CONFIRMED", "RECEIVED_IN_CASH"].includes(String(p.status ?? "").toUpperCase()) ? (p.netValue ?? p.value ?? null) : null,
            invoice_url: p.invoiceUrl ?? null,
            bank_slip_url: p.bankSlipUrl ?? null,
            transaction_receipt_url: p.transactionReceiptUrl ?? null,
            bank_slip_barcode: p.identificationField ?? p.nossoNumero ?? null,
            raw_payload: p,
          };
          // Só grava dados do cliente quando foram resolvidos: um 429/erro/placeholder
          // não pode apagar nome, CPF, e-mail e telefone já gravados (a cobrança
          // sairia da checagem de duplicidade e perderia o telefone do WhatsApp).
          if (cust.name) row.customer_name = cust.name;
          if (cust.cpfCnpj) row.customer_cpf_cnpj = cust.cpfCnpj;
          if (cust.email) row.customer_email = cust.email;
          if (cust.mobile || cust.phone) row.customer_phone = cust.mobile || cust.phone;
          const { error: upErr } = await service.from("asaas_charges").upsert(row, { onConflict: "asaas_id" });
          if (upErr) {
            errors.push(`upsert ${p.id}: ${upErr.message}`);
          } else if (existing.has(p.id)) {
            updated += 1;
          } else {
            created += 1;
          }
        } catch (e) {
          if (e instanceof AsaasRateLimitError) throw e;
          errors.push(`row ${p.id}: ${String(e)}`);
        }
      }

      const hasMore = r.data?.hasMore === true || list.length === pageSize;
      if (!hasMore) break;
      offset += pageSize;
    }
  } catch (e) {
    if (e instanceof AsaasRateLimitError) {
      return json({ ok: false, rate_limited: true, analyzed, created, updated, linked, pages, errors }, 429);
    }
    return json({ ok: false, error: String(e), analyzed, created, updated, linked, pages, errors }, 500);
  }

  console.log("[asaas-sync-all-charges] done", { analyzed, created, updated, linked, pages, errors: errors.length });
  return json({ ok: true, analyzed, created, updated, linked, pages, errors });
});
