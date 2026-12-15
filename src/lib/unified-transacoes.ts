/**
 * Camada compartilhada de dados de Transações Financeiras.
 * Fonte única usada por:
 *  - Financeiro → Transações (TransacoesPage)
 *  - Financeiro → Painel (Financeiro.tsx)
 *
 * Regras de status, dedupe, categorização e agrupamento por período
 * ficam AQUI para garantir paridade absoluta entre os módulos.
 */
import { parseISO, startOfDay } from "date-fns";
import { resolveCustomerName } from "@/lib/customer-name";
import { isRepasseDespesa, isRepasseReceita } from "@/lib/faturamentoPeriodos";
import { hojeFortaleza, totalInadimplencia } from "@/lib/inadimplencia";

export type Status = "recebido" | "pago" | "pendente" | "atrasado" | "cancelado";
export type Tipo = "receita" | "despesa";

export interface UnifiedTx {
  id: string;
  source: "internal" | "asaas";
  tipo: Tipo;
  descricao: string;
  cliente_nome: string;
  categoria: string;
  valor: number;
  status: Status;
  data_vencimento: string | null;
  data_pagamento: string | null;
  data_lancamento: string | null;
  competencia: string | null;
  asaas_charge_id: string | null;
  invoice_url: string | null;
  bank_slip_url: string | null;
  customer_email: string | null;
  raw: any;
}

// ------- Helpers puros -------
export function extractParcela(desc?: string | null): { label: string | null; rest: string } {
  const s = String(desc || "").trim();
  if (!s) return { label: null, rest: "" };
  let m = s.match(/parcela\s*(\d+)\s*(?:de|\/)\s*(\d+)/i);
  if (!m) m = s.match(/(?:^|\s)(\d{1,3})\s*\/\s*(\d{1,3})(?=\s|\.|$)/);
  if (!m) return { label: null, rest: s };
  const label = `Parcela ${m[1]} de ${m[2]}`;
  const rest = s.replace(m[0], "").replace(/^[\s\-—.·:]+/, "").trim();
  return { label, rest };
}

export function mapAsaasStatus(s: string, dueDate: string | null): Status {
  const hoje = hojeFortaleza();
  const venceuAntesDeHoje = !!dueDate && String(dueDate).slice(0, 10) < hoje;
  switch (s) {
    case "RECEIVED":
    case "RECEIVED_IN_CASH":
    case "CONFIRMED":
    case "DUNNING_RECEIVED": // recebida após negativação: está paga
      return "recebido";
    case "OVERDUE":
      return "atrasado";
    case "REFUNDED":
    case "REFUND_REQUESTED":
    case "REFUND_IN_PROGRESS":
    case "CANCELED":
    case "CANCELLED":
    case "DELETED": // cobrança excluída no Asaas
    case "REPROVED": // reprovada na análise de risco
    case "CHARGEBACK":
    case "CHARGEBACK_REQUESTED":
    case "CHARGEBACK_DISPUTE":
    case "AWAITING_CHARGEBACK_REVERSAL":
      return "cancelado";
    case "DUNNING_REQUESTED": // negativação solicitada: a dívida continua em aberto
      return venceuAntesDeHoje ? "atrasado" : "pendente";
    case "PENDING":
    default:
      return venceuAntesDeHoje ? "atrasado" : "pendente";
  }
}

const PAID_ALIASES = new Set([
  "pago", "paga", "quitado", "quitada", "concluido", "concluida",
  "liquidado", "liquidada", "recebido", "recebida",
]);
const CANCELLED_ALIASES = new Set([
  "cancelado", "cancelada", "estornado", "estornada", "refunded", "excluido", "excluida",
]);
export function normalizeStatus(tipo: Tipo, statusRaw: any): Status {
  const s = String(statusRaw || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[.\s]+$/, "")
    .trim();
  if (PAID_ALIASES.has(s)) return tipo === "receita" ? "recebido" : "pago";
  if (CANCELLED_ALIASES.has(s)) return "cancelado";
  if (s === "atrasado" || s === "vencido" || s === "overdue") return "atrasado";
  if (s === "recebido") return "recebido";
  if (s === "pago") return "pago";
  return "pendente";
}

