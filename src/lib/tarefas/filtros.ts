import { differenceInCalendarDays } from "date-fns";

export type FiltroData = "all" | "today" | "tomorrow" | "next3" | "next7" | "overdue" | "no_deadline" | "custom";
export type FiltroStatus = "all" | "pending" | "completed" | "overdue";
export type FiltroOrigem = "all" | "advbox" | "interna";

export interface TarefaFiltravel {
  task: string;
  customer: string;
  process: string;
  responsible: string;
  deadline: Date | null;
  status: string;          // "pending" | "completed"
  origem: "advbox" | "interna";
}

export interface Filtros {
  data: FiltroData;
  de?: string;   // yyyy-MM-dd (período personalizado)
  ate?: string;
  status: FiltroStatus;
  processo: string;
  cliente: string;
  origem: FiltroOrigem;
  busca: string;
}

export const FILTROS_PADRAO: Filtros = { data: "all", status: "all", processo: "", cliente: "", origem: "all", busca: "", de: "", ate: "" };

export const normTexto = (v: string) =>
  (v || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
const digitos = (v: string) => (v || "").replace(/\D/g, "");

/** Atrasada = pendente com prazo antes de hoje. */
export function estaAtrasada(t: Pick<TarefaFiltravel, "deadline" | "status">, hoje: Date): boolean {
  return t.status !== "completed" && !!t.deadline && differenceInCalendarDays(t.deadline, hoje) < 0;
}

function passaData(t: TarefaFiltravel, f: Filtros, hoje: Date): boolean {
  if (f.data === "all") return true;
  if (f.data === "no_deadline") return !t.deadline;
  if (f.data === "overdue") return estaAtrasada(t, hoje);
  if (!t.deadline) return false;
  const diff = differenceInCalendarDays(t.deadline, hoje);
  if (f.data === "today") return diff === 0;
  if (f.data === "tomorrow") return diff === 1;
  if (f.data === "next3") return diff >= 2 && diff <= 4; // os 3 dias depois de amanhã (mesmo bloco de Minhas Tarefas)
  if (f.data === "next7") return diff >= 0 && diff <= 7;
  // custom: limites inclusivos, comparando só o dia
  const dia = `${t.deadline.getFullYear()}-${String(t.deadline.getMonth() + 1).padStart(2, "0")}-${String(t.deadline.getDate()).padStart(2, "0")}`;
  if (f.de && dia < f.de) return false;
  if (f.ate && dia > f.ate) return false;
  return true;
}

function passaStatus(t: TarefaFiltravel, f: Filtros, hoje: Date): boolean {
  if (f.status === "all") return true;
  if (f.status === "completed") return t.status === "completed";
  if (f.status === "pending") return t.status !== "completed";
  return estaAtrasada(t, hoje);
}

/** Processo: número (ignora pontuação) ou nome das partes (cliente). */
function passaProcesso(t: TarefaFiltravel, q: string): boolean {
  if (!q.trim()) return true;
  const d = digitos(q);
  if (d.length >= 4 && digitos(t.process).includes(d)) return true;
  const n = normTexto(q);
  return normTexto(t.process).includes(n) || normTexto(t.customer).includes(n);
}

/** Aplica os filtros (exceto responsável, tratado pela tela). `ignorar` exclui dimensões, para os indicadores. */
export function aplicarFiltros<T extends TarefaFiltravel>(
  tarefas: T[], f: Filtros, hoje = new Date(), ignorar: { data?: boolean; status?: boolean } = {},
): T[] {
  const cli = normTexto(f.cliente);
  const busca = normTexto(f.busca);
  return tarefas.filter((t) => {
    if (f.origem !== "all" && t.origem !== f.origem) return false;
    if (!ignorar.data && !passaData(t, f, hoje)) return false;
    if (!ignorar.status && !passaStatus(t, f, hoje)) return false;
    if (!passaProcesso(t, f.processo)) return false;
    if (cli && !normTexto(t.customer).includes(cli)) return false;
    if (busca && !normTexto([t.task, t.customer, t.process, t.responsible].join(" ")).includes(busca)) return false;
    return true;
  });
}

export function contarIndicadores(tarefas: TarefaFiltravel[], hoje = new Date()) {
  let pendentes = 0, atrasadas = 0, hojeN = 0, prox7 = 0, semPrazo = 0;
  for (const t of tarefas) {
    const aberta = t.status !== "completed";
    if (aberta) pendentes++;
    if (estaAtrasada(t, hoje)) atrasadas++;
    if (!t.deadline) { semPrazo++; continue; }
    const d = differenceInCalendarDays(t.deadline, hoje);
    if (d === 0) hojeN++;
    if (d >= 0 && d <= 7) prox7++;
  }
  return { total: tarefas.length, pendentes, atrasadas, hoje: hojeN, prox7, semPrazo };
}

export const filtrosAtivos = (f: Filtros, responsaveis: number) =>
  (f.data !== "all" ? 1 : 0) + (f.status !== "all" ? 1 : 0) + (f.origem !== "all" ? 1 : 0)
  + (f.processo.trim() ? 1 : 0) + (f.cliente.trim() ? 1 : 0) + (f.busca.trim() ? 1 : 0) + (responsaveis > 0 ? 1 : 0);
