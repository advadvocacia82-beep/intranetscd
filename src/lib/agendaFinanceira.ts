// Agenda do Financeiro: junta, só para LEITURA, o que vence em cada dia —
// parcelas de acordos judiciais + lançamentos em aberto da fonte única (useUnifiedTransacoes).
import type { UnifiedTx } from "@/lib/unified-transacoes";
import { acordoContaNosTotais, situacaoParcela, type AcordoJudicial, type ParcelaAcordo } from "@/lib/acordosJudiciais";

export type TipoEvento = "acordo" | "receber" | "boleto" | "pagar";

export interface EventoAgenda {
  id: string;
  tipo: TipoEvento;
  data: string; // YYYY-MM-DD
  titulo: string;
  detalhe: string;
  valor: number;
  atrasado: boolean;
  pago: boolean;
  link: string;
}

export const TIPO_EVENTO: Record<TipoEvento, { label: string; cor: string; ponto: string }> = {
  acordo: { label: "Acordos judiciais", cor: "bg-violet-100 text-violet-800 dark:bg-violet-950/50 dark:text-violet-300", ponto: "bg-violet-500" },
  receber: { label: "A receber", cor: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300", ponto: "bg-emerald-500" },
  boleto: { label: "Boletos (Asaas)", cor: "bg-sky-100 text-sky-800 dark:bg-sky-950/50 dark:text-sky-300", ponto: "bg-sky-500" },
  pagar: { label: "A pagar", cor: "bg-rose-100 text-rose-800 dark:bg-rose-950/50 dark:text-rose-300", ponto: "bg-rose-500" },
};

/** Parcelas de acordos (acordo cancelado fica fora). Parcela paga aparece marcada, na data do vencimento. */
export function eventosDeAcordos(acordos: AcordoJudicial[], parcelas: ParcelaAcordo[], hoje: string): EventoAgenda[] {
  const porId = new Map(acordos.filter(acordoContaNosTotais).map((a) => [a.id, a]));
  const qtd = new Map<string, number>();
  for (const p of parcelas) qtd.set(p.acordo_id, (qtd.get(p.acordo_id) ?? 0) + 1);
  const out: EventoAgenda[] = [];
  for (const p of parcelas) {
    const a = porId.get(p.acordo_id);
    if (!a) continue;
    const sit = situacaoParcela(p, hoje);
    out.push({
      id: `acordo:${p.id}`,
      tipo: "acordo",
      data: p.data_vencimento,
      titulo: a.cliente_nome,
      detalhe: [`Parcela ${p.numero}/${qtd.get(p.acordo_id)}`, a.parte_contraria && `de ${a.parte_contraria}`, a.numero_processo].filter(Boolean).join(" • "),
      valor: p.valor,
      atrasado: sit === "atrasada",
      pago: sit === "paga",
      link: `/financeiro/acordos-judiciais?acordo=${a.id}`,
    });
  }
  return out;
}

/** Lançamentos EM ABERTO (pendente/atrasado) com vencimento: a receber, boleto Asaas ou a pagar. */
export function eventosDeLancamentos(unified: UnifiedTx[], hoje: string): EventoAgenda[] {
  const out: EventoAgenda[] = [];
  for (const t of unified) {
    if (t.status !== "pendente" && t.status !== "atrasado") continue;
    const data = String(t.data_vencimento || "").slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) continue;
    const tipo: TipoEvento = t.tipo === "despesa" ? "pagar" : t.asaas_charge_id ? "boleto" : "receber";
    out.push({
      id: `lanc:${t.id}`,
      tipo,
      data,
      // Despesa não tem cliente: o que identifica a conta é a descrição (ex.: "Aluguel do escritório").
      titulo: t.tipo === "despesa" ? t.descricao || t.categoria || "Despesa" : t.cliente_nome || "Sem cliente",
      detalhe: (t.tipo === "despesa" ? t.categoria : t.descricao || t.categoria) || "",
      valor: Number(t.valor) || 0,
      atrasado: data < hoje,
      pago: false,
      link: "/financeiro/transacoes",
    });
  }
  return out;
}

/** Semanas (domingo a sábado) que cobrem o mês `YYYY-MM`; dias fora do mês vêm como null. */
export function gradeDoMes(mes: string): (string | null)[][] {
  const [ano, m] = mes.split("-").map(Number);
  const primeiro = new Date(Date.UTC(ano, m - 1, 1)).getUTCDay();
  const dias = new Date(Date.UTC(ano, m, 0)).getUTCDate();
  const celulas: (string | null)[] = Array.from({ length: primeiro }, () => null);
  for (let d = 1; d <= dias; d++) celulas.push(`${mes}-${String(d).padStart(2, "0")}`);
  while (celulas.length % 7) celulas.push(null);
  const semanas: (string | null)[][] = [];
  for (let i = 0; i < celulas.length; i += 7) semanas.push(celulas.slice(i, i + 7));
  return semanas;
}

export function mesVizinho(mes: string, delta: number): string {
  const [ano, m] = mes.split("-").map(Number);
  const total = ano * 12 + (m - 1) + delta;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, "0")}`;
}
