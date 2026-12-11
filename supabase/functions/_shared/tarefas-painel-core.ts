/**
 * Regras puras do Painel de Tarefas, dos avisos por WhatsApp e da análise por IA.
 * Usado no navegador (aba Painel) e nas funções `tarefas-avisos` / `analisar-tarefas`,
 * para os três mostrarem exatamente os mesmos números.
 *
 * Datas são sempre "dias" ISO (AAAA-MM-DD) no fuso America/Fortaleza.
 */

export const FUSO = "America/Fortaleza";

export interface TarefaPainel {
  id: string;
  advbox_task_id?: string | null;
  task?: string | null;
  comments?: string | null;
  customers_display?: string | null;
  process_number?: string | null;
  responsible?: string | null;
  responsible_user_ids?: number[] | null;
  date_deadline?: string | null;
  status?: string | null;
  concluida_em?: string | null;
  primeira_vez_vista_em?: string | null;
  alterado_em?: string | null;
  created_at_advbox?: string | null;
  created_at?: string | null;
}

export interface ColaboradorPainel {
  id: string;
  nome: string | null;
  advbox_user_id: number | null;
  whatsapp?: string | null;
  intranet_user_id?: string | null;
}

// ─────────── datas ───────────

/** Dia (AAAA-MM-DD) de um instante no fuso de Fortaleza. */
export function diaFortaleza(instante: Date | string | number = new Date()): string {
  const d = instante instanceof Date ? instante : new Date(instante);
  return d.toLocaleDateString("sv-SE", { timeZone: FUSO });
}

/** Hora (HH:MM) de um instante em Fortaleza. */
export function horaFortaleza(instante: Date = new Date()): string {
  return instante.toLocaleTimeString("pt-BR", { timeZone: FUSO, hour: "2-digit", minute: "2-digit", hour12: false });
}

/** Prazo do ADVBox ("2026-12-11", "2026-12-11 00:00:00"…) → dia, sem mudar de fuso. */
export function diaDoPrazo(v: unknown): string | null {
  const m = String(v ?? "").trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[1]}-${m[2]}-${m[3]}` : null;
}

export function somarDias(dia: string, n: number): string {
  const d = new Date(`${dia}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function diferencaDias(de: string, ate: string): number {
  return Math.round((Date.parse(`${ate}T12:00:00Z`) - Date.parse(`${de}T12:00:00Z`)) / 86_400_000);
}

/** 0 = domingo … 6 = sábado. */
export function diaDaSemana(dia: string): number {
  return new Date(`${dia}T12:00:00Z`).getUTCDay();
}

/** Segunda-feira da semana do dia. */
export function segundaDaSemana(dia: string): string {
  const dow = diaDaSemana(dia);
  return somarDias(dia, dow === 0 ? -6 : 1 - dow);
}

export type TipoPeriodo = "semana" | "proxima" | "mes" | "personalizado";
export interface Periodo { de: string; ate: string }

export function periodoDe(tipo: TipoPeriodo, hoje: string, de?: string, ate?: string): Periodo {
  if (tipo === "proxima") {
    const seg = somarDias(segundaDaSemana(hoje), 7);
    return { de: seg, ate: somarDias(seg, 6) };
  }
  if (tipo === "mes") {
    const ini = `${hoje.slice(0, 7)}-01`;
    const prox = new Date(`${ini}T12:00:00Z`);
    prox.setUTCMonth(prox.getUTCMonth() + 1);
    return { de: ini, ate: somarDias(prox.toISOString().slice(0, 10), -1) };
  }
  if (tipo === "personalizado" && de && ate) return de <= ate ? { de, ate } : { de: ate, ate: de };
  const seg = segundaDaSemana(hoje);
  return { de: seg, ate: somarDias(seg, 6) };
}

export function ehDiaUtil(dia: string, feriados: Iterable<string> = []): boolean {
  const dow = diaDaSemana(dia);
  if (dow === 0 || dow === 6) return false;
  for (const f of feriados) if (f === dia) return false;
  return true;
}