export function calcCompetencia(
  status: Status,
  dp: string | null,
  dv: string | null,
  dl: string | null,
): string | null {
  if (status === "recebido" || status === "pago") return dp || dv || dl;
  if (status === "pendente" || status === "atrasado" || status === "cancelado")
    return dv || dl || dp;
  return dl || dv || dp;
}

export function inferCategoria(raw: any): string {
  const tipoRaw = (raw?.tipo || "").toString().toLowerCase();
  const isDespesa =
    tipoRaw === "despesa" || tipoRaw === "saida" || tipoRaw === "saída" ||
    tipoRaw === "expense" || tipoRaw === "debit";
  const c = (raw?.categoria || raw?.subtipo || raw?.subtipo_receita || raw?.subtipo_despesa || "")
    .toString().toLowerCase().trim();
  if (isDespesa) {
    if (c.includes("salario") || c.includes("salário")) return "Salários";
    if (c.includes("imposto")) return "Impostos";
    if (c.includes("internet")) return "Internet";
    if (c.includes("combust")) return "Combustível";
    if (c.includes("material")) return "Material de Escritório";
    return raw?.categoria || "Outros";
  }
  if (c.includes("rpv")) return "RPV";
  if (c.includes("precat")) return "Precatório";
  if (c.includes("honor") || c.includes("sucumb") || c.includes("acordo") ||
      c.includes("mensalidade") || c.includes("entrada")) return "Honorários";
  if (c.includes("salario") || c.includes("salário")) return "Salários";
  if (c.includes("imposto")) return "Impostos";
  if (!c && raw?.asaas_charge_id) return "Honorários";
  return raw?.categoria || "Outros";
}

// ------- Builder -------
export interface BuildInput {
  internals: any[];
  asaas: any[];
  asaasMap: Map<string, string>;
  asaasChargeMap?: Map<string, string>;
  advboxMap: Map<number, string>;
}

