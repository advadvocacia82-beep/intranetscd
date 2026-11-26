/**
 * Faturamento do escritório por janela de tempo (ano, últimos 3 e 6 meses) e
 * separação entre DESPESA DO ESCRITÓRIO e REPASSE DE CLIENTE.
 *
 * Definições (única fonte de verdade para a tela Faturamento):
 *  - Faturamento = receitas PAGAS no período, pela DATA DE PAGAMENTO (regime de caixa),
 *    sem cancelamentos, sem duplicidade entre origens (manual/Asaas/ADVBox) e sem
 *    reembolsos de clientes (que são devolução de dinheiro, não receita).
 *  - Despesa do escritório = despesas pagas no período que NÃO são repasse.
 *  - Repasse de cliente = despesa que o escritório adianta e cobra do cliente
 *    (reembolsável): NÃO é custo do escritório; aparece à parte.
 *  - Janelas: "3 meses" e "6 meses" contam o mês atual + os anteriores (mesma regra dos
 *    botões da tela); "Ano" vai de 01/01 a 31/12 do ano corrente.
 */
import type { FinRow } from "@/lib/faturamentoCliente";

export type FinRowExt = FinRow & {
  asaas_charge_id?: string | null;
  advbox_transaction_id?: string | null;
  reembolsavel?: boolean | null;
  reembolsado_em?: string | null;
  subtipo_despesa?: string | null;
  subtipo_receita?: string | null;
};

// Mesmas regras de unified-transacoes (copiadas para manter este módulo puro e testável).
function extractParcela(desc?: string | null): { label: string | null } {
  const s = String(desc || "").trim();
  let m = s.match(/parcela\s*(\d+)\s*(?:de|\/)\s*(\d+)/i);
  if (!m) m = s.match(/(?:^|\s)(\d{1,3})\s*\/\s*(\d{1,3})(?=\s|\.|$)/);
  return { label: m ? `Parcela ${m[1]} de ${m[2]}` : null };
}
function normalizeClienteKey(name?: string | null): string {
  return String(name || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, " ").trim().toUpperCase();
}

const norm = (s: unknown) =>
  String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

const isPago = (s: string | null) => ["pago", "recebido"].includes(norm(s));

/**
 * Data em que o dinheiro entrou/saiu: a data do pagamento (só YYYY-MM-DD). Se a baixa foi feita
 * sem data, vale o vencimento — a MESMA regra de Transações/Painel (computeGroups), para os totais
 * baterem entre as telas.
 */
export function dataRecebimento(r: { data_pagamento?: string | null; data_vencimento?: string | null }): string | null {
  const dp = String(r.data_pagamento ?? "").slice(0, 10);
  if (dp) return dp;
  const dv = String(r.data_vencimento ?? "").slice(0, 10);
  return dv || null;
}
const isCancel = (s: string | null) => ["cancelado", "estornado"].includes(norm(s));

// Categoria que indica dinheiro do CLIENTE passando pelo escritório. É estrita de propósito:
// "Repasse a advogado parceiro" ou "Comissão/repasse de honorários" são custo/receita reais.
const CATEGORIA_REPASSE = /reembols|repasse (a|ao|de|do|para)( o)? cliente/;

/** Despesa adiantada pelo escritório que será repassada/cobrada do cliente. */
export function isRepasseDespesa(r: FinRowExt): boolean {
  if (r.tipo !== "despesa") return false;
  if (r.reembolsavel === true) return true;
  if (norm(r.subtipo_despesa) === "reembolsavel_cliente") return true;
  return CATEGORIA_REPASSE.test(norm(r.categoria));
}

/** Receita que é o cliente devolvendo (reembolsando) um valor — não é faturamento. */
export function isRepasseReceita(r: FinRowExt): boolean {
  if (r.tipo !== "receita") return false;
  return CATEGORIA_REPASSE.test(norm(r.categoria)) || CATEGORIA_REPASSE.test(norm(r.subtipo_receita));
}

