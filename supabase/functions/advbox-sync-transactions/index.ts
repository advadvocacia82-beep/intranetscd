// Sincroniza transações do ADVBOX -> fin_lancamentos (UPSERT por advbox_transaction_id).

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { requireApprovedUser } from "../_shared/auth.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

const ADVBOX_BASE_URL = "https://app.advbox.com.br/api/v1";

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function parseDate(s: any): string | null {
  if (!s) return null;
  const str = String(s);
  if (/^\d{4}-\d{2}-\d{2}/.test(str)) return str.slice(0, 10);
  const m = str.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  if (m) return `${m[3]}-${m[2]}-${m[1]}`;
  return null;
}

// Aceita MM/YYYY, YYYY-MM, ou data completa. Retorna YYYY-MM-01.
function parseCompetencia(s: any): string | null {
  if (!s) return null;
  const str = String(s).trim();
  let m = str.match(/^(\d{2})\/(\d{4})$/);
  if (m) return `${m[2]}-${m[1]}-01`;
  m = str.match(/^(\d{4})-(\d{2})$/);
  if (m) return `${m[1]}-${m[2]}-01`;
  m = str.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-01`;
  m = str.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  if (m) return `${m[3]}-${m[2]}-01`;
  return null;
}

// RODADA 35: prefere o campo estrutural da ADVBox (entry_type/type/nature/direction).
// Só cai no heurístico por categoria se a API não trouxer nada explícito.
function determineTipo(t: any, categoryName: string): "receita" | "despesa" {
  const explicit = String(
    t?.entry_type ?? t?.type ?? t?.nature ?? t?.direction ?? t?.category_type ?? ""
  ).toLowerCase().trim();
  if (explicit) {
    if (["income","revenue","credit","receita","in","entrada"].some(k => explicit.includes(k))) return "receita";
    if (["expense","outcome","outflow","debit","despesa","out","saida","saída"].some(k => explicit.includes(k))) return "despesa";
  }
  // categories_revenue / categories_expense são campos numericos que a ADVBox às vezes preenche
  if (t?.categories_revenue != null && t?.categories_expense == null) return "receita";
  if (t?.categories_expense != null && t?.categories_revenue == null) return "despesa";

  const c = (categoryName || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const revenue = ["honorario","honorarios","receita","alvara","alvaras","reembolso de custo","reembolso de custos","reembolso cliente","entrada de honor","sucumbencia","consultoria","mensalidade","precatorio","rpv"];
  const expense = ["gastos","custas","taxas","repasses","salario","salarios","ferias","fgts","inss","vale ","13o salario","distribuicao","aluguel","condominio","energia","contador","anuidade","marketing","anuncios","propaganda","simples nacional","tributos","impostos","iptu","hotel","materiais","confraternizacoes","informatica","investimentos","despesa","despesas","pagamento","pagamentos","adiantamentos","retirada","internet","diaria"];
  for (const p of revenue) if (c.includes(p)) return "receita";
  for (const p of expense) if (c.includes(p)) return "despesa";
  return "despesa";
}

function mapStatus(t: any): string {
  const dt = parseDate(t.date_payment ?? t.payment_date ?? t.paid_at);
  if (dt) return "pago";
  if (t.paid === true) return "pago";
  const s = String(t.status || "").toLowerCase();
  if (s === "paid" || s === "pago") return "pago";
  return "pendente";
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  // DESATIVADA: rotina antiga sem os filtros de espelho do Asaas, parcelas e transferências —
  // gravava receitas em dobro. A importação oficial é a `sync-advbox-financial`.
  if (Deno.env.get("ADVBOX_SYNC_TRANSACTIONS_LEGADO") !== "1") {
    return new Response(JSON.stringify({ error: "Rotina desativada. Use a sincronização financeira oficial (sync-advbox-financial)." }), {
      status: 410, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
  try {
    try { await requireApprovedUser(req); } catch (r) { if (r instanceof Response) return r; throw r; }

    const advToken = Deno.env.get("ADVBOX_API_TOKEN");
    if (!advToken) return json({ error: "ADVBOX_API_TOKEN ausente" }, 500);

    const service = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      { auth: { persistSession: false } },
    );

    const now = new Date().toISOString();
    let offset = 0;
    const limit = 200; // RODADA 16: cap silencioso ADVBox — força 200 e break-on-empty
    let inserted = 0;
    let updated = 0;
    let totalFetched = 0;
    let pagesFetched = 0;


    for (let i = 0; i < 60; i++) {
      const url = new URL(`${ADVBOX_BASE_URL}/transactions`);
      url.searchParams.set("limit", String(limit));
      url.searchParams.set("offset", String(offset));
      const res = await fetch(url.toString(), {
        headers: { Authorization: `Bearer ${advToken}`, "Content-Type": "application/json" },
      });
      if (!res.ok) {
        const t = await res.text().catch(() => "");
        throw new Error(`ADVBOX transactions ${res.status}: ${t.slice(0, 200)}`);
      }
      const data = await res.json();
      const items: any[] = Array.isArray(data?.data) ? data.data : Array.isArray(data) ? data : [];
      console.log(`[transactions] offset ${offset}: ${items.length} items`);
      if (items.length === 0) break;
      pagesFetched++;
      totalFetched += items.length;


      const ids = items.map((t) => String(t.id)).filter(Boolean);
      const { data: existing } = await service
        .from("fin_lancamentos")
        .select("advbox_transaction_id")
        .in("advbox_transaction_id", ids);
      const existingSet = new Set((existing ?? []).map((r: any) => String(r.advbox_transaction_id)));

      const rows = items.map((t: any) => {
        const categoria = typeof t.category === "string" ? t.category : (t.category?.name ?? null);
        const costCenter = typeof t.cost_center === "string" ? t.cost_center : (t.cost_center?.name ?? null);
        const tipo = determineTipo(t, categoria || "");
        const valor = Math.abs(Number(t.amount ?? t.value ?? t.valor ?? 0) || 0);
        const cliente =
          t.customer?.name ?? t.customers?.[0]?.name ?? t.customer_name ?? t.name ?? t.identification ?? null;
        return {
          advbox_transaction_id: String(t.id),
          tipo,
          valor,
          status: mapStatus(t),
          data_vencimento: parseDate(t.date_due ?? t.due_date ?? t.dueDate),
          data_pagamento: parseDate(t.date_payment ?? t.payment_date ?? t.paid_at ?? t.paymentDate),
          competencia: parseCompetencia(
            t.competence ?? t.competencia ?? t.accrualDate ?? t.referenceMonth ?? t.reference_month,
          ),
          descricao: t.description ?? null,
          categoria,
          cliente_nome: cliente ? String(cliente).trim() || null : null,
          cliente_advbox_id: t.customers_id ?? t.customer?.id ?? null,
          advbox_cost_center_id: t.cost_centers_id ?? t.cost_center?.id ?? null,
          advbox_category_id: t.categories_id ?? t.categories_revenue ?? t.categories_expense ?? t.category?.id ?? null,
          origem: "advbox",
          pendente_sync_advbox: false,
        };
      });

      const { error } = await service
        .from("fin_lancamentos")
        .upsert(rows, { onConflict: "advbox_transaction_id" });
      if (error) throw new Error(`upsert: ${error.message}`);

      for (const r of rows) {
        if (existingSet.has(r.advbox_transaction_id!)) updated++;
        else inserted++;
      }

      // RODADA 16: NÃO quebra em página parcial — só em vazia (cap silencioso ADVBox)
      offset += limit;
    }

    console.log(`[transactions] FIM: ${pagesFetched} páginas, ${totalFetched} items, ${inserted} novos, ${updated} atualizados`);
    return json({ ok: true, synced_at: now, pages: pagesFetched, fetched: totalFetched, inserted, updated });

  } catch (e: any) {
    console.error("[advbox-sync-transactions] fatal", e);
    return json({ error: e?.message || String(e) }, 500);
  }
});