export function buildUnifiedTransacoes({ internals, asaas, asaasMap, asaasChargeMap, advboxMap }: BuildInput): UnifiedTx[] {
  const linked = new Set(internals.map((i: any) => i.asaas_charge_id).filter(Boolean));
  // Cobranças SUBSTITUÍDAS por outra (duplicadas): a original não é dívida nem receita.
  const substituidas = new Set<string>(
    (asaas as any[]).filter((c: any) => c.replaced_by_charge_id && c.asaas_id).map((c: any) => String(c.asaas_id)),
  );

  const asaasById = new Map<string, any>();
  for (const c of asaas as any[]) if (c.asaas_id) asaasById.set(String(c.asaas_id), c);

  const asaasPayDateById = new Map<string, string>();
  const asaasLinksById = new Map<string, { invoice_url: string | null; bank_slip_url: string | null; email: string | null }>();
  for (const c of asaas as any[]) {
    const rp = c.raw_payload || {};
    const pd = c.payment_date || c.client_payment_date || rp.paymentDate || rp.confirmedDate;
    if (c.asaas_id && pd) asaasPayDateById.set(String(c.asaas_id), String(pd).slice(0, 10));
    if (c.asaas_id) {
      asaasLinksById.set(String(c.asaas_id), {
        invoice_url: c.invoice_url ?? rp.invoiceUrl ?? null,
        bank_slip_url: c.bank_slip_url ?? rp.bankSlipUrl ?? null,
        email: c.customer_email ?? rp.customerEmail ?? null,
      });
    }
  }

  const fromInternal: UnifiedTx[] = internals.map((l: any) => {
    const tipo = (l.tipo as Tipo) || "receita";
    // Lançamento ligado a uma cobrança do Asaas: o ASAAS é a fonte da verdade de status, valor,
    // vencimento e pagamento. O lançamento espelho pode estar defasado (recebido/cancelado/outro valor
    // ou vencimento) e fazia a cobrança aberta SUMIR do Pendente e da Inadimplência.
    const charge = tipo === "receita" && l.asaas_charge_id ? asaasById.get(String(l.asaas_charge_id)) : null;
    let status = normalizeStatus(tipo, l.status ?? "pendente");
    let data_vencimento = l.data_vencimento ?? null;
    let valorLinha = Number(l.valor || 0);
    let data_pagamento =
      (l.data_pagamento ?? null) ||
      (l.asaas_charge_id ? asaasPayDateById.get(String(l.asaas_charge_id)) ?? null : null);
    if (charge) {
      const stCharge = String(charge.status ?? "PENDING").toUpperCase();
      const sAsaas = mapAsaasStatus(stCharge, charge.due_date ?? null);
      const localPago = (status === "recebido" || status === "pago") && !!l.data_pagamento && String(l.data_pagamento).slice(0, 10) <= hojeFortaleza(); // baixa com data futura não vale
      const estornada = stCharge.startsWith("REFUND") || stCharge.startsWith("CHARGEBACK") || stCharge === "AWAITING_CHARGEBACK_REVERSAL";
      if (sAsaas === "recebido") {
        status = sAsaas;
        data_vencimento = charge.due_date ?? data_vencimento;
        // valor negociado/baixado no lançamento prevalece quando ambos estão pagos
        valorLinha = localPago && Number(l.valor) > 0 ? Number(l.valor) : Number(charge.value ?? valorLinha);
        data_pagamento = charge.payment_date || charge.client_payment_date || data_pagamento || null;
      } else if (localPago && !estornada) {
        // Baixa manual (Pix em outra conta etc.): o Asaas ainda mostra aberto/cancelado, mas o dinheiro entrou.
        status = tipo === "receita" ? "recebido" : "pago";
      } else {
        status = sAsaas;
        data_vencimento = charge.due_date ?? data_vencimento;
        valorLinha = Number(charge.value ?? valorLinha);
        data_pagamento = null;
      }
    } else if (data_pagamento && status !== "cancelado") {
      status = tipo === "receita" ? "recebido" : "pago";
    }
    if (
      tipo === "receita" && l.asaas_charge_id && substituidas.has(String(l.asaas_charge_id)) &&
      status !== "recebido" && status !== "pago"
    ) {
      status = "cancelado"; // espelho de cobrança substituída: não conta como pendente/atrasado
    }
    const links = l.asaas_charge_id ? asaasLinksById.get(String(l.asaas_charge_id)) ?? null : null;
    const data_lancamento = dataFortaleza(l.created_at);
    const cliente_nome = resolveCustomerName({
      saved: l.cliente_nome,
      asaasCustomerId: l.asaas_customer_id ?? null,
      asaasChargeId: l.asaas_charge_id ?? null,
      advboxCustomerId: l.cliente_advbox_id,
      asaasCustomerNames: asaasMap,
      asaasChargeNames: asaasChargeMap,
      advboxCustomerNames: advboxMap,
    });
    return {
      id: `i_${l.id}`,
      source: l.asaas_charge_id ? "asaas" : "internal",
      tipo,
      descricao: l.descricao || l.categoria || "—",
      cliente_nome,
      categoria: inferCategoria(l),
      valor: valorLinha,
      status,
      data_vencimento,
      data_pagamento,
      data_lancamento,
      competencia: calcCompetencia(status, data_pagamento, data_vencimento, data_lancamento),
      asaas_charge_id: l.asaas_charge_id ?? null,
      invoice_url: links?.invoice_url ?? null,
      bank_slip_url: links?.bank_slip_url ?? null,
      customer_email: links?.email ?? null,
      raw: l,
    };
  });

  const fromAsaas: UnifiedTx[] = asaas
    .filter((c: any) => !linked.has(c.asaas_id) && !c.replaced_by_charge_id)
    .map((c: any) => {
      const status = mapAsaasStatus(c.status, c.due_date);
      const rp = c.raw_payload || {};
      const data_pagamento =
        c.payment_date || c.client_payment_date || rp.paymentDate || rp.confirmedDate || null;
      const data_vencimento = c.due_date ?? null;
      const data_lancamento = dataFortaleza(c.created_at);
      const cliente_nome = resolveCustomerName({
        saved: c.customer_name,
        asaasCustomerId: c.asaas_customer_id,
        asaasChargeId: c.asaas_id ?? null,
        asaasCustomerNames: asaasMap,
        asaasChargeNames: asaasChargeMap,
        advboxCustomerNames: advboxMap,
      });
      return {
        id: `a_${c.id}`,
        source: "asaas",
        tipo: "receita" as Tipo,
        descricao: c.description || "Cobrança Asaas",
        cliente_nome,
        categoria: "Honorários",
        valor: Number(c.value || 0),
        status,
        data_vencimento,
        data_pagamento,
        data_lancamento,
        competencia: calcCompetencia(status, data_pagamento, data_vencimento, data_lancamento),
        asaas_charge_id: c.asaas_id ?? null,
        invoice_url: c.invoice_url ?? rp.invoiceUrl ?? null,
        bank_slip_url: c.bank_slip_url ?? rp.bankSlipUrl ?? null,
        customer_email: rp.customerEmail ?? null,
        raw: c,
      };
    });

  return dedupeCrossSource([...fromInternal, ...fromAsaas]);
}

