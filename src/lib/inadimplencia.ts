/**
 * Inadimplência — definição ÚNICA usada pelo Painel Financeiro e pelo menu Inadimplência.
 *
 * Inadimplente = receita EM ABERTO cujo vencimento JÁ PASSOU (antes de hoje, fuso de Fortaleza).
 *  - título que ainda vai vencer NÃO é inadimplência (é "a receber");
 *  - pago, cancelado, excluído/estornado no Asaas ou cobrança substituída por outra NÃO entram
 *    (isso é resolvido na montagem de `UnifiedTx`: status "cancelado"/"recebido");
 *  - sem data de vencimento não dá para afirmar atraso, então não entra.
 */
import type { UnifiedTx } from "@/lib/unified-transacoes";

// Formatador criado UMA vez: criar um novo a cada chamada custava ~44µs e é chamado por linha (100 mil linhas = 4,4 s).
const FMT_FORTALEZA = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Fortaleza" });
export const hojeFortaleza = (): string => FMT_FORTALEZA.format(new Date());

export function isInadimplente(t: Pick<UnifiedTx, "tipo" | "status" | "data_vencimento" | "data_pagamento">, hoje: string): boolean {
  if (t.tipo !== "receita") return false;
  if (t.status !== "pendente" && t.status !== "atrasado") return false;
  if (t.data_pagamento) return false;
  const venc = String(t.data_vencimento ?? "").slice(0, 10);
  return !!venc && venc < hoje;
}

/** Dias de atraso (inteiro, >= 0) entre o vencimento e hoje, ambos YYYY-MM-DD. */
export function diasDeAtraso(vencimento: string | null | undefined, hoje: string): number {
  const v = String(vencimento ?? "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return 0;
  const ms = Date.UTC(+hoje.slice(0, 4), +hoje.slice(5, 7) - 1, +hoje.slice(8, 10)) -
    Date.UTC(+v.slice(0, 4), +v.slice(5, 7) - 1, +v.slice(8, 10));
  return Math.max(0, Math.round(ms / 86400000));
}

export function totalInadimplencia(
  txs: Array<Pick<UnifiedTx, "tipo" | "status" | "data_vencimento" | "data_pagamento" | "valor">>,
  hoje: string,
): { valor: number; qtd: number } {
  let valor = 0, qtd = 0;
  for (const t of txs) {
    if (!isInadimplente(t, hoje)) continue;
    valor += Number(t.valor || 0);
    qtd += 1;
  }
  return { valor: Math.round(valor * 100) / 100, qtd };
}

/** Status do Asaas que significam PAGO (inclui baixa manual e recebida após negativação). */
export const ASAAS_PAGOS = ["RECEIVED", "CONFIRMED", "RECEIVED_IN_CASH", "DUNNING_RECEIVED"];
/** Status do Asaas que NÃO são dívida nem receita: excluída, estornada, cancelada, reprovada, chargeback. */
export const ASAAS_MORTOS = [
  "DELETED", "REFUNDED", "REFUND_REQUESTED", "REFUND_IN_PROGRESS", "CANCELED", "CANCELLED", "REPROVED",
  "CHARGEBACK", "CHARGEBACK_REQUESTED", "CHARGEBACK_DISPUTE", "AWAITING_CHARGEBACK_REVERSAL",
];

export type ClasseCobranca = "paga" | "atrasada" | "pendente" | "morta";

/**
 * Classifica uma cobrança do Asaas pela data (não pelo status gravado, que pode estar defasado):
 * em aberto com vencimento anterior a hoje (Fortaleza) é ATRASADA, mesmo que o status ainda diga PENDING.
 */
export function classificarCobrancaAsaas(status: string | null | undefined, vencimento: string | null | undefined, hoje: string): ClasseCobranca {
  const s = String(status ?? "").toUpperCase();
  if (ASAAS_PAGOS.includes(s)) return "paga";
  if (ASAAS_MORTOS.includes(s)) return "morta";
  const v = String(vencimento ?? "").slice(0, 10);
  return v && v < hoje ? "atrasada" : "pendente";
}
