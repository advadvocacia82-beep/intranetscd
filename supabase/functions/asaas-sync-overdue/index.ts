// Varre TODAS as cobranças em atraso do Asaas (status=OVERDUE) paginando
// por /payments até esgotar. Faz upsert em asaas_charges + resolve nomes
// de clientes ausentes. Usa fila + backoff do asaas-client compartilhado.
//
// Uso: POST {} → varre tudo. Retorno: { ok, fetched, upserted, pages }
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
  const limit = Math.min(Number(body.page_size ?? 100), 100);
  const maxPages = Math.min(Number(body.max_pages ?? 50), 200);
  const statuses: string[] = Array.isArray(body.statuses) && body.statuses.length
    ? body.statuses
    : ["OVERDUE"];

  let fetched = 0;
  let upserted = 0;
  let pages = 0;
  const errors: string[] = [];
  const nameCache = new Map<string, string>();

  async function resolveName(cid: string | null | undefined): Promise<string> {
    if (!cid) return "";
    if (nameCache.has(cid)) return nameCache.get(cid)!;
    try {
      const { data } = await service.from("asaas_customers").select("name").eq("asaas_id", cid).maybeSingle();
      if (data?.name && isValidName(data.name)) { nameCache.set(cid, data.name); return data.name; }
    } catch { /* ignore */ }
    try {
      const c = await asaasFetch(`/customers/${encodeURIComponent(cid)}`);
      if (c.ok && c.data?.name) {
        const name = String(c.data.name).trim();
        await service.from("asaas_customers").upsert({
          asaas_id: cid,
          name: isValidName(name) ? name : null,
          cpf_cnpj: c.data.cpfCnpj ?? null,
          email: c.data.email ?? null,
          phone: c.data.phone ?? null,
          mobile_phone: c.data.mobilePhone ?? null,
          raw_payload: c.data,
          last_synced_at: new Date().toISOString(),
        }, { onConflict: "asaas_id" });
        if (isValidName(name)) { nameCache.set(cid, name); return name; }
      }
    } catch (e) {
      if (e instanceof AsaasRateLimitError) throw e;
    }
    nameCache.set(cid, "");
    return "";
  }

  try {
    for (const status of statuses) {
      let offset = 0;
      for (let i = 0; i < maxPages; i++) {
        const url = `/payments?status=${status}&limit=${limit}&offset=${offset}`;
        const r = await asaasFetch(url);
        pages += 1;
        if (!r.ok) { errors.push(`page ${status}@${offset}: ${r.status}`); break; }
        const list: any[] = r.data?.data ?? [];
        fetched += list.length;

        for (const p of list) {
          try {
            const resolvedName = await resolveName(p.customer);
            const row: Record<string, unknown> = {
              asaas_id: p.id,
              asaas_customer_id: p.customer ?? null,
              billing_type: p.billingType ?? "UNDEFINED",
              value: p.value ?? 0,
              net_value: p.netValue ?? null,
              due_date: p.dueDate ?? null,
              description: p.description ?? null,
              external_reference: p.externalReference ?? null,
              status: p.status ?? "OVERDUE",
              last_synced_status: p.status ?? null,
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
            if (resolvedName) row.customer_name = resolvedName;
            const { error: upErr } = await service.from("asaas_charges").upsert(row, { onConflict: "asaas_id" });
            if (upErr) errors.push(`upsert ${p.id}: ${upErr.message}`);
            else upserted += 1;
          } catch (e) {
            if (e instanceof AsaasRateLimitError) throw e;
            errors.push(`row ${p.id}: ${String(e)}`);
          }
        }

        const hasMore = r.data?.hasMore === true || list.length === limit;
        if (!hasMore) break;
        offset += limit;
      }
    }
  } catch (e) {
    if (e instanceof AsaasRateLimitError) {
      return json({ ok: false, rate_limited: true, fetched, upserted, pages, errors }, 429);
    }
    return json({ ok: false, error: String(e), fetched, upserted, pages, errors }, 500);
  }

  console.log("[asaas-sync-overdue] done", { fetched, upserted, pages, errors: errors.length });
  return json({ ok: true, fetched, upserted, pages, errors });
});
