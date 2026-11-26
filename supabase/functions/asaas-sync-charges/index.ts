// Sincroniza cobranças Asaas de forma controlada para evitar 429.
//
// Modos:
//   - { payment_ids: ["pay_..."], ... }  → revalida só esses IDs (botão de linha).
//   - { only_open: true, period_start, period_end } → revalida só cobranças
//       em ABERTO (PENDING/OVERDUE/AWAITING_*) cujo vencimento cai no período.
//   - { full: true, days: 1825 } → fallback histórico antigo (cron mensal).
//
// Em todos os modos:
//   - Pula cobranças com last_sync_at < 15 min e status final.
//   - Usa fila/backoff em 429.
//   - Atualiza last_sync_at e last_synced_status mesmo quando nada mudou.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { asaasFetch, AsaasRateLimitError } from "../_shared/asaas-client.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const FRESH_WINDOW_MS = 15 * 60 * 1000;
const FINAL_STATUSES = new Set(["RECEIVED", "CONFIRMED", "REFUNDED", "DELETED", "RECEIVED_IN_CASH"]);

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function today() {
  return new Date().toISOString().slice(0, 10);
}

function firstDayOfMonth(d = new Date()) {
  return new Date(d.getFullYear(), d.getMonth(), 1).toISOString().slice(0, 10);
}

