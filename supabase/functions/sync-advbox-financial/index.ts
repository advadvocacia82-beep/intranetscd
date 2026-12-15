import { autorizarSyncAdvbox } from "../_shared/advbox-auth.ts";
import { createClient, SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const ADVBOX_API_BASE = "https://app.advbox.com.br/api/v1";
const MAX_EXECUTION_TIME = 50_000;
const PAGE_SIZE = 200; // RODADA 16: cap silencioso ADVBox — forçado a 200
const SYNC_STALE_TIMEOUT_MS = 1000 * 60 * 3;

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

interface AdvboxTransaction {
  id?: number | string;
  name?: string;
  description?: string;
  identification?: string;
  amount?: number;
  date_due?: string;
  date_payment?: string;
  status?: string;
  paid?: boolean;
  category?: string;
  categories_id?: number | string;
  cost_center?: string;
  cost_centers_id?: number | string;
  customers_id?: number | string;
  type?: string;
  entry_type?: string;
  lawsuit_id?: number;
  bank_account?: string;
  bank_account_id?: number | string;
  bank_id?: number | string;
  account_id?: number | string;
  debit_bank?: { id?: number | string; name?: string } | string;
  credit_bank?: { id?: number | string; name?: string } | string;
}

async function resolveCostCenterId(
  supabase: SupabaseClient,
  costCenterName: string | null | undefined,
): Promise<string | null> {
  const trimmed = (costCenterName ?? "").trim();
  if (!trimmed) return null;
  const { data } = await supabase
    .from("centros_custo")
    .select("id")
    .ilike("nome", trimmed)
    .maybeSingle();
  if (data?.id) return data.id;
  const { data: created } = await supabase
    .from("centros_custo")
    .insert({ nome: trimmed, ativo: true } as any)
    .select("id")
    .maybeSingle();
  return created?.id ?? null;
}

function getValidTransactionId(tx: AdvboxTransaction): string | null {
  if (typeof tx.id === "number" && tx.id > 0) return String(tx.id);
  if (typeof tx.id === "string" && tx.id.trim() !== "" && tx.id !== "0") return tx.id;
  const identification = tx.identification || tx.name || "unknown";
  const dateDue = tx.date_due || "nodate";
  const amount = tx.amount !== undefined ? String(tx.amount) : "0";
  const category = tx.category || "nocategory";
  const description = (tx.description || "").substring(0, 50).trim() || "nodesc";
  const lawsuitId = tx.lawsuit_id ? String(tx.lawsuit_id) : "";
  const compositeKey = `${identification}|${dateDue}|${amount}|${category}|${description}|${lawsuitId}`;
  let hash = 0;
  for (let i = 0; i < compositeKey.length; i++) {
    hash = ((hash << 5) - hash) + compositeKey.charCodeAt(i);
    hash = hash & hash;
  }
  return `adv_${Math.abs(hash).toString(36)}_${identification.replace(/[^a-zA-Z0-9]/g, "").substring(0, 10)}`;
}

type ExclusaoAdvbox = { external_id: string; valor: number | null; data_referencia: string | null };

async function carregarExclusoesAdvbox(supabase: any) {
  const ids = new Set<string>();
  const sinteticas: ExclusaoAdvbox[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase
      .from("fin_sync_exclusions")
      .select("external_id, valor, data_referencia")
      .eq("source", "advbox")
      .order("external_id")
      .range(from, from + 999);
    if (error) { console.error("[exclusoes] falha ao carregar:", error.message); break; }
    for (const e of data ?? []) {
      ids.add(String(e.external_id));
      if (String(e.external_id).startsWith("adv_")) sinteticas.push(e as ExclusaoAdvbox);
    }
    if (!data || data.length < 1000) break;
  }
  return { ids, sinteticas };
}

/**
 * Transação sem ID próprio no ADVBox recebe um ID calculado (adv_<hash>_<nome>), que muda se a
 * descrição/categoria for editada lá. Para a exclusão continuar valendo, comparamos também
 * nome + valor + data com as exclusões já registradas desse tipo.
 */
function estaExcluidaNaIntranet(
  exclusoes: { ids: Set<string>; sinteticas: ExclusaoAdvbox[] },
  advId: string,
  tx: AdvboxTransaction,
): boolean {
  if (exclusoes.ids.has(advId)) return true;
  if (!advId.startsWith("adv_") || exclusoes.sinteticas.length === 0) return false;
  const sufixo = advId.slice(advId.lastIndexOf("_") + 1);
  if (!sufixo) return false;
  const valor = Math.abs(Number(tx.amount ?? 0));
  const datas = [tx.date_due, tx.date_payment].map((d) => String(d || "").split("T")[0]).filter(Boolean);
  return exclusoes.sinteticas.some((e) =>
    String(e.external_id).slice(String(e.external_id).lastIndexOf("_") + 1) === sufixo
    && e.valor != null && Math.abs(Math.abs(Number(e.valor)) - valor) < 0.005
    && !!e.data_referencia && datas.includes(String(e.data_referencia).slice(0, 10)));
}

function isInternalTransfer(categoryName: string): boolean {
  const c = (categoryName || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const patterns = [
    "transferencia entre contas",
    "transferencia interna",
    "movimentacao interna",
    "aplicacoes financeiras",
    "aplicacao financeira",
    "resgate aplicacao",
  ];
  return patterns.some((p) => c.includes(p));
}

function determineTransactionType(categoryName: string, fallbackEntryType?: string): "receita" | "despesa" {
  // FONTE DE VERDADE: entry_type do ADVBox (income/expense).
  // Só cai no fallback por categoria quando a API não devolveu entry_type.
  const et = (fallbackEntryType || "").toLowerCase().trim();
  if (et === "income" || et === "receita" || et === "credit" || et === "in") return "receita";
  if (et === "expense" || et === "despesa" || et === "debit" || et === "out") return "despesa";

  const c = (categoryName || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const revenue = [
    "honorarios iniciais", "honorarios finais", "honorarios de sucumbencia", "honorarios sucumbencia",
    "honorarios consultorias", "honorarios extrajudiciais", "honorarios mensais", "honorarios de parceiros",
    "honorarios / indicacao", "honorarios de clientes", "honorarios de exito", "honorarios exito", "honorario",
    "receita operacional bruta", "receita operacional", "receita",
    "reembolso de custo por clientes", "reembolso de custos por clientes", "reembolso cliente",
    "reembolso de custos", "alvaras",
  ];
  const expense = [
    "gastos com clientes", "gastos com o escritorio", "gastos com escritorio", "gastos escritorio", "gastos",
    "custas processuais", "custas judiciais", "guia de custas pagas", "guia de custas", "custas",
    "taxas processuais", "taxas judiciais", "taxas bancarias", "taxas",
    "repasses a terceiros", "repasses",
    "salarios", "salario", "ferias", "fgts", "inss", "vale alimentacao", "vale transporte", "vale refeicao",
    "13o salario", "distribuicao de lucros", "distribuicao do lucro", "distribuicao",
    "aluguel", "condominio", "energia eletrica", "contador", "anuidade oab", "marketing",
    "anuncios", "propaganda", "simples nacional", "tributos", "impostos", "iptu", "hotel",
    "materiais", "confraternizacoes", "informatica",
    "investimentos", "despesas operacionais", "despesas financeiras", "despesas tributarias",
    "despesas bancarias", "despesas", "pagamentos", "adiantamentos",
  ];
  for (const p of revenue) if (c.includes(p)) return "receita";
  for (const p of expense) if (c.includes(p)) return "despesa";
  return "despesa";
}

function extractBankInfo(tx: AdvboxTransaction): { bankId: number | null; bankName: string | null } {
  let bankId: number | null = null;
  let bankName: string | null = null;
  for (const c of [tx.bank_account_id, tx.bank_id, tx.account_id]) {
    if (c !== undefined && c !== null && c !== "") {
      const n = Number(c);
      if (Number.isFinite(n) && n > 0) { bankId = n; break; }
    }
  }
  if (typeof tx.debit_bank === "object" && tx.debit_bank) {
    if (!bankId && tx.debit_bank.id) {
      const n = Number(tx.debit_bank.id);
      if (Number.isFinite(n) && n > 0) bankId = n;
    }
    if (tx.debit_bank.name) bankName = tx.debit_bank.name;
  } else if (typeof tx.debit_bank === "string") bankName = tx.debit_bank;
  if (!bankName && typeof tx.credit_bank === "object" && tx.credit_bank?.name) bankName = tx.credit_bank.name;
  if (!bankName && tx.bank_account) bankName = tx.bank_account;
  return { bankId, bankName };
}

function normText(value: unknown): string {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function descSemParcela(value: unknown): string {
  return normText(value)
    .replace(/^parcela\s*\d{1,2}\s*de\s*\d{1,2}\.?\s*/, "")
    .replace(/^\d{1,2}\s*\/\s*\d{1,2}\.?\s*/, "")
    .trim();
}

function parcelaTotal(value: unknown): number | null {
  const text = normText(value);
  const explicit = text.match(/^parcela\s*\d{1,2}\s*de\s*(\d{1,2})/);
  const slash = text.match(/^\d{1,2}\s*\/\s*(\d{1,2})/);
  const total = Number(explicit?.[1] ?? slash?.[1] ?? 0);
  return Number.isFinite(total) && total > 1 ? total : null;
}

function descEquivalente(parent: unknown, parcela: unknown): boolean {
  const p = normText(parent);
  const d = descSemParcela(parcela);
  if (!p || !d) return false;
  return p === d || p.includes(d) || d.includes(p);
}

function valoresEquivalentes(a: number, b: number): boolean {
  return Math.abs(a - b) <= Math.max(0.05, Math.abs(b) * 0.002);
}

async function findAsaasMirror(
  supabase: SupabaseClient,
  clienteNome: string | null,
  dueDate: string | null,
  amount: number,
  description: string | null | undefined,
) {
  if (!clienteNome || !dueDate || !amount) return null;
  const { data } = await supabase
    .from("fin_lancamentos")
    .select("id, cliente_nome, valor, descricao, asaas_charge_id")
    .eq("tipo", "receita")
    .eq("data_vencimento", dueDate)
    .not("asaas_charge_id", "is", null)
    .gte("valor", amount - Math.max(0.05, amount * 0.002))
    .lte("valor", amount + Math.max(0.05, amount * 0.002))
    .limit(20);

  return (data ?? []).find((row: any) =>
    normText(row.cliente_nome) === normText(clienteNome)
    && valoresEquivalentes(Number(row.valor), amount)
    && (descSemParcela(row.descricao) === descSemParcela(description) || descEquivalente(description, row.descricao)),
  ) ?? null;
}

async function hasInstallmentMirror(
  supabase: SupabaseClient,
  clienteNome: string | null,
  dueDate: string | null,
  amount: number,
  description: string | null | undefined,
) {
  if (!clienteNome || !dueDate || !amount || parcelaTotal(description)) return null;
  const { data } = await supabase
    .from("fin_lancamentos")
    .select("id, cliente_nome, valor, descricao, data_vencimento, asaas_charge_id")
    .eq("tipo", "receita")
    .gte("data_vencimento", dueDate)
    .limit(500);

  return (data ?? []).find((row: any) => {
    const total = parcelaTotal(row.descricao);
    return total
      && normText(row.cliente_nome) === normText(clienteNome)
      && descEquivalente(description, row.descricao)
      && valoresEquivalentes(Number(row.valor) * total, amount);
  }) ?? null;
}

async function resolveContaId(
  supabase: SupabaseClient,
  bankId: number | null,
  bankName: string | null,
): Promise<string | null> {
  if (bankId) {
    const { data } = await supabase.from("fin_contas").select("id").eq("advbox_account_id", bankId).maybeSingle();
    if (data?.id) return data.id;
  }
  if (bankName?.trim()) {
    const { data: norm } = await supabase.rpc("fin_normalize_bank_name", { p_name: bankName });
    const normalized = norm as string | null;
    if (normalized) {
      const { data: contas } = await supabase.from("fin_contas").select("id, nome, advbox_account_id");
      for (const c of contas || []) {
        const { data: cn } = await supabase.rpc("fin_normalize_bank_name", { p_name: c.nome });
        if (cn === normalized) {
          if (bankId && c.advbox_account_id == null) {
            await supabase.from("fin_contas").update({ advbox_account_id: bankId }).eq("id", c.id);
          }
          return c.id;
        }
      }
      // auto-create conta + mapping stub
      const { data: created } = await supabase
        .from("fin_contas")
        .insert({ nome: bankName, advbox_account_id: bankId })
        .select("id")
        .single();
      // garante linha de mapeamento p/ admin preencher ADVBox ID
      await supabase.from("advbox_bank_accounts_map")
        .upsert({ nome: bankName }, { onConflict: "nome" })
        .select()
        .maybeSingle();
      if (created?.id) return created.id;
    }
  }
  // Fallback: conta padrão
  const { data: def } = await supabase
    .from("fin_contas").select("id").eq("is_default", true).maybeSingle();
  return def?.id ?? null;
}

async function fetchBatch(token: string, startDate: string, endDate: string, offset: number) {
  const url = `${ADVBOX_API_BASE}/transactions?limit=${PAGE_SIZE}&offset=${offset}&date_due_start=${startDate}&date_due_end=${endDate}`;
  console.log(`[ADVBox] GET offset=${offset} window=${startDate}..${endDate}`);
  const res = await fetch(url, { headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" } });
  if (!res.ok) {
    if (res.status === 429) { await sleep(5000); return fetchBatch(token, startDate, endDate, offset); }
    throw new Error(`ADVBox API ${res.status}: ${await res.text().catch(() => "")}`);
  }
  const data = await res.json();
  const items: AdvboxTransaction[] = data.data || data.items || data.results || data || [];
  const safeItems = Array.isArray(items) ? items : [];
  const metaTotal = Number(data?.total ?? data?.pagination?.total ?? data?.meta?.total ?? 0);
  const metaLimit = Number(data?.limit ?? data?.pagination?.limit ?? data?.meta?.limit ?? PAGE_SIZE);
  const metaOffset = Number(data?.offset ?? data?.pagination?.offset ?? data?.meta?.offset ?? offset);
  const nextOffset = Number.isFinite(metaOffset) ? metaOffset + safeItems.length : offset + safeItems.length;
  const hasMoreByMeta = metaTotal > 0 ? nextOffset < metaTotal : false;
  const hasMoreByNext = Boolean(data?.next || data?.pagination?.next || data?.meta?.next);
  const hasMore = safeItems.length > 0 && (hasMoreByMeta || hasMoreByNext || safeItems.length >= Math.max(1, metaLimit));
  console.log(`[ADVBox] received=${safeItems.length} (offset=${offset}) total=${metaTotal || "unknown"} nextOffset=${nextOffset} hasMore=${hasMore}`);
  return { items: safeItems, hasMore, nextOffset };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  // Grava em fin_lancamentos: só agendamento/chamada interna ou quem opera o Financeiro.
  const negado = await autorizarSyncAdvbox(req, { financeiro: true });
  if (negado) return negado;

  const startTime = Date.now();
  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  try {
    const advboxToken = Deno.env.get("ADVBOX_API_TOKEN");
    if (!advboxToken) throw new Error("ADVBOX_API_TOKEN não configurado");

    const body = await req.json().catch(() => ({} as any));
    const months = Number(body.months) || 12;
    const futureMonths = Number(body.future_months ?? 24);
    const forceRestart = body.force_restart === true;
    // O agendamento manda {"scheduled": true}; antes só "cron: true" continuava a janela.
    const cron = body.cron === true || body.scheduled === true;
    const cadeia = Number(body.cadeia) || 0;
    const allowResume = body.allow_resume === true;

    // Period — include past AND future to capture pending bills (boletos, salários, diárias agendadas).
    const endDate = new Date();
    endDate.setMonth(endDate.getMonth() + futureMonths);
    const startDate = new Date();
    startDate.setMonth(startDate.getMonth() - months);
    const startStr = startDate.toISOString().split("T")[0];
    const endStr = endDate.toISOString().split("T")[0];
    console.log(`[ADVBox] Sync window: ${startStr} → ${endStr} (months=${months}, future_months=${futureMonths})`);

    // Fetch or create status row (single row pattern: most recent)
    let { data: status } = await supabase
      .from("advbox_sync_status")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    const statusLastRunAt = status?.last_run_at ? new Date(status.last_run_at).getTime() : 0;
    const isStaleRunning = status?.status === "running" && (!statusLastRunAt || (Date.now() - statusLastRunAt) > SYNC_STALE_TIMEOUT_MS);

    if (!status || forceRestart || status.status === "completed" || status.status === "error" || isStaleRunning || status.start_date !== startStr || status.end_date !== endStr) {
      const { data: newStatus } = await supabase
        .from("advbox_sync_status")
        .insert({
          status: "running",
          last_offset: 0,
          months,
          start_date: startStr,
          end_date: endStr,
          last_run_at: new Date().toISOString(),
          total_processed: 0, total_created: 0, total_updated: 0, total_skipped: 0,
          error_message: null, completed_at: null,
        })
        .select()
        .single();
      status = newStatus!;
    } else if (status.status === "running" && !allowResume) {
      return new Response(JSON.stringify({
        success: true,
        status: "running",
        hasMore: true,
        lastOffset: status.last_offset || 0,
        totals: {
          processed: status.total_processed || 0,
          created: status.total_created || 0,
          updated: status.total_updated || 0,
          skipped: status.total_skipped || 0,
        },
        period: { start: startStr, end: endStr, months },
      }), { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    } else {
      await supabase.from("advbox_sync_status").update({ status: "running", last_run_at: new Date().toISOString() }).eq("id", status.id);
    }

    // Exclusões feitas na intranet: transação excluída nunca é regravada, mesmo que continue no ADVBox.
    const exclusoesAdvbox = await carregarExclusoesAdvbox(supabase);

    let offset = status.last_offset || 0;
    let created = status.total_created || 0;
    let updated = status.total_updated || 0;
    let skipped = status.total_skipped || 0;
    let processed = status.total_processed || 0;
    let hasMore = true;

    while (hasMore && Date.now() - startTime < MAX_EXECUTION_TIME) {
      const { items, hasMore: more, nextOffset } = await fetchBatch(advboxToken, startStr, endStr, offset);
      hasMore = more;
      if (items.length === 0) break;

      for (const tx of items) {
        const advId = getValidTransactionId(tx);
        if (!advId) { skipped++; continue; }

        if (estaExcluidaNaIntranet(exclusoesAdvbox, advId, tx)) { skipped++; processed++; continue; }

        if (isInternalTransfer(tx.category || "")) {
          await supabase.from("advbox_financial_sync").upsert({
            advbox_transaction_id: advId,
            advbox_data: { ...tx, _ignored: true, _reason: "transferencia_interna" },
            lancamento_id: null,
            last_updated: new Date().toISOString(),
          }, { onConflict: "advbox_transaction_id" });
          skipped++;
          continue;
        }

        const advStatus = String(tx.status || "").toLowerCase();
        const isPaid = !!(tx.date_payment && tx.date_payment.trim() !== "")
          || tx.paid === true || advStatus === "paid" || advStatus === "pago";
        const newStatus = isPaid ? "pago" : "pendente";
        const newPaymentDate = tx.date_payment?.split("T")[0] || null;
        const newDueDate = tx.date_due?.split("T")[0] || null;
        const newAmount = Math.abs(Number(tx.amount) || 0);
        const tipo = determineTransactionType(tx.category || "", tx.entry_type || tx.type);
        const { bankId, bankName } = extractBankInfo(tx);
        const contaId = await resolveContaId(supabase, bankId, bankName);
        const centroCustoId = await resolveCostCenterId(supabase, tx.cost_center);
        const advCategoryId = tx.categories_id ? Number(tx.categories_id) : null;
        const advCostCenterId = tx.cost_centers_id ? Number(tx.cost_centers_id) : null;
        const advCustomerId = tx.customers_id ? Number(tx.customers_id) : null;

        // === RESOLUCAO DE CLIENTE (3 niveis): id direto -> CPF/CNPJ -> nome ===
        let clienteAdvId: number | null = null;
        let clienteNome: string | null = (tx.name || tx.identification || "").toString().trim() || null;
        if (advCustomerId) {
          const { data: c1 } = await supabase
            .from("advbox_clients").select("advbox_id, name")
            .eq("advbox_id", advCustomerId).maybeSingle();
          if (c1?.advbox_id) { clienteAdvId = c1.advbox_id as number; clienteNome = c1.name || clienteNome; }
        }
        if (!clienteAdvId) {
          const rawDoc = `${tx.identification ?? ""} ${tx.description ?? ""}`;
          const onlyDigits = rawDoc.replace(/\D+/g, "");
          if (onlyDigits.length >= 11) {
            const { data: cands } = await supabase
              .from("advbox_clients").select("advbox_id, name, document").limit(2000);
            for (const c of cands || []) {
              const d = (c.document || "").replace(/\D+/g, "");
              if (d.length >= 11 && onlyDigits.includes(d)) {
                clienteAdvId = c.advbox_id as number;
                clienteNome = c.name || clienteNome;
                break;
              }
            }
          }
        }
        if (!clienteAdvId && clienteNome && clienteNome.length >= 6) {
          const { data: c3 } = await supabase
            .from("advbox_clients").select("advbox_id, name")
            .ilike("name", clienteNome).maybeSingle();
          if (c3?.advbox_id) { clienteAdvId = c3.advbox_id as number; clienteNome = c3.name || clienteNome; }
        }

        const asaasMirror = normText(bankName).includes("asaas")
          ? await findAsaasMirror(supabase, clienteNome, newDueDate, newAmount, tx.description)
          : null;
        if (asaasMirror) {
          skipped++;
          await supabase.from("advbox_financial_sync").upsert({
            advbox_transaction_id: advId,
            advbox_data: { ...tx, _ignored: true, _reason: "asaas_mirror_same_receivable" },
            lancamento_id: asaasMirror.id,
            last_updated: new Date().toISOString(),
          }, { onConflict: "advbox_transaction_id" });
          processed++;
          continue;
        }

        const installmentMirror = await hasInstallmentMirror(supabase, clienteNome, newDueDate, newAmount, tx.description);
        if (installmentMirror) {
          skipped++;
          await supabase.from("advbox_financial_sync").upsert({
            advbox_transaction_id: advId,
            advbox_data: { ...tx, _ignored: true, _reason: "parent_total_mirrors_installments" },
            lancamento_id: installmentMirror.id,
            last_updated: new Date().toISOString(),
          }, { onConflict: "advbox_transaction_id" });
          processed++;
          continue;
        }

        // 1) tenta achar pelo advbox_transaction_id
        let { data: existing } = await supabase
          .from("fin_lancamentos")
          .select("id, status, data_pagamento, valor, pendente_sync_advbox, cliente_nome, cliente_advbox_id, conta_origem_id, centro_custo_id, origem")
          .eq("advbox_transaction_id", advId)
          .maybeSingle();

        // 2) fallback: registro já vinculado em advbox_financial_sync (caso o push tenha gravado o link)
        if (!existing) {
          const { data: link } = await supabase
            .from("advbox_financial_sync")
            .select("lancamento_id")
            .eq("advbox_transaction_id", advId)
            .maybeSingle();
          if (link?.lancamento_id) {
            const { data: linked } = await supabase
              .from("fin_lancamentos")
              .select("id, status, data_pagamento, valor, pendente_sync_advbox, cliente_nome, cliente_advbox_id, conta_origem_id, centro_custo_id, origem")
              .eq("id", link.lancamento_id)
              .maybeSingle();
            if (linked) {
              existing = linked;
              await supabase.from("fin_lancamentos")
                .update({ advbox_transaction_id: advId })
                .eq("id", linked.id);
            }
          }
        }

        // Edição local ainda não enviada ao ADVBox: a intranet é quem manda até o envio — não reverte.
        if (existing && (existing as any).pendente_sync_advbox) {
          skipped++;
          processed++;
          continue;
        }

        // Detecta no-op cedo para preservar o contador skipped++ idêntico ao comportamento anterior
        if (existing) {
          const needsUpdate = existing.status !== newStatus
            || existing.data_pagamento !== newPaymentDate
            || Number(existing.valor) !== newAmount;
          if (!needsUpdate) {
            skipped++;
            await supabase.from("advbox_financial_sync").upsert({
              advbox_transaction_id: advId,
              advbox_data: tx,
              lancamento_id: existing.id,
              last_updated: new Date().toISOString(),
            }, { onConflict: "advbox_transaction_id" });
            processed++;
            continue;
          }
        }

        // UPSERT real por advbox_transaction_id (idempotente em concorrência)
        const payload: Record<string, any> = {
          tipo,
          valor: newAmount,
          data_vencimento: newDueDate,
          data_pagamento: newPaymentDate,
          status: newStatus,
          categoria: tx.category || null,
          // Vínculos locais já preenchidos nunca são trocados por vazio quando a busca do ADVBox falha.
          cliente_nome: clienteNome || (existing as any)?.cliente_nome || null,
          cliente_advbox_id: clienteAdvId ?? (existing as any)?.cliente_advbox_id ?? null,
          processo_id: tx.lawsuit_id ? String(tx.lawsuit_id) : null,
          conta_origem_id: contaId ?? (existing as any)?.conta_origem_id ?? null,
          centro_custo_id: centroCustoId ?? (existing as any)?.centro_custo_id ?? null,
          advbox_transaction_id: advId,
          advbox_category_id: advCategoryId,
          advbox_cost_center_id: advCostCenterId,
          advbox_customer_id: advCustomerId,
          descricao: tx.description || null,
          // Lançamento que nasceu na intranet/Asaas continua com a origem dele (só os novos são "advbox").
          origem: (existing as any)?.origem || "advbox",
          updated_at: new Date().toISOString(),
        };
        const { data: ups, error: upsErr } = await supabase
          .from("fin_lancamentos")
          .upsert(payload, { onConflict: "advbox_transaction_id", ignoreDuplicates: false })
          .select("id, created_at, updated_at")
          .single();

        if (upsErr) {
          console.error(`Upsert error ${advId}:`, upsErr.message);
          skipped++;
        } else if (ups) {
          // INSERT novo: created_at ~= updated_at (mesma transação). UPDATE: já existia.
          const wasInsert = !existing;
          if (wasInsert) created++; else updated++;
          await supabase.from("advbox_financial_sync").upsert({
            advbox_transaction_id: advId,
            advbox_data: tx,
            lancamento_id: ups.id,
            last_updated: new Date().toISOString(),
          }, { onConflict: "advbox_transaction_id" });
        }
        processed++;
      }

      offset = nextOffset;

      await supabase.from("advbox_sync_status").update({
        last_offset: offset,
        total_processed: processed,
        total_created: created,
        total_updated: updated,
        total_skipped: skipped,
        last_run_at: new Date().toISOString(),
      }).eq("id", status.id);
    }

    // Pausado com trabalho por fazer = "idle" com last_offset > 0: a próxima chamada CONTINUA de onde parou.
    // (Antes ficava "running", virava "travado" depois de 3 min e a próxima recomeçava do zero.)
    const finalStatus = hasMore ? "idle" : "completed";
    await supabase.from("advbox_sync_status").update({
      status: finalStatus,
      completed_at: hasMore ? null : new Date().toISOString(),
    }).eq("id", status.id);

    // Continua sozinha até terminar a janela (agendamento ou botão), com limite de segurança.
    if (hasMore && cadeia < 60) {
      const proxima = fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/sync-advbox-financial`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}`,
          "x-service-role-key": Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
        },
        body: JSON.stringify({ months, future_months: futureMonths, cron: true, allow_resume: true, cadeia: cadeia + 1 }),
      }).catch(() => {});
      // deno-lint-ignore no-explicit-any
      const rt = (globalThis as any).EdgeRuntime;
      if (rt?.waitUntil) rt.waitUntil(proxima);
    }

    return new Response(JSON.stringify({
      success: true,
      status: finalStatus,
      hasMore,
      lastOffset: offset,
      totals: { processed, created, updated, skipped },
      period: { start: startStr, end: endStr, months },
    }), { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch (error: any) {
    console.error("sync-advbox-financial error:", error);
    await supabase
      .from("advbox_sync_status")
      .update({ status: "error", error_message: error.message })
      .eq("status", "running");
    return new Response(JSON.stringify({ success: false, error: error.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
