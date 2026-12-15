// Regras puras dos Acordos Judiciais (Financeiro). Só CONTROLE: nada daqui entra em
// Transações, faturamento ou ADVBox — as tabelas são fin_acordos_judiciais(_parcelas).

export type StatusAcordo = "ativo" | "quitado" | "descumprido" | "cancelado";
export type SituacaoParcela = "paga" | "atrasada" | "pendente";

export interface AcordoJudicial {
  id: string;
  cliente_nome: string;
  cliente_advbox_id: number | null;
  cliente_documento: string | null;
  lawsuit_advbox_id: number | null;
  numero_processo: string | null;
  parte_contraria: string | null;
  vara: string | null;
  data_acordo: string | null;
  valor_total: number;
  honorarios_percentual: number | null;
  honorarios_valor: number | null;
  forma_pagamento: string | null;
  status: StatusAcordo;
  observacoes: string | null;
  created_at: string;
}

export interface ParcelaAcordo {
  id: string;
  acordo_id: string;
  numero: number;
  data_vencimento: string;
  valor: number;
  data_pagamento: string | null;
  valor_pago: number | null;
  observacoes: string | null;
}

export const STATUS_ACORDO_LABEL: Record<StatusAcordo, string> = {
  ativo: "Em andamento",
  quitado: "Quitado",
  descumprido: "Descumprido",
  cancelado: "Cancelado",
};

export const SITUACAO_PARCELA_LABEL: Record<SituacaoParcela, string> = {
  paga: "Paga",
  atrasada: "Atrasada",
  pendente: "A vencer",
};

const centavos = (v: unknown) => Math.round((Number(v) || 0) * 100);

/** Soma `meses` a uma data ISO mantendo o dia; em mês mais curto usa o último dia (31/01 → 28/02). */
export function somarMeses(iso: string, meses: number): string {
  const [a, m, d] = iso.slice(0, 10).split("-").map(Number);
  const total = a * 12 + (m - 1) + meses;
  const ano = Math.floor(total / 12);
  const mes = total % 12;
  const ultimoDia = new Date(Date.UTC(ano, mes + 1, 0)).getUTCDate();
  const dia = Math.min(d, ultimoDia);
  return `${ano}-${String(mes + 1).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
}

/**
 * Divide o valor em parcelas mensais. A diferença de centavos fica na ÚLTIMA parcela,
 * para a soma bater exatamente com o valor do acordo.
 */
export function gerarParcelas(
  valorTotal: number,
  quantidade: number,
  primeiroVencimento: string,
): { numero: number; data_vencimento: string; valor: number }[] {
  const n = Math.floor(Number(quantidade));
  const total = centavos(valorTotal);
  if (!Number.isFinite(n) || n < 1 || n > 360 || total <= 0) return [];
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(primeiroVencimento || ""))) return [];
  const base = Math.floor(total / n);
  return Array.from({ length: n }, (_, i) => ({
    numero: i + 1,
    data_vencimento: somarMeses(primeiroVencimento, i),
    valor: (i === n - 1 ? total - base * (n - 1) : base) / 100,
  }));
}

export function situacaoParcela(p: Pick<ParcelaAcordo, "data_pagamento" | "data_vencimento">, hoje: string): SituacaoParcela {
  if (p.data_pagamento) return "paga";
  return p.data_vencimento < hoje ? "atrasada" : "pendente";
}

export interface ResumoAcordo {
  qtd: number;
  pagas: number;
  somaParcelas: number;
  recebido: number;
  aReceber: number;
  emAtraso: number;
  proximoVencimento: string | null;
  /** valor do acordo − soma das parcelas (≠ 0 indica parcelas que não fecham com o acordo) */
  diferenca: number;
}

/** Totais de um acordo. Parcela paga conta pelo valor efetivamente pago (ou o da parcela, se não informado). */
export function resumoAcordo(acordo: Pick<AcordoJudicial, "valor_total">, parcelas: ParcelaAcordo[], hoje: string): ResumoAcordo {
  let soma = 0, recebido = 0, aReceber = 0, emAtraso = 0, pagas = 0;
  let proximo: string | null = null;
  for (const p of parcelas) {
    const v = centavos(p.valor);
    soma += v;
    if (p.data_pagamento) {
      pagas++;
      recebido += p.valor_pago == null ? v : centavos(p.valor_pago);
      continue;
    }
    aReceber += v;
    if (p.data_vencimento < hoje) emAtraso += v;
    if (!proximo || p.data_vencimento < proximo) proximo = p.data_vencimento;
  }
  return {
    qtd: parcelas.length,
    pagas,
    somaParcelas: soma / 100,
    recebido: recebido / 100,
    aReceber: aReceber / 100,
    emAtraso: emAtraso / 100,
    proximoVencimento: proximo,
    diferenca: (centavos(acordo.valor_total) - soma) / 100,
  };
}

/** Honorários do escritório: valor informado, senão percentual sobre o valor do acordo. */
export function honorariosDoAcordo(a: Pick<AcordoJudicial, "valor_total" | "honorarios_valor" | "honorarios_percentual">): number | null {
  if (a.honorarios_valor != null) return Number(a.honorarios_valor);
  if (a.honorarios_percentual != null) return Math.round(centavos(a.valor_total) * Number(a.honorarios_percentual) / 100) / 100;
  return null;
}

/** Acordo cancelado não entra nos totais nem na agenda. */
export const acordoContaNosTotais = (a: Pick<AcordoJudicial, "status">) => a.status !== "cancelado";

export const dataBR = (iso: string | null | undefined) => {
  const s = String(iso ?? "").slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s.split("-").reverse().join("/") : "—";
};
