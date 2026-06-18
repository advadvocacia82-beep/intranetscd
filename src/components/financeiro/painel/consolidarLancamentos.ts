// Helper central de consolidação do Painel ADVBOX.
// Recebe rows de fin_lancamentos (que já é a tabela unificada — local + advbox + asaas via trigger)
// e enriquece com dados de asaas_charges quando aplicável (boleto/pix).
//
// Regras anti-duplicidade:
//  - fin_lancamentos já possui UNIQUE em advbox_transaction_id e asaas_charge_id (partial).
//  - Caso ocorram colisões em runtime (mesma transação local + advbox), dedupimos por chave.
//  - Origem combinada é inferida pelas colunas presentes.

import { getStatusLancamento, type StatusLanc } from "./statusLancamento";

export type RawFinLancamento = {
  id: string;
  tipo: string;
  valor: number | string;
  data_vencimento?: string | null;
  data_pagamento?: string | null;
  competencia?: string | null;
  status?: string | null;
  categoria?: string | null;
  cliente_nome?: string | null;
  descricao?: string | null;
  origem: string;
  advbox_transaction_id?: string | null;
  asaas_charge_id?: string | null;
  centro_custo_id?: string | null;
  conta_origem_id?: string | null;
  advbox_customer_id?: number | null;
  advbox_cost_center_id?: number | null;
  advbox_category_id?: number | null;
  parent_lancamento_id?: string | null;
  subtipo_receita?: string | null;
  subtipo_despesa?: string | null;
  created_at?: string | null;
  [key: string]: any;
};

export type AsaasChargeRow = {
  asaas_id: string;
  value?: number | string | null;
  description?: string | null;
  due_date?: string | null;
  invoice_url?: string | null;
  bank_slip_url?: string | null;
  pix_payload?: string | null;
  pix_qr_code?: string | null;
  status?: string | null;
  payment_date?: string | null;
};

export type LancamentoConsolidado = {
  id: string;
  origem: "local" | "advbox" | "asaas" | "manual" | "local+advbox" | "local+asaas" | "advbox+asaas";
  origemLabel: string;
  tipo: "receita" | "despesa" | "transferencia";
  tipoOriginal: "receita" | "despesa" | "transferencia";
  classificacaoSistema: "Receita" | "Despesa" | "Transferência";
  classificacaoMotivo: string;
  cliente_nome: string | null;
  descricao: string | null;
  categoria: string | null;
  centro_custo: string | null;
  conta: string | null;
  valor: number;
  valorOriginal: number;
  valorFoiAjustado: boolean;
  data_vencimento: string | null;
  data_pagamento: string | null;
  competencia: string | null;
  status: StatusLanc;
  statusRaw: string | null;
  advbox_transaction_id: string | null;
  asaas_charge_id: string | null;
  boleto_url: string | null;
  pix_payload: string | null;
  pix_qrcode: string | null;
  parent_lancamento_id: string | null;
  isParcela: boolean;
  parcelaInfo: string | null;
  isPossivelLancamentoPai: boolean;
  created_at: string | null;
};

export type ConsolidationDiagnostics = {
  duplicidadesAdvboxRemovidas: number;
  duplicidadesAsaasRemovidas: number;
  totalDuplicidadesRemovidas: number;
};

let lastDiagnostics: ConsolidationDiagnostics = {
  duplicidadesAdvboxRemovidas: 0,
  duplicidadesAsaasRemovidas: 0,
  totalDuplicidadesRemovidas: 0,
};

export function getConsolidationDiagnostics(): ConsolidationDiagnostics {
  return lastDiagnostics;
}

function normTipo(t: any): "receita" | "despesa" | "transferencia" {
  const s = String(t || "").toLowerCase();
  if (s.startsWith("rec")) return "receita";
  if (s.startsWith("tra")) return "transferencia";
  return "despesa";
}