// ─────────── tarefas ───────────

export const normalizar = (v: unknown) =>
  String(v ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

export const estaConcluida = (t: TarefaPainel) => t.status === "completed";

/** Tipo da tarefa = título (o ADVBox usa o tipo como título: "COMENTÁRIO", "PRAZO"…). */
export function tipoIgnorado(t: TarefaPainel, ignorados: string[]): boolean {
  const titulo = normalizar(t.task);
  if (!titulo) return false;
  return ignorados.some((i) => {
    const n = normalizar(i);
    return !!n && (titulo === n || titulo.startsWith(`${n} `) || titulo.startsWith(`${n}:`) || titulo.startsWith(`${n} -`));
  });
}

/** Tarefa pertence ao colaborador: pelo ID do ADVBox; sem IDs, pelo nome exato. */
export function pertenceA(t: TarefaPainel, c: ColaboradorPainel): boolean {
  const ids = (t.responsible_user_ids ?? []).map(Number).filter((n) => n > 0);
  if (ids.length) return c.advbox_user_id != null && ids.includes(Number(c.advbox_user_id));
  const nome = normalizar(c.nome);
  return !!nome && String(t.responsible ?? "").split(/[,;/]+/).some((p) => normalizar(p) === nome);
}

export function situacao(t: TarefaPainel, hoje: string): "concluida" | "atrasada" | "hoje" | "futura" | "sem_prazo" {
  if (estaConcluida(t)) return "concluida";
  const p = diaDoPrazo(t.date_deadline);
  if (!p) return "sem_prazo";
  if (p < hoje) return "atrasada";
  if (p === hoje) return "hoje";
  return "futura";
}

export function diasDeAtraso(t: TarefaPainel, hoje: string): number {
  const p = diaDoPrazo(t.date_deadline);
  return p && p < hoje ? diferencaDias(p, hoje) : 0;
}

/** Dia em que a tarefa foi concluída (detectado pela sincronização). */
export function diaConclusao(t: TarefaPainel): string | null {
  return estaConcluida(t) && t.concluida_em ? diaFortaleza(t.concluida_em) : null;
}

/** Última mudança percebida (conteúdo, prazo, responsável ou status). */
export function ultimaMovimentacao(t: TarefaPainel): string | null {
  const v = t.alterado_em || t.primeira_vez_vista_em || t.created_at;
  return v ? diaFortaleza(v) : null;
}

export interface Kpis {
  atrasadas: number;
  venceHoje: number;
  proximos7: number;
  concluidasPeriodo: number;
  semPrazo: number;
  pendentes: number;
  /** concluídas no período ÷ (concluídas no período + pendentes com prazo até o fim do período) */
  taxaConclusao: number;
}

export function calcularKpis(tarefas: TarefaPainel[], hoje: string, periodo: Periodo): Kpis {
  let atrasadas = 0, venceHoje = 0, proximos7 = 0, concluidasPeriodo = 0, semPrazo = 0, pendentes = 0, devidas = 0;
  const lim7 = somarDias(hoje, 7);
  for (const t of tarefas) {
    if (estaConcluida(t)) {
      const d = diaConclusao(t);
      if (d && d >= periodo.de && d <= periodo.ate) concluidasPeriodo++;
      continue;
    }
    pendentes++;
    const p = diaDoPrazo(t.date_deadline);
    if (!p) { semPrazo++; continue; }
    if (p < hoje) atrasadas++;
    if (p === hoje) venceHoje++;
    if (p > hoje && p <= lim7) proximos7++;
    if (p <= periodo.ate) devidas++;
  }
  const base = concluidasPeriodo + devidas;
  return {
    atrasadas, venceHoje, proximos7, concluidasPeriodo, semPrazo, pendentes,
    taxaConclusao: base ? Math.round((concluidasPeriodo / base) * 100) : 100,
  };
}

export interface LinhaColaborador {
  colaborador: ColaboradorPainel;
  pendentes: number;
  atrasadas: number;
  venceHoje: number;
  proximaSemana: number;
  concluidasPeriodo: number;
  /** % das pendentes com prazo que não estão atrasadas */
  emDia: number;
}

export function porColaborador(
  tarefas: TarefaPainel[], colaboradores: ColaboradorPainel[], hoje: string, periodo: Periodo,
): LinhaColaborador[] {
  const proxSeg = somarDias(segundaDaSemana(hoje), 7);
  const proxSex = somarDias(proxSeg, 4);
  const linhas = colaboradores.map((c) => {
    let pendentes = 0, atrasadas = 0, venceHoje = 0, proximaSemana = 0, concluidasPeriodo = 0, comPrazo = 0;
    for (const t of tarefas) {
      if (!pertenceA(t, c)) continue;
      if (estaConcluida(t)) {
        const d = diaConclusao(t);
        if (d && d >= periodo.de && d <= periodo.ate) concluidasPeriodo++;
        continue;
      }
      pendentes++;
      const p = diaDoPrazo(t.date_deadline);
      if (!p) continue;
      comPrazo++;
      if (p < hoje) atrasadas++;
      if (p === hoje) venceHoje++;
      if (p >= proxSeg && p <= proxSex) proximaSemana++;
    }
    const emDia = comPrazo ? Math.round(((comPrazo - atrasadas) / comPrazo) * 100) : 100;
    return { colaborador: c, pendentes, atrasadas, venceHoje, proximaSemana, concluidasPeriodo, emDia };
  });
  return linhas.sort((a, b) =>
    b.atrasadas - a.atrasadas || b.pendentes - a.pendentes || String(a.colaborador.nome).localeCompare(String(b.colaborador.nome), "pt-BR"));
}

export function concluidasPorDia(tarefas: TarefaPainel[], hoje: string, dias = 28): Array<{ dia: string; concluidas: number }> {
  const ini = somarDias(hoje, -(dias - 1));
  const mapa = new Map<string, number>();
  for (let i = 0; i < dias; i++) mapa.set(somarDias(ini, i), 0);
  for (const t of tarefas) {
    const d = diaConclusao(t);
    if (d && mapa.has(d)) mapa.set(d, (mapa.get(d) ?? 0) + 1);
  }
  return [...mapa.entries()].map(([dia, concluidas]) => ({ dia, concluidas }));
}

/** Pendentes com prazo de segunda a sexta da PRÓXIMA semana, por dia. */
export function agendaProximaSemana(tarefas: TarefaPainel[], hoje: string): Array<{ dia: string; tarefas: TarefaPainel[] }> {
  const seg = somarDias(segundaDaSemana(hoje), 7);
  const dias = [0, 1, 2, 3, 4].map((i) => somarDias(seg, i));
  return dias.map((dia) => ({
    dia,
    tarefas: tarefas.filter((t) => !estaConcluida(t) && diaDoPrazo(t.date_deadline) === dia),
  }));
}

/** Pendentes sem nenhuma mudança percebida há mais de `dias` dias (mais paradas primeiro). */
export function paradas(tarefas: TarefaPainel[], hoje: string, dias = 15): Array<{ tarefa: TarefaPainel; diasParada: number }> {
  const out: Array<{ tarefa: TarefaPainel; diasParada: number }> = [];
  for (const t of tarefas) {
    if (estaConcluida(t)) continue;
    const u = ultimaMovimentacao(t);
    if (!u) continue;
    const n = diferencaDias(u, hoje);
    if (n > dias) out.push({ tarefa: t, diasParada: n });
  }
  return out.sort((a, b) => b.diasParada - a.diasParada);
}

// ─────────── mensagens de WhatsApp ───────────

export const LIMITE_TAREFAS_MSG = 10;

export function fmtDia(dia: string | null): string {
  if (!dia) return "sem prazo";
  const [a, m, d] = dia.split("-");
  return `${d}/${m}/${a}`;
}

const NOMES_DIA = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
export const nomeDoDia = (dia: string) => NOMES_DIA[diaDaSemana(dia)];

export function primeiroNome(nome: string | null | undefined): string {
  const p = String(nome ?? "").trim().split(/\s+/)[0] || "";
  return p ? p.charAt(0).toUpperCase() + p.slice(1).toLowerCase() : "";
}

function linhaTarefa(t: TarefaPainel, extra = ""): string {
  const titulo = String(t.task ?? "").trim() || "Tarefa";
  const cliente = String(t.customers_display ?? "").split(",")[0].trim();
  const proc = String(t.process_number ?? "").trim();
  return `• ${titulo}${cliente ? ` – ${cliente}` : ""}${proc ? ` (${proc})` : ""}${extra}`;
}

/** Lista com no máximo 10 tarefas + "e mais X, veja na intranet". */
export function listaLimitada(itens: string[], link: string, limite = LIMITE_TAREFAS_MSG): string {
  if (itens.length <= limite) return itens.join("\n");
  return `${itens.slice(0, limite).join("\n")}\n…e mais ${itens.length - limite}, veja na intranet: ${link}`;
}

export interface DadosManha {
  nome: string;
  hoje: string;
  atrasadas: TarefaPainel[];
  venceHoje: TarefaPainel[];
  /** só na segunda-feira */
  semana?: { porDia: Array<{ dia: string; tarefas: TarefaPainel[] }>; concluidasSemanaAnterior: number } | null;
  resumoIa?: string | null;
  link: string;
}

/** Mensagem das 8h: resumo da IA + (segunda) resumo semanal + atrasadas + vence hoje. Vazia se nada a dizer. */
export function mensagemManha(d: DadosManha): string {
  const partes: string[] = [];
  const temSemana = !!d.semana && d.semana.porDia.some((x) => x.tarefas.length > 0);
  if (!d.atrasadas.length && !d.venceHoje.length && !temSemana) return "";
  partes.push(`Bom dia, ${primeiroNome(d.nome)}!`);
  if (d.resumoIa) partes.push(d.resumoIa.split("\n").slice(0, 3).join("\n"));
  if (d.semana && temSemana) {
    const linhas: string[] = [];
    for (const x of d.semana.porDia) {
      if (!x.tarefas.length) continue;
      linhas.push(`*${nomeDoDia(x.dia)} ${fmtDia(x.dia).slice(0, 5)}* – ${x.tarefas.length} tarefa(s)`);
    }
    partes.push(`📅 *Sua semana*\n${linhas.join("\n")}\nConcluídas na semana passada: ${d.semana.concluidasSemanaAnterior}`);
  }
  if (d.atrasadas.length) {
    const itens = [...d.atrasadas]
      .sort((a, b) => diasDeAtraso(b, d.hoje) - diasDeAtraso(a, d.hoje))
      .map((t) => linhaTarefa(t, ` – ${diasDeAtraso(t, d.hoje)} dia(s) de atraso`));
    partes.push(`⚠️ *Atenção: ${d.atrasadas.length} tarefa(s) atrasada(s)*\n${listaLimitada(itens, d.link)}`);
  }
  if (d.venceHoje.length) {
    partes.push(`🔔 *${d.venceHoje.length} tarefa(s) vencem HOJE:*\n${listaLimitada(d.venceHoje.map((t) => linhaTarefa(t)), d.link)}`);
  }
  return partes.join("\n\n");
}

/** `rotulo`: "AMANHÃ" ou, na sexta/véspera de feriado, "até segunda 14/12". */
export function mensagemVenceAmanha(nome: string, tarefas: TarefaPainel[], link: string, rotulo = "AMANHÃ"): string {
  if (!tarefas.length) return "";
  const itens = tarefas.map((t) => linhaTarefa(t, rotulo === "AMANHÃ" ? "" : ` – ${fmtDia(diaDoPrazo(t.date_deadline)).slice(0, 5)}`));
  return `${primeiroNome(nome)}, você tem ${tarefas.length} tarefa(s) que vencem ${rotulo}:\n${listaLimitada(itens, link)}`;
}

/** Próximo dia útil depois de `dia`. */
export function proximoDiaUtil(dia: string, feriados: Iterable<string> = []): string {
  const lista = [...feriados];
  let d = somarDias(dia, 1);
  for (let i = 0; i < 15 && !ehDiaUtil(d, lista); i++) d = somarDias(d, 1);
  return d;
}

export function mensagemNovas(nome: string, tarefas: TarefaPainel[], link: string): string {
  if (!tarefas.length) return "";
  if (tarefas.length === 1) {
    const t = tarefas[0];
    const cliente = String(t.customers_display ?? "").split(",")[0].trim();
    return `Olá ${primeiroNome(nome)}, você tem uma nova tarefa: ${String(t.task ?? "").trim() || "Tarefa"}` +
      `${cliente ? ` – cliente ${cliente}` : ""}. Prazo: ${fmtDia(diaDoPrazo(t.date_deadline))}.`;
  }
  const itens = tarefas.map((t) => linhaTarefa(t, ` – prazo ${fmtDia(diaDoPrazo(t.date_deadline))}`));
  return `Olá ${primeiroNome(nome)}, você tem ${tarefas.length} novas tarefas:\n${listaLimitada(itens, link)}`;
}

export function mensagemGestor(linhas: LinhaColaborador[], hoje: string, periodo: Periodo, link: string): string {
  const total = linhas.reduce((s, l) => ({
    pend: s.pend + l.pendentes, atr: s.atr + l.atrasadas, conc: s.conc + l.concluidasPeriodo,
  }), { pend: 0, atr: 0, conc: 0 });
  const ranking = [...linhas]
    .filter((l) => l.pendentes + l.concluidasPeriodo > 0)
    .sort((a, b) => b.concluidasPeriodo - a.concluidasPeriodo || a.atrasadas - b.atrasadas)
    .map((l, i) => `${i + 1}. ${l.colaborador.nome} – ${l.concluidasPeriodo} concluída(s), ${l.atrasadas} atrasada(s), ${l.emDia}% em dia`);
  const atrasos = linhas.filter((l) => l.atrasadas > 0).map((l) => `• ${l.colaborador.nome}: ${l.atrasadas}`);
  return [
    `📊 *Relatório semanal de tarefas* (${fmtDia(periodo.de).slice(0, 5)} a ${fmtDia(periodo.ate).slice(0, 5)})`,
    `Concluídas na semana: *${total.conc}* · Pendentes: *${total.pend}* · Atrasadas: *${total.atr}*`,
    ranking.length ? `🏆 *Ranking da equipe*\n${listaLimitada(ranking, link, 15)}` : "",
    atrasos.length ? `⚠️ *Atrasadas por pessoa*\n${atrasos.join("\n")}` : "✅ Nenhuma tarefa atrasada.",
    `Detalhes: ${link}`,
  ].filter(Boolean).join("\n\n");
}

// ─────────── agendamento ───────────

const minutos = (hhmm: string) => {
  const m = String(hhmm).match(/^(\d{1,2}):(\d{2})/);
  return m ? Number(m[1]) * 60 + Number(m[2]) : NaN;
};

/** O horário configurado já chegou e ainda está na janela (padrão 3 h) para recuperar uma execução perdida. */
export function horarioDevido(agoraHHMM: string, alvoHHMM: string, janelaMin = 180): boolean {
  const a = minutos(agoraHHMM), alvo = minutos(alvoHHMM);
  if (Number.isNaN(a) || Number.isNaN(alvo)) return false;
  return a >= alvo && a < alvo + janelaMin;
}
