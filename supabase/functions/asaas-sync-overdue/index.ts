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

  const inicio = Date.now();
  const TIME_BUDGET_MS = 110_000;
  const estourou = () => Date.now() - inicio > TIME_BUDGET_MS;
  let parcial = false;
  const vistos = new Set<string>();
  let pagasAtualizadas = 0;
  let revalidadas = 0;
  let excluidasNoAsaas = 0;
  let restantes = 0;
  let inexistentes = 0;

  const PAGOS = ["RECEIVED", "CONFIRMED", "RECEIVED_IN_CASH"];

  // Grava uma cobrança do Asaas em asaas_charges (o gatilho do banco atualiza o lançamento).
  async function salvar(p: any, statusPadrao: string) {
    const resolvedName = await resolveName(p.customer);
    const statusFinal = p.deleted === true ? "DELETED" : (p.status ?? statusPadrao);
    const pago = PAGOS.includes(String(statusFinal).toUpperCase());
    const row: Record<string, unknown> = {
      asaas_id: p.id,
      asaas_customer_id: p.customer ?? null,
      billing_type: p.billingType ?? "UNDEFINED",
      value: p.value ?? 0,
      net_value: p.netValue ?? null,
      due_date: p.dueDate ?? null,
      description: p.description ?? null,
      external_reference: p.externalReference ?? null,
      status: statusFinal,
      last_synced_status: statusFinal,
      last_sync_at: new Date().toISOString(),
      payment_date: p.paymentDate ?? p.confirmedDate ?? p.clientPaymentDate ?? null,
      client_payment_date: p.clientPaymentDate ?? p.paymentDate ?? null,
      paid_value: pago ? (p.netValue ?? p.value ?? null) : null,
      invoice_url: p.invoiceUrl ?? null,
      bank_slip_url: p.bankSlipUrl ?? null,
      transaction_receipt_url: p.transactionReceiptUrl ?? null,
      bank_slip_barcode: p.identificationField ?? p.nossoNumero ?? null,
      gateway_missing: false,
      raw_payload: p,
    };
    if (resolvedName) row.customer_name = resolvedName;
    const { error: upErr } = await service.from("asaas_charges").upsert(row, { onConflict: "asaas_id" });
    if (upErr) { errors.push(`upsert ${p.id}: ${upErr.message}`); return false; }
    vistos.add(String(p.id));
    return true;
  }

  // Varre TODAS as páginas de /payments para um conjunto de filtros.
  async function varrer(qsExtra: string, statusPadrao: string, contaComoPaga = false) {
    let offset = 0;
    for (let i = 0; i < maxPages; i++) {
      if (estourou()) { parcial = true; return; }
      const r = await asaasFetch(`/payments?${qsExtra}&limit=${limit}&offset=${offset}`);
      pages += 1;
      if (!r.ok) { errors.push(`page ${qsExtra}@${offset}: ${r.status}`); return; }
      const list: any[] = r.data?.data ?? [];
      fetched += list.length;
      for (const p of list) {
        if (estourou()) { parcial = true; return; }
        try {
          if (await salvar(p, statusPadrao)) { upserted += 1; if (contaComoPaga) pagasAtualizadas += 1; }
        } catch (e) {
          if (e instanceof AsaasRateLimitError) throw e;
          errors.push(`row ${p.id}: ${String(e)}`);
        }
      }
      if (!(r.data?.hasMore === true || list.length === limit)) return;
      offset += limit;
    }
  }

  try {
    // 1) Todas as cobranças em atraso no Asaas.
    for (const status of statuses) await varrer(`status=${encodeURIComponent(status)}`, "OVERDUE");

    // 2) Pagamentos recentes: sem isto, uma cobrança paga que o webhook perdeu continuaria
    //    "em atraso" aqui para sempre (a listagem de vencidas não traz as já pagas).
    const diasPagos = Math.min(Number(body.dias_pagos ?? 90), 400);
    const desde = new Date(Date.now() - diasPagos * 86400000).toISOString().slice(0, 10);
    for (const st of PAGOS) {
      if (estourou()) { parcial = true; break; }
      await varrer(`status=${st}&paymentDate[ge]=${desde}`, st, true);
    }

    // 3) Em atraso aqui, mas FORA da lista de vencidas do Asaas: foi paga, estornada, excluída
    //    ou mudou. Revalida individualmente (limite por execução, o Asaas tem limite de chamadas).
    const hojeStr = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Fortaleza" }).format(new Date());
    const maxStale = Math.min(Number(body.max_revalidar ?? 25), 60);
    const { data: locais } = await service
      .from("asaas_charges")
      .select("asaas_id")
      .in("status", ["OVERDUE", "PENDING"])
      .lt("due_date", hojeStr)
      .is("replaced_by_charge_id", null)
      .order("last_sync_at", { ascending: true, nullsFirst: true })
      .limit(500);
    const stale = (locais ?? []).map((c: any) => String(c.asaas_id)).filter((id: string) => !vistos.has(id));
    for (const id of stale.slice(0, maxStale)) {
      if (estourou()) { parcial = true; break; }
      const r = await asaasFetch(`/payments/${encodeURIComponent(id)}`);
      revalidadas += 1;
      if (r.status === 404) {
        inexistentes += 1;
        await service.from("asaas_charges").update({ gateway_missing: true, last_validated_at: new Date().toISOString(), last_sync_at: new Date().toISOString() }).eq("asaas_id", id);
        continue;
      }
      if (!r.ok || !r.data?.id) { errors.push(`revalidar ${id}: ${r.status}`); continue; }
      if (r.data.deleted === true) excluidasNoAsaas += 1;
      if (await salvar(r.data, "PENDING")) upserted += 1;
    }
    if (stale.length > maxStale) parcial = true;
    restantes = Math.max(0, stale.length - maxStale);
  } catch (e) {
    if (e instanceof AsaasRateLimitError) {
      return json({ ok: false, rate_limited: true, fetched, upserted, pages, pagasAtualizadas, revalidadas, errors }, 429);
    }
    return json({ ok: false, error: String(e), fetched, upserted, pages, errors }, 500);
  }

  console.log("[asaas-sync-overdue] done", { fetched, upserted, pages, pagasAtualizadas, revalidadas, errors: errors.length });
  return json({
    ok: true, fetched, upserted, pages, errors,
    pagas_atualizadas: pagasAtualizadas,
    revalidadas, excluidas_no_asaas: excluidasNoAsaas, inexistentes,
    restantes_para_revalidar: restantes,
    parcial, // true = parou por tempo/limite: rode de novo para continuar
  });
});