/** Normaliza nome de cliente para comparação (sem acento/pontuação/caixa). */
export function normalizeClienteKey(name?: string | null): string {
  return String(name || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, " ")
    .trim()
    .toUpperCase();
}

/**
 * Dedupe cross-source (Asaas × ADVBox × manual × importações).
 * Prioridade: linha vinculada ao Asaas (tem asaas_charge_id) > demais.
 * Identidade lógica: tipo + cliente normalizado + valor + vencimento (+ parcela).
 * Quando o cliente não é identificado, a descrição entra na chave para não
 * fundir registros de clientes diferentes.
 */
const FMT_DIA_FORTALEZA = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Fortaleza" });
/** Data (YYYY-MM-DD) em Fortaleza de um timestamp; datas puras passam direto. */
function dataFortaleza(ts: unknown): string | null {
  if (!ts) return null;
  const str = String(ts);
  if (str.length <= 10) return str;
  const d = new Date(str);
  return Number.isNaN(d.getTime()) ? str.slice(0, 10) : FMT_DIA_FORTALEZA.format(d);
}

// Cópias que a deduplicação escondeu atrás de cada linha exibida. Fica fora do objeto (WeakMap)
// para não alterar o formato de UnifiedTx; serve para a exclusão levar o grupo inteiro — antes,
// excluir a linha visível só revelava a cópia escondida e parecia que o lançamento "voltava".
const COPIAS_OCULTAS = new WeakMap<UnifiedTx, UnifiedTx[]>();
export function copiasOcultas(t: UnifiedTx | null | undefined): UnifiedTx[] {
  return (t && COPIAS_OCULTAS.get(t)) || [];
}

