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

const fmt = (d: Date) => d.toLocaleDateString("sv-SE", { timeZone: "America/Fortaleza" });

/** Primeiro dia (AAAA-MM-DD, Fortaleza) incluído no período; o último é sempre hoje. */
export function inicioPeriodo(periodo: PeriodoLeads, agora: Date = new Date()): string {
  const hoje = fmt(agora);
  if (periodo === "dia") return hoje;
  if (periodo === "mes") return hoje.slice(0, 8) + "01";
  const [y, m, d] = hoje.split("-").map(Number);
  const base = new Date(Date.UTC(y, m - 1, d));
  if (periodo === "7dias") base.setUTCDate(base.getUTCDate() - 6); // hoje + 6 dias anteriores
  else base.setUTCDate(base.getUTCDate() - ((base.getUTCDay() + 6) % 7)); // segunda-feira
  const dois = (n: number) => String(n).padStart(2, "0");
  return `${base.getUTCFullYear()}-${dois(base.getUTCMonth() + 1)}-${dois(base.getUTCDate())}`;
}

export function leadNoPeriodo(createdAt: string | null | undefined, periodo: PeriodoLeads, agora: Date = new Date()): boolean {
  if (!createdAt) return false;
  const dia = fmt(new Date(createdAt));
  return dia >= inicioPeriodo(periodo, agora) && dia <= fmt(agora);
}