/**
 * Remove duplicidade entre origens (Asaas × ADVBox × importações): a mesma receita
 * não pode ser somada duas vezes. Mesma regra da tela Transações:
 * prioridade para a linha ligada ao Asaas; lançamentos manuais nunca são mesclados;
 * duas cobranças Asaas DIFERENTES (ids distintos) nunca viram uma só.
 */
export function dedupeFinRows<T extends FinRowExt>(rows: T[]): T[] {
  const prioridade = (r: T) => (r.asaas_charge_id ? 0 : r.fonte === "cobranca_pagamento" ? 1 : 2);
  const ordenadas = [...rows].sort((a, b) => prioridade(a) - prioridade(b));
  const vistos = new Set<string>();
  const dono = new Map<string, string>();
  const mantidas = new Set<T>();

  for (const r of ordenadas) {
    const ehManual =
      !r.asaas_charge_id &&
      !r.advbox_transaction_id &&
      r.fonte !== "cobranca_pagamento" &&
      norm(r.origem || "manual") === "manual";
    if (ehManual) { mantidas.add(r); continue; }

    const cli = normalizeClienteKey(r.cliente_nome);
    const valor = Number(r.valor || 0).toFixed(2);
    const parc = extractParcela(r.descricao).label || "";
    const desc = String(r.descricao || "").slice(0, 60).toLowerCase();
    const chave = r.asaas_charge_id ? `chg:${r.asaas_charge_id}` : "";
    // A identidade usa o VENCIMENTO. Não há chave só por data de pagamento: um cliente atrasado que
    // paga duas mensalidades iguais no mesmo dia (vencimentos diferentes) não pode virar uma só.
    const idVenc = `${r.tipo}|${cli}|${valor}|v:${(r.data_vencimento || "").slice(0, 10)}|${parc}|${desc}`;
    const idPago = "";

    if (chave && vistos.has(chave)) continue;
    const mesma = (k: string) => {
      if (!vistos.has(k)) return false;
      const o = dono.get(k);
      return !(chave && o && o !== chave);
    };
    if (mesma(idVenc) || (idPago && mesma(idPago))) continue;

    if (chave) vistos.add(chave);
    vistos.add(idVenc);
    if (chave && !dono.has(idVenc)) dono.set(idVenc, chave);
    if (idPago) {
      vistos.add(idPago);
      if (chave && !dono.has(idPago)) dono.set(idPago, chave);
    }
    mantidas.add(r);
  }
  // Mantém a ordem original de entrada.
  return rows.filter((r) => mantidas.has(r));
}

export interface ResumoPeriodo {
  receita: number;            // faturamento (recebido, sem reembolsos de cliente)
  despesaEscritorio: number;  // despesas pagas que NÃO são repasse
  repasseDespesa: number;     // despesas pagas adiantadas para clientes (repasse)
  repasseReceita: number;     // reembolsos recebidos de clientes (fora do faturamento)
  resultado: number;          // receita - despesaEscritorio
  qtdReceitas: number;
}

const dentro = (d: string | null | undefined, ini: string, fim: string) =>
  !!d && d.slice(0, 10) >= ini && d.slice(0, 10) <= fim;

/** Totais do período [ini, fim] (YYYY-MM-DD). `rows` já deve estar sem duplicidade. */
export function resumirPeriodo(rows: FinRowExt[], ini: string, fim: string): ResumoPeriodo {
  let receita = 0, despesaEscritorio = 0, repasseDespesa = 0, repasseReceita = 0, qtdReceitas = 0;
  for (const r of rows) {
    if (isCancel(r.status)) continue;
    const v = Math.abs(Number(r.valor || 0));
    if (v <= 0) continue;
    if (r.tipo === "receita") {
      if (!isPago(r.status) || !dentro(dataRecebimento(r), ini, fim)) continue;
      if (isRepasseReceita(r)) repasseReceita += v;
      else { receita += v; qtdReceitas += 1; }
    } else if (r.tipo === "despesa") {
      if (!(isPago(r.status) || r.data_pagamento) || !dentro(dataRecebimento(r), ini, fim)) continue;
      if (isRepasseDespesa(r)) repasseDespesa += v;
      else despesaEscritorio += v;
    }
  }
  const r2 = (n: number) => Math.round(n * 100) / 100;
  return {
    receita: r2(receita),
    despesaEscritorio: r2(despesaEscritorio),
    repasseDespesa: r2(repasseDespesa),
    repasseReceita: r2(repasseReceita),
    resultado: r2(receita - despesaEscritorio),
    qtdReceitas,
  };
}