export function dedupeCrossSource(merged: UnifiedTx[]): UnifiedTx[] {
  const prioritized = [...merged].sort((a, b) => {
    // 1º: o fato PAGO vence o "em aberto" (ex.: baixa feita só no ADVBox após Pix em outra conta).
    const rank = (t: UnifiedTx) => (t.status === "recebido" || t.status === "pago" ? 0 : t.status === "atrasado" ? 1 : 2);
    const pagoA = rank(a) === 0 ? 0 : 1, pagoB = rank(b) === 0 ? 0 : 1;
    if (pagoA !== pagoB) return pagoA - pagoB;
    // 2º: prioridade de origem (Asaas > ADVBox > manual/importação). Asaas cancelado/excluído suprime a
    // cópia ADVBox antiga em aberto (espelho de cobrança substituída é tratado em `substituidas`).
    const pa = a.asaas_charge_id ? 0 : a.source === "asaas" ? 1 : 2;
    const pb = b.asaas_charge_id ? 0 : b.source === "asaas" ? 1 : 2;
    if (pa !== pb) return pa - pb;
    // 3º: na mesma origem, a linha NÃO cancelada vence; depois atrasado antes de pendente.
    const ca = Number(a.status === "cancelado"), cb = Number(b.status === "cancelado");
    if (ca !== cb) return ca - cb;
    if (rank(a) !== rank(b)) return rank(a) - rank(b);
    // 4º: desempate FIXO pelo id — o conjunto mantido não depende da ordem em que as linhas chegaram.
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });

  const seen = new Set<string>();
  const identityOwner = new Map<string, string>();
  const out: UnifiedTx[] = [];
  const exibida = new Map<string, UnifiedTx>();
  const ocultar = (chave: string, t: UnifiedTx) => {
    const dona = exibida.get(chave);
    if (!dona) return;
    const lista = COPIAS_OCULTAS.get(dona);
    if (lista) lista.push(t);
    else COPIAS_OCULTAS.set(dona, [t]);
  };
  for (const t of prioritized) {
    // Lançamentos manuais internos NUNCA são deduplicados: cada um é um
    // registro independente identificado pelo seu próprio id (UUID).
    // A proteção contra duplicidade vale só para origens externas
    // (Asaas / ADVBox), que possuem id externo próprio.
    const isManual =
      t.source === "internal" &&
      !t.asaas_charge_id &&
      !t.raw?.advbox_transaction_id &&
      String(t.raw?.origem || "manual").toLowerCase() === "manual";
    if (isManual) {
      out.push(t);
      continue;
    }

    const cli = normalizeClienteKey(t.cliente_nome);
    const valor = Number(t.valor || 0).toFixed(2);
    const parc = extractParcela(t.descricao).label || "";
    const desc = (t.descricao || "").slice(0, 60).toLowerCase();
    const chargeKey = t.asaas_charge_id ? `chg:${t.asaas_charge_id}` : "";
    // A descrição sempre integra a chave: valor + data + cliente jamais bastam.
    const tail = `|${desc}`;
    const identityVenc = `${t.tipo}|${cli}|${valor}|v:${t.data_vencimento || ""}|${parc}${tail}`;
    // Sem chave só por data de pagamento: duas mensalidades iguais pagas no mesmo dia
    // (vencimentos diferentes) são dois recebimentos, não um.
    const identityPago = "";

    if (chargeKey && seen.has(chargeKey)) { ocultar(chargeKey, t); continue; }
    // Duas cobranças Asaas DIFERENTES (chg: distinto) nunca são a mesma linha:
    // reemissão/boleto duplicado/homônimo não pode sumir da lista. A identidade
    // só deduplica contra linha manual ou contra a mesma cobrança.
    const dona = (k: string) => identityOwner.get(k);
    const mesmaIdentidade = (k: string) => {
      if (!seen.has(k)) return false;
      const o = dona(k);
      return !(chargeKey && o && o !== chargeKey);
    };
    if (mesmaIdentidade(identityVenc)) { ocultar(identityVenc, t); continue; }
    if (identityPago && mesmaIdentidade(identityPago)) continue;

    if (chargeKey) seen.add(chargeKey);
    seen.add(identityVenc);
    COPIAS_OCULTAS.delete(t);
    if (chargeKey) exibida.set(chargeKey, t);
    if (!exibida.has(identityVenc)) exibida.set(identityVenc, t);
    if (chargeKey && !identityOwner.has(identityVenc)) identityOwner.set(identityVenc, chargeKey);
    if (identityPago) {
      seen.add(identityPago);
      if (chargeKey && !identityOwner.has(identityPago)) identityOwner.set(identityPago, chargeKey);
    }
    out.push(t);
  }

  // Mantém a ordem original de entrada para não afetar quem depende dela.
  const rank = new Map(merged.map((t, i) => [t.id, i]));
  return out.sort((a, b) => (rank.get(a.id) ?? 0) - (rank.get(b.id) ?? 0));
}

