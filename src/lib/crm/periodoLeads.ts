import { diaFortaleza, segundaDaSemana, somarDias } from "../../../supabase/functions/_shared/tarefas-painel-core";

/** Períodos do filtro "Leads de:" do CRM, sempre pelo dia de Fortaleza. */
export type PeriodoLeads = "dia" | "7dias" | "semana" | "mes";

export const PERIODOS_LEADS: ReadonlyArray<readonly [PeriodoLeads, string]> = [
  ["dia", "Hoje"],
  ["7dias", "Últimos 7 dias"],
  ["semana", "Esta semana"],
  ["mes", "Este mês"],
];

export function isPeriodoLeads(v: string | null): v is PeriodoLeads {
  return !!v && PERIODOS_LEADS.some(([p]) => p === v);
}

/** Dia (AAAA-MM-DD) em Fortaleza — helper compartilhado (sem nova implementação de fuso aqui). */
const fmt = (d: Date) => diaFortaleza(d);

/** Primeiro dia (AAAA-MM-DD, Fortaleza) incluído no período; o último é sempre hoje. */
export function inicioPeriodo(periodo: PeriodoLeads, agora: Date = new Date()): string {
  const hoje = fmt(agora);
  if (periodo === "dia") return hoje;
  if (periodo === "mes") return hoje.slice(0, 8) + "01";
  if (periodo === "7dias") return somarDias(hoje, -6); // hoje + 6 dias anteriores
  return segundaDaSemana(hoje); // segunda-feira
}

export function leadNoPeriodo(createdAt: string | null | undefined, periodo: PeriodoLeads, agora: Date = new Date()): boolean {
  if (!createdAt) return false;
  const dia = fmt(new Date(createdAt));
  return dia >= inicioPeriodo(periodo, agora) && dia <= fmt(agora);
}