/** Repasses ainda NÃO reembolsados pelo cliente (valor a receber de volta). */
export function repassesPendentes(rows: FinRowExt[]): { valor: number; qtd: number } {
  let valor = 0, qtd = 0;
  for (const r of rows) {
    if (isCancel(r.status) || !isRepasseDespesa(r) || r.reembolsado_em) continue;
    valor += Math.abs(Number(r.valor || 0));
    qtd += 1;
  }
  return { valor: Math.round(valor * 100) / 100, qtd };
}

export interface JanelaFaturamento {
  chave: "ano" | "m3" | "m6";
  titulo: string;
  ini: string;
  fim: string;
}

const pad = (n: number) => String(n).padStart(2, "0");
const ultimoDia = (ano: number, mes1a12: number) => new Date(Date.UTC(ano, mes1a12, 0)).getUTCDate();

/** Janelas fixas a partir de "hoje" (YYYY-MM-DD, fuso de Fortaleza). */
export function janelasFaturamento(hoje: string): JanelaFaturamento[] {
  const ano = Number(hoje.slice(0, 4));
  const mes = Number(hoje.slice(5, 7));
  const primeiroDe = (mesesAtras: number) => {
    const total = ano * 12 + (mes - 1) - mesesAtras;
    return `${Math.floor(total / 12)}-${pad((total % 12) + 1)}-01`;
  };
  const fimMesAtual = `${ano}-${pad(mes)}-${pad(ultimoDia(ano, mes))}`;
  return [
    { chave: "ano", titulo: `Faturamento de ${ano}`, ini: `${ano}-01-01`, fim: `${ano}-12-31` },
    { chave: "m3", titulo: "Últimos 3 meses", ini: primeiroDe(2), fim: fimMesAtual },
    { chave: "m6", titulo: "Últimos 6 meses", ini: primeiroDe(5), fim: fimMesAtual },
  ];
}

/** Converte uma linha do pipeline único (UnifiedTx) no formato usado pelo Faturamento. */
export function unifiedToFinRow(t: {
  id: string; source: string; tipo: string; valor: number; status: string; descricao: string; categoria: string;
  cliente_nome: string; data_vencimento: string | null; data_pagamento: string | null;
  asaas_charge_id: string | null; raw?: any;
}): FinRowExt {
  const raw = t.raw ?? {};
  return {
    // id do lançamento (é com ele que os contratos são vinculados); cobrança Asaas sem lançamento usa o id da cobrança
    id: String(raw.id ?? t.id),
    tipo: t.tipo,
    valor: t.valor,
    data_vencimento: t.data_vencimento,
    data_pagamento: t.data_pagamento,
    status: t.status,
    categoria: raw.categoria ?? (t.categoria || null),
    cliente_nome: t.cliente_nome || null,
    descricao: t.descricao,
    origem: raw.origem ?? (t.source === "asaas" ? "asaas" : "manual"),
    fonte: raw.fonte ?? (t.source === "asaas" ? "cobranca_pagamento" : "lancamento"),
    centro_custo_id: raw.centro_custo_id ?? null,
    asaas_charge_id: t.asaas_charge_id,
    advbox_transaction_id: raw.advbox_transaction_id ?? null,
    reembolsavel: raw.reembolsavel ?? null,
    reembolsado_em: raw.reembolsado_em ?? null,
    subtipo_despesa: raw.subtipo_despesa ?? null,
    subtipo_receita: raw.subtipo_receita ?? null,
  };
}