// ------- Agrupamento por período (mesma lógica do Transações) -------
export interface Groups {
  recebidos: UnifiedTx[];
  pendentesMes: UnifiedTx[];
  pendentesHist: UnifiedTx[];
  despesasPagas: UnifiedTx[];
  despesasPendentesMes: UnifiedTx[];
  despesasPendentesHist: UnifiedTx[];
  boletosMes: UnifiedTx[];
}

export function computeGroups(unified: UnifiedTx[], dateStart: string, dateEnd: string): Groups {
  // Compara só a data (um timestamp '...T23:59:59' no último dia do período não pode ficar de fora).
  const inR = (d?: string | null) => !!d && d.slice(0, 10) >= dateStart && d.slice(0, 10) <= dateEnd;
  // Data do recebimento/pagamento = a do pagamento; sem ela, o vencimento (MESMA regra do Faturamento e do DRE).
  const inPay = (t: UnifiedTx) => inR(t.data_pagamento || t.data_vencimento);
  const inVenc = (t: UnifiedTx) =>
    inR(t.data_vencimento) ||
    (!t.data_vencimento && (inR(t.competencia) || inR(t.data_pagamento) || inR(t.data_lancamento)));
  const inCreation = (t: UnifiedTx) => (t.data_lancamento || "") >= dateStart && (t.data_lancamento || "") <= dateEnd;

  const payKey = (t: UnifiedTx) => (t.data_pagamento || t.competencia || t.data_vencimento || "") as string;
  const dueKey = (t: UnifiedTx) => (t.data_vencimento || t.competencia || t.data_pagamento || "") as string;
  const nameKey = (t: UnifiedTx) => (t.cliente_nome || "").toLocaleLowerCase("pt-BR");
  const sortPagoDesc = (arr: UnifiedTx[]) => [...arr].sort((a, b) => {
    const cmp = payKey(b).localeCompare(payKey(a));
    return cmp !== 0 ? cmp : nameKey(a).localeCompare(nameKey(b), "pt-BR");
  });
  const sortVencAsc = (arr: UnifiedTx[]) => [...arr].sort((a, b) => {
    const cmp = dueKey(a).localeCompare(dueKey(b));
    return cmp !== 0 ? cmp : nameKey(a).localeCompare(nameKey(b), "pt-BR");
  });

  const recebidos = sortPagoDesc(unified.filter((t) => t.tipo === "receita" && t.status === "recebido" && inPay(t)));
  const pendentesHist = sortVencAsc(unified.filter((t) => t.tipo === "receita" && (t.status === "pendente" || t.status === "atrasado")));
  const pendentesMes = pendentesHist.filter(inVenc);
  const despesasPagas = sortPagoDesc(unified.filter((t) => t.tipo === "despesa" && t.status === "pago" && inPay(t)));
  const despesasPendentesHist = sortVencAsc(unified.filter((t) => t.tipo === "despesa" && (t.status === "pendente" || t.status === "atrasado")));
  const despesasPendentesMes = despesasPendentesHist.filter(inVenc);
  const boletosMes = sortVencAsc(unified.filter((t) => t.source === "asaas" && inCreation(t)));

  return { recebidos, pendentesMes, pendentesHist, despesasPagas, despesasPendentesMes, despesasPendentesHist, boletosMes };
}