const normalizeText = (value: any) =>
  String(value || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

function inferTipo(row: RawFinLancamento, original: "receita" | "despesa" | "transferencia") {
  const blob = normalizeText([row.categoria, row.descricao, row.subtipo_receita, row.subtipo_despesa].filter(Boolean).join(" "));
  if (original === "transferencia" || blob.includes("transferencia")) {
    return { tipo: "transferencia" as const, motivo: "Transferência identificada pelo tipo/descrição" };
  }
  if (blob.match(/honorario|honorarios|entrada de honor|mensalidade|sucumbenc|alvara|contratual|consultoria|aposentadoria/)) {
    return { tipo: "receita" as const, motivo: original === "receita" ? "Receita original confirmada por texto de honorários" : "Reclassificada: texto/subtipo indica honorários/receita" };
  }
  if (blob.match(/pagamento|debito|supermercado|compras|despesa|diaria|agromix|bradesco|retirada|extensao|alcool|social midia|diligencia|combustivel|pgdas|darf|salario|aluguel|contador|cartao/)) {
    return { tipo: "despesa" as const, motivo: original === "despesa" ? "Despesa original confirmada por texto/categoria" : "Reclassificada: texto indica despesa" };
  }
  return { tipo: original, motivo: "Classificação original mantida" };
}

function normalizeAdvboxValue(row: RawFinLancamento, value: number, asaas?: AsaasChargeRow) {
  if (row.asaas_charge_id && asaas?.value != null) return Number(asaas.value || 0);
  const shouldScaleCents = row.origem?.toLowerCase() === "advbox" && value >= 10000;
  return shouldScaleCents ? value / 100 : value;
}

function getParcelaInfo(row: RawFinLancamento): string | null {
  const text = String(row.descricao || "");
  const match = text.match(/(?:^|\(|\s)(\d{1,2}\s*\/\s*\d{1,2})(?:\)|\s|$)/);
  return match ? match[1].replace(/\s/g, "") : null;
}

function origemFor(row: RawFinLancamento): LancamentoConsolidado["origem"] {
  const base = (row.origem || "manual").toLowerCase() as any;
  const hasAdv = !!row.advbox_transaction_id;
  const hasAsa = !!row.asaas_charge_id;
  if (base === "local" && hasAdv && hasAsa) return "advbox+asaas";
  if (base === "local" && hasAdv) return "local+advbox";
  if (base === "local" && hasAsa) return "local+asaas";
  if (base === "advbox" && hasAsa) return "advbox+asaas";
  if (["local", "advbox", "asaas", "manual"].includes(base)) return base;
  return "manual";
}

const ORIGEM_LABEL: Record<string, string> = {
  local: "Local",
  advbox: "ADVBOX",
  asaas: "Asaas",
  manual: "Manual",
  "local+advbox": "Local + ADVBOX",
  "local+asaas": "Local + Asaas",
  "advbox+asaas": "ADVBOX + Asaas",
};

export function consolidarLancamentos(
  rows: RawFinLancamento[],
  asaasMap?: Record<string, AsaasChargeRow>,
): LancamentoConsolidado[] {
  const seenAdv = new Set<string>();
  const seenAsa = new Set<string>();
  const out: LancamentoConsolidado[] = [];
  let duplicidadesAdvboxRemovidas = 0;
  let duplicidadesAsaasRemovidas = 0;

  for (const r of rows) {
    // Dedupe defensivo
    if (r.advbox_transaction_id) {
      if (seenAdv.has(r.advbox_transaction_id)) {
        duplicidadesAdvboxRemovidas++;
        continue;
      }
      seenAdv.add(r.advbox_transaction_id);
    }
    if (r.asaas_charge_id) {
      if (seenAsa.has(r.asaas_charge_id)) {
        duplicidadesAsaasRemovidas++;
        continue;
      }
      seenAsa.add(r.asaas_charge_id);
    }

    const tipoOriginal = normTipo(r.tipo);
    const classificacao = inferTipo(r, tipoOriginal);
    const tipo = classificacao.tipo;
    const asaas = r.asaas_charge_id ? asaasMap?.[r.asaas_charge_id] : undefined;
    const valorOriginal = Number(r.valor || 0);
    const valor = normalizeAdvboxValue(r, Math.abs(valorOriginal), asaas);
    const parcelaInfo = getParcelaInfo(r);
    const status = getStatusLancamento({
      tipo: tipo === "receita" ? "RECEITA" : tipo === "despesa" ? "DESPESA" : "TRANSFERÊNCIA",
      dataVencimento: r.data_vencimento,
      dataPagamento: r.data_pagamento ?? asaas?.payment_date ?? null,
      enableTicket: !!r.asaas_charge_id,
      asaasStatus: asaas?.status ?? null,
    });

    const origem = origemFor(r);

    out.push({
      id: r.id,
      origem,
      origemLabel: ORIGEM_LABEL[origem] ?? origem,
      tipo,
      tipoOriginal,
      classificacaoSistema: tipo === "receita" ? "Receita" : tipo === "despesa" ? "Despesa" : "Transferência",
      classificacaoMotivo: classificacao.motivo,
      cliente_nome: r.cliente_nome ?? null,
      descricao: r.descricao ?? null,
      categoria: r.categoria ?? null,
      centro_custo: r.centro_custo_nome ?? null,
      conta: r.conta_nome ?? null,
      valor,
      valorOriginal: Math.abs(valorOriginal),
      valorFoiAjustado: valor !== Math.abs(valorOriginal),
      data_vencimento: r.data_vencimento ?? null,
      data_pagamento: r.data_pagamento ?? asaas?.payment_date ?? null,
      competencia: r.competencia ?? null,
      status,
      statusRaw: r.status ?? null,
      advbox_transaction_id: r.advbox_transaction_id ?? null,
      asaas_charge_id: r.asaas_charge_id ?? null,
      boleto_url: asaas?.bank_slip_url ?? asaas?.invoice_url ?? null,
      pix_payload: asaas?.pix_payload ?? null,
      pix_qrcode: asaas?.pix_qr_code ?? null,
      parent_lancamento_id: r.parent_lancamento_id ?? null,
      isParcela: !!parcelaInfo || !!r.parent_lancamento_id,
      parcelaInfo,
      isPossivelLancamentoPai: normalizeText(r.descricao).match(/valor total|parcel|consolidado|entrada/) !== null && !parcelaInfo,
      created_at: r.created_at ?? null,
    });
  }

  lastDiagnostics = {
    duplicidadesAdvboxRemovidas,
    duplicidadesAsaasRemovidas,
    totalDuplicidadesRemovidas: duplicidadesAdvboxRemovidas + duplicidadesAsaasRemovidas,
  };

  return out;
}

// ===== Helpers de filtro e cálculo =====

export type DateField = "data_vencimento" | "data_pagamento" | "competencia";
export type Periodo = "mes_atual" | "mes_anterior" | "ultimos_30" | "ano_atual" | "todos" | "custom";

export function computeRange(p: Periodo, customFrom?: string, customTo?: string): { from?: string; to?: string } {
  const today = new Date();
  const ymd = (d: Date) => d.toISOString().slice(0, 10);
  if (p === "todos") return {};
  if (p === "custom") return { from: customFrom || undefined, to: customTo || undefined };
  if (p === "ultimos_30") {
    const f = new Date(today); f.setDate(f.getDate() - 30);
    return { from: ymd(f), to: ymd(today) };
  }
  if (p === "ano_atual") {
    return { from: `${today.getFullYear()}-01-01`, to: `${today.getFullYear()}-12-31` };
  }
  const ref = new Date(today);
  if (p === "mes_anterior") ref.setMonth(ref.getMonth() - 1);
  const f = new Date(ref.getFullYear(), ref.getMonth(), 1);
  const t = new Date(ref.getFullYear(), ref.getMonth() + 1, 0);
  return { from: ymd(f), to: ymd(t) };
}

export function filtrarLancamentos(
  list: LancamentoConsolidado[],
  opts: {
    tipo?: "todos" | "receita" | "despesa";
    origem?: string;
    status?: string;
    dateField?: DateField;
    from?: string;
    to?: string;
    search?: string;
  },
): LancamentoConsolidado[] {
  const { tipo = "todos", origem = "todos", status = "todos", dateField = "data_vencimento", from, to, search } = opts;
  const s = search?.trim().toLowerCase();
  return list.filter((r) => {
    if (tipo !== "todos" && r.tipo !== tipo) return false;
    if (origem !== "todos") {
      // Suporta filtro simples (local/advbox/asaas) e combinados
      if (origem === "local" && !r.origem.includes("local")) return false;
      if (origem === "advbox" && !r.origem.includes("advbox")) return false;
      if (origem === "asaas" && !r.origem.includes("asaas")) return false;
    }
    if (status !== "todos" && r.status !== status) return false;
    const d = r[dateField];
    if (from && (!d || d < from)) return false;
    if (to && (!d || d > to)) return false;
    if (s) {
      const blob = [r.cliente_nome, r.descricao, r.categoria].filter(Boolean).join(" ").toLowerCase();
      if (!blob.includes(s)) return false;
    }
    return true;
  });
}

export function calcTotais(list: LancamentoConsolidado[]) {
  let receitas = 0, despesas = 0, recebidas = 0, pagas = 0;
  for (const r of list) {
    if (r.tipo === "receita") {
      receitas += r.valor;
      if (r.data_pagamento) recebidas += r.valor;
    } else if (r.tipo === "despesa") {
      despesas += r.valor;
      if (r.data_pagamento) pagas += r.valor;
    }
  }
  return { receitas, despesas, recebidas, pagas, saldo: recebidas - pagas };
}

export function groupByMonth(
  list: LancamentoConsolidado[],
  field: DateField = "data_vencimento",
): { mes: string; receita: number; despesa: number }[] {
  const MONTHS = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
  const buckets: Record<string, { mes: string; receita: number; despesa: number; order: number }> = {};
  for (const r of list) {
    const v = r[field];
    if (!v) continue;
    const m = String(v).match(/^(\d{4})-(\d{2})/);
    if (!m) continue;
    const key = `${m[1]}-${m[2]}`;
    const idx = Number(m[2]) - 1;
    if (!buckets[key]) buckets[key] = { mes: `${MONTHS[idx]}/${m[1].slice(2)}`, receita: 0, despesa: 0, order: Number(`${m[1]}${m[2]}`) };
    if (r.tipo === "receita") buckets[key].receita += r.valor;
    else if (r.tipo === "despesa") buckets[key].despesa += r.valor;
  }
  return Object.values(buckets).sort((a, b) => a.order - b.order).map(({ order: _o, ...rest }) => rest);
}
