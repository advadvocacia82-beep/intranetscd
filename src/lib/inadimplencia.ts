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

export const hojeFortaleza = (): string =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Fortaleza" }).format(new Date());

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