export interface Kpis {
  /** Receitas em aberto com vencimento JÁ PASSADO (acumulado, não depende do período). */
  totalInadimplencia: number;
  qtdInadimplencia: number;
  /** Despesas pagas adiantadas para clientes (reembolsáveis): fora de "Despesas". */
  totalRepassePagas: number;
  totalRecebido: number;
  totalPendenteMes: number;
  totalPendenteHist: number;
  totalDespesasPagas: number;
  totalDespesasPendentes: number;
  totalVencidas: number;
  qtdRecebidos: number;
  qtdPendentes: number;
  qtdDespesasPagas: number;
  qtdDespesasPendentes: number;
  qtdVencidas: number;
  qtdBoletos: number;
  qtdLancamentos: number;
  qtdClientesPagantes: number;
  saldo: number;
}

export function computeKpisFromGroups(g: Groups, hoje: string = hojeFortaleza()): Kpis {
  const sum = (arr: UnifiedTx[]) => arr.reduce((s, t) => s + t.valor, 0);
  // Despesa reembolsável pelo cliente é REPASSE (dinheiro do cliente), não despesa do escritório.
  const ehRepasse = (t: UnifiedTx) =>
    isRepasseDespesa({
      tipo: "despesa",
      reembolsavel: t.raw?.reembolsavel,
      subtipo_despesa: t.raw?.subtipo_despesa,
      categoria: t.raw?.categoria,
    } as any);
  // Reembolso recebido de cliente é devolução, não faturamento (mesma regra do Faturamento por Cliente).
  const ehReembolso = (t: UnifiedTx) =>
    isRepasseReceita({ tipo: "receita", categoria: t.raw?.categoria, subtipo_receita: t.raw?.subtipo_receita } as any);
  const recebidosFaturamento = g.recebidos.filter((t) => !ehReembolso(t));
  const totalRecebido = sum(recebidosFaturamento);
  const totalPendenteMes = sum(g.pendentesMes);
  const totalPendenteHist = sum(g.pendentesHist);
  const inad = totalInadimplencia(g.pendentesHist, hoje);
  const despesasEscritorio = g.despesasPagas.filter((t) => !ehRepasse(t));
  const totalDespesasPagas = sum(despesasEscritorio);
  const totalRepassePagas = sum(g.despesasPagas.filter(ehRepasse));
  const totalDespesasPendentes = sum(g.despesasPendentesMes.filter((t) => !ehRepasse(t)));
  const vencidas = g.despesasPendentesMes.filter((t) => t.status === "atrasado" && !ehRepasse(t));
  const totalVencidas = sum(vencidas);
  const clientesSet = new Set(recebidosFaturamento.map((t) => (t.cliente_nome || "").toUpperCase().trim()).filter(Boolean));
  const qtdLancamentos =
    g.recebidos.length + g.pendentesMes.length + g.despesasPagas.length + g.despesasPendentesMes.length;
  return {
    totalInadimplencia: inad.valor,
    qtdInadimplencia: inad.qtd,
    totalRepassePagas,
    totalRecebido,
    totalPendenteMes,
    totalPendenteHist,
    totalDespesasPagas,
    totalDespesasPendentes,
    totalVencidas,
    qtdRecebidos: recebidosFaturamento.length,
    qtdPendentes: g.pendentesMes.length,
    qtdDespesasPagas: despesasEscritorio.length,
    qtdDespesasPendentes: g.despesasPendentesMes.length,
    qtdVencidas: vencidas.length,
    qtdBoletos: g.boletosMes.length,
    qtdLancamentos,
    qtdClientesPagantes: clientesSet.size,
    saldo: totalRecebido - totalDespesasPagas,
  };
}

export const STATUS_BADGE: Record<Status, { label: string; cls: string }> = {
  recebido: { label: "Recebido", cls: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30" },
  pago: { label: "Pago", cls: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30" },
  pendente: { label: "Pendente", cls: "bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30" },
  atrasado: { label: "Em atraso", cls: "bg-red-500/15 text-red-700 dark:text-red-400 border-red-500/30" },
  cancelado: { label: "Cancelado", cls: "bg-muted text-muted-foreground border-border" },
};