function lastDayOfMonth(d = new Date()) {
  return new Date(d.getFullYear(), d.getMonth() + 1, 0).toISOString().slice(0, 10);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  const service = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false } },
  );

  let body: any = {};
  try {
    if (req.method === "POST") body = await req.json().catch(() => ({}));
  } catch (_) { /* ignore */ }

  const url = new URL(req.url);
  const fullMode = body.full === true || url.searchParams.get("full") === "1";
  const onlyOpen = body.only_open !== false; // default true
  const forceRefresh = body.force_refresh === true;
  const paymentIds: string[] = Array.isArray(body.payment_ids) ? body.payment_ids.filter(Boolean) : [];

  console.log("[asaas-sync-charges] mode", { fullMode, onlyOpen, forceRefresh, paymentIds: paymentIds.length });

  // Determina quais IDs revalidar
  let targetIds: string[] = [];

  try {
    if (paymentIds.length > 0) {
      // Mesmo no modo "botão de linha", aplica freshness + status final
      // para não martelar o Asaas com cobranças já liquidadas ou recém-sync.
      const { data, error } = await service
        .from("asaas_charges")
        .select("asaas_id, status, last_sync_at")
        .in("asaas_id", paymentIds);
      if (error) throw error;
      const byId = new Map<string, any>((data ?? []).map((r: any) => [r.asaas_id, r]));
      targetIds = paymentIds.filter((id) => {
        if (forceRefresh) return true;
        const row = byId.get(id);
        if (!row) return true; // nunca sincronizado → permitir
        if (FINAL_STATUSES.has(row.status)) return false;
        if (!row.last_sync_at) return true;
        return Date.now() - new Date(row.last_sync_at).getTime() > FRESH_WINDOW_MS;
      });
      const skipped = paymentIds.length - targetIds.length;
      if (skipped > 0) {
        console.log("[asaas-sync-charges] skipped fresh/final ids:", skipped);
      }
    } else if (fullMode) {
      // Sync completo do período antigo (cron mensal) — só pega abertos para reduzir custo
      const days = Math.max(30, Math.min(Number(body.days ?? url.searchParams.get("days") ?? 365), 3650));
      const since = new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);
      const { data, error } = await service
        .from("asaas_charges")
        .select("asaas_id, status, last_sync_at")
        .gte("due_date", since)
        .in("status", ["PENDING", "OVERDUE", "AWAITING_RISK_ANALYSIS", "AWAITING_PAYMENT"])
        .limit(500);
      if (error) throw error;
      targetIds = (data ?? []).map((r: any) => r.asaas_id).filter(Boolean);
    } else {
      // Modo padrão: período (default = mês atual), só abertos
      const periodStart = body.period_start || url.searchParams.get("period_start") || firstDayOfMonth();
      const periodEnd = body.period_end || url.searchParams.get("period_end") || lastDayOfMonth();
      let q = service
        .from("asaas_charges")
        .select("asaas_id, status, last_sync_at, due_date")
        .gte("due_date", periodStart)
        .lte("due_date", periodEnd)
        .order("due_date", { ascending: true })
        .limit(200);
      if (onlyOpen) {
        q = q.in("status", ["PENDING", "OVERDUE", "AWAITING_RISK_ANALYSIS", "AWAITING_PAYMENT"]);
      }
      const { data, error } = await q;
      if (error) throw error;
      targetIds = (data ?? [])
        .filter((r: any) => {
          if (FINAL_STATUSES.has(r.status)) return false;
          if (!r.last_sync_at) return true;
          return Date.now() - new Date(r.last_sync_at).getTime() > FRESH_WINDOW_MS;
        })
        .map((r: any) => r.asaas_id)
        .filter(Boolean);
    }
  } catch (e) {
    console.error("[asaas-sync-charges] select failed", e);
    return json({ error: "Falha ao selecionar cobranças locais", detail: String(e) }, 500);
  }

  console.log("[asaas-sync-charges] targets", targetIds.length);

  if (targetIds.length === 0) {
    return json({ ok: true, fetched: 0, upserted: 0, errors: [], skipped: "nothing-to-sync" });
  }

  let fetched = 0;
  let upserted = 0;
  const errors: string[] = [];
  let hitRateLimit = false;

  // Cache em memória de nomes resolvidos durante esta execução
  const nameCache = new Map<string, string>();

  function isValidName(name: string | null | undefined): boolean {
    if (!name) return false;
    const v = name.trim();
    if (!v) return false;
    if (["—", "-", "–", "null", "NULL", "Cliente não identificado"].includes(v)) return false;
    if (/^cus_[0-9a-z]+$/i.test(v)) return false;
    if (/^customer_[0-9a-z]+$/i.test(v)) return false;
    return true;
  }

  async function resolveCustomerName(customerId: string | null | undefined): Promise<string> {
    if (!customerId) return "";
    if (nameCache.has(customerId)) return nameCache.get(customerId)!;
    // 1) cache local (asaas_customers)
    try {
      const { data } = await service
        .from("asaas_customers")
        .select("name")
        .eq("asaas_id", customerId)
        .maybeSingle();
      if (data?.name && isValidName(data.name)) {
        nameCache.set(customerId, data.name);
        return data.name;
      }
    } catch (_) { /* ignore */ }
    // 2) Asaas API
    try {
      const c = await asaasFetch(`/customers/${encodeURIComponent(customerId)}`);
      if (c.ok && c.data?.name) {
        const name = String(c.data.name).trim();
        if (isValidName(name)) {
          await service.from("asaas_customers").upsert(
            {
              asaas_id: customerId,
              name,
              cpf_cnpj: c.data.cpfCnpj ?? null,
              email: c.data.email ?? null,
              phone: c.data.phone ?? null,
              mobile_phone: c.data.mobilePhone ?? null,
              raw_payload: c.data,
              last_synced_at: new Date().toISOString(),
              last_resolution_error: null,
            },
            { onConflict: "asaas_id" },
          );
          nameCache.set(customerId, name);
          return name;
        }
        // Asaas devolveu placeholder — registra erro, não cacheia nome ruim.
        await service.from("asaas_customers").upsert(
          {
            asaas_id: customerId,
            name: null,
            raw_payload: c.data,
            last_synced_at: new Date().toISOString(),
            last_resolution_error: "asaas_returned_placeholder",
          },
          { onConflict: "asaas_id" },
        );
      }
    } catch (e) {
      if (e instanceof AsaasRateLimitError) throw e;
      console.warn("[asaas-sync-charges] resolveCustomerName failed", customerId, String(e));
    }
    nameCache.set(customerId, "");
    return "";
  }

  for (const id of targetIds) {
    if (hitRateLimit) break;
    try {
      const r = await asaasFetch(`/payments/${encodeURIComponent(id)}`);
      fetched += 1;
      if (!r.ok) {
        errors.push(`fetch ${id}: ${r.status}`);
        continue;
      }
      const p = r.data;

      let pixPayload: string | null = null;
      let pixEncodedImage: string | null = null;
      if ((p.billingType === "PIX" || p.billingType === "UNDEFINED") && p.status !== "RECEIVED") {
        try {
          const pix = await asaasFetch(`/payments/${id}/pixQrCode`);
          if (pix.ok) {
            pixPayload = pix.data?.payload ?? null;
            pixEncodedImage = pix.data?.encodedImage ?? null;
          }
        } catch (_) { /* ignore */ }
      }

      const resolvedName = await resolveCustomerName(p.customer);

      const row: Record<string, unknown> = {
        asaas_id: p.id,
        asaas_customer_id: p.customer ?? null,
        billing_type: p.billingType ?? "UNDEFINED",
        value: p.value ?? 0,
        net_value: p.netValue ?? null,
        due_date: p.dueDate ?? today(),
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
      if (resolvedName) row.customer_name = resolvedName;
      if (pixPayload) row.pix_qr_code = pixPayload;
      if (pixEncodedImage) row.pix_qr_image = pixEncodedImage;

      const { error: upErr } = await service
        .from("asaas_charges")
        .upsert(row, { onConflict: "asaas_id" });
      if (upErr) errors.push(`upsert ${id}: ${upErr.message}`);
      else upserted += 1;
    } catch (e) {
      if (e instanceof AsaasRateLimitError) {
        hitRateLimit = true;
        errors.push("rate-limit");
        break;
      }
      errors.push(`${id}: ${String(e)}`);
    }
  }

  console.log("[asaas-sync-charges] done", { fetched, upserted, errors: errors.length, hitRateLimit });

  if (hitRateLimit && upserted === 0) {
    return json(
      {
        ok: false,
        rate_limited: true,
        error: "Limite temporário da API Asaas atingido. Estamos exibindo os últimos dados salvos. Tente atualizar novamente em alguns minutos.",
        fetched,
        upserted,
      },
      429,
    );
  }

  return json({ ok: true, fetched, upserted, errors, rate_limited: hitRateLimit });
});
