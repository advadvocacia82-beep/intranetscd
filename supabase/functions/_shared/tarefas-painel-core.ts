/**
 * Regras puras do Painel de Tarefas, dos avisos por WhatsApp e da análise por IA.
 * Usado no navegador (aba Painel) e nas funções `tarefas-avisos` / `tarefas-assistente`,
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
  local?: string | null;
  author?: string | null;
  lawsuit_id?: number | null;
  /** Responsáveis como vieram do ADVBox: cada um com a própria data de conclusão. */
  responsaveis?: ResponsavelTarefa[] | null;
  /** Como a conclusão foi percebida: "advbox" (data real) ou "ausente" (sumiu da lista: concluída ou excluída). */
  conclusao_origem?: string | null;
}

export interface ResponsavelTarefa {
  user_id: number;
  name?: string | null;
  /** null = aberta para esta pessoa; "AAAA-MM-DD HH:mm:ss" = concluída por ela. */
  completed?: string | null;
  urgent?: number | boolean | null;
  important?: number | boolean | null;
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

export type TipoPeriodo = "hoje" | "semana" | "semana_passada" | "proxima" | "mes" | "personalizado";
export interface Periodo { de: string; ate: string }

export function periodoDe(tipo: TipoPeriodo, hoje: string, de?: string, ate?: string): Periodo {
  if (tipo === "hoje") return { de: hoje, ate: hoje };
  if (tipo === "semana_passada") {
    const seg = somarDias(segundaDaSemana(hoje), -7);
    return { de: seg, ate: somarDias(seg, 6) };
  }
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

/**
 * O ADVBox grava comentários e alertas como "tarefas". Aqui eles são separados pelo tipo
 * (o título da tarefa no ADVBox É o tipo: "COMENTÁRIO", "ALERTA DE TAREFA EXCLUÍDA", "PRAZO"…):
 *  - tarefa     → conta nos indicadores;
 *  - comentario → vai para "Comentários e menções" (não respondido);
 *  - alerta     → aviso de tarefa excluída: não aparece nas listas, só fica guardado.
 * Esta é a ÚNICA regra de classificação (tela, avisos, IA e sincronização usam esta função).
 */
export type CategoriaTarefa = "tarefa" | "comentario" | "alerta";

export function categoriaDe(t: Pick<TarefaPainel, "task">): CategoriaTarefa {
  const n = normalizar(t.task);
  if (!n) return "tarefa";
  if (n.startsWith("alerta de tarefa") || (n.startsWith("alerta") && n.includes("excluid"))) return "alerta";
  if (n.startsWith("comentario") || n.startsWith("mencao")) return "comentario";
  return "tarefa";
}

export const ehTarefaReal = (t: Pick<TarefaPainel, "task">) => categoriaDe(t) === "tarefa";

/** Horário do ADVBox ("AAAA-MM-DD HH:mm:ss", horário de Brasília = Fortaleza) → instante ISO. */
export function instanteAdvbox(v: unknown): string | null {
  const m = String(v ?? "").trim().match(/^(\d{4}-\d{2}-\d{2})(?:[ T](\d{2}:\d{2})(:\d{2})?)?/);
  if (!m) return null;
  return `${m[1]}T${m[2] ?? "12:00"}${m[3] ?? ":00"}-03:00`;
}

/** Conclusão vinda do ADVBox: só quando TODOS os responsáveis concluíram; a data é a da última conclusão. */
export function conclusaoAdvbox(users: ResponsavelTarefa[] | null | undefined): string | null {
  const lista = Array.isArray(users) ? users : [];
  if (!lista.length || !lista.every((u) => !!u?.completed)) return null;
  const datas = lista.map((u) => instanteAdvbox(u.completed)).filter(Boolean) as string[];
  return datas.sort().pop() ?? null;
}

/**
 * A tarefa como o colaborador a enxerga: se ELE já concluiu a parte dele (mesmo que outro
 * responsável ainda não), para ele a tarefa está concluída na data em que ele concluiu.
 */
export function visaoDe(t: TarefaPainel, c: ColaboradorPainel): TarefaPainel {
  if (estaConcluida(t) || c.advbox_user_id == null) return t;
  const eu = (t.responsaveis ?? []).find((u) => Number(u?.user_id) === Number(c.advbox_user_id));
  const quando = eu?.completed ? instanteAdvbox(eu.completed) : null;
  return quando ? { ...t, status: "completed", concluida_em: quando } : t;
}

/** Tarefas do colaborador (todas as categorias), já na visão dele. */
export function tarefasDe(tarefas: TarefaPainel[], c: ColaboradorPainel): TarefaPainel[] {
  const out: TarefaPainel[] = [];
  for (const t of tarefas) if (pertenceA(t, c)) out.push(visaoDe(t, c));
  return out;
}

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
    if (!ehTarefaReal(t)) continue;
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
    for (const t0 of tarefas) {
      if (!pertenceA(t0, c) || !ehTarefaReal(t0)) continue;
      const t = visaoDe(t0, c);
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
    if (!ehTarefaReal(t)) continue;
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
    tarefas: tarefas.filter((t) => ehTarefaReal(t) && !estaConcluida(t) && diaDoPrazo(t.date_deadline) === dia),
  }));
}

/** Pendentes sem nenhuma mudança percebida há mais de `dias` dias (mais paradas primeiro). */
export function paradas(tarefas: TarefaPainel[], hoje: string, dias = 15): Array<{ tarefa: TarefaPainel; diasParada: number }> {
  const out: Array<{ tarefa: TarefaPainel; diasParada: number }> = [];
  for (const t of tarefas) {
    if (estaConcluida(t) || !ehTarefaReal(t)) continue;
    const u = ultimaMovimentacao(t);
    if (!u) continue;
    const n = diferencaDias(u, hoje);
    if (n > dias) out.push({ tarefa: t, diasParada: n });
  }
  return out.sort((a, b) => b.diasParada - a.diasParada);
}

// ─────────── fonte única dos números (Minhas Tarefas, Painel, Agenda, menu, IA) ───────────

/**
 * Blocos de prazo, sem sobreposição:
 *  atrasadas · hoje · amanha · proximos3 (os 3 dias depois de amanhã) · semana (resto até domingo) · depois · sem_prazo
 */
export type BlocoPrazo = "atrasadas" | "hoje" | "amanha" | "proximos3" | "semana" | "depois" | "sem_prazo";
export const ORDEM_BLOCOS: BlocoPrazo[] = ["atrasadas", "hoje", "amanha", "proximos3", "semana", "depois", "sem_prazo"];

/** Bloco de uma tarefa pendente (null se concluída). */
export function blocoDe(t: TarefaPainel, hoje: string): BlocoPrazo | null {
  if (estaConcluida(t)) return null;
  const p = diaDoPrazo(t.date_deadline);
  if (!p) return "sem_prazo";
  if (p < hoje) return "atrasadas";
  if (p === hoje) return "hoje";
  if (p === somarDias(hoje, 1)) return "amanha";
  if (p <= somarDias(hoje, 4)) return "proximos3";
  if (p <= somarDias(segundaDaSemana(hoje), 6)) return "semana";
  return "depois";
}

/** Intervalo de datas do bloco "próximos 3 dias" (os 3 dias depois de amanhã). */
export const intervaloProximos3 = (hoje: string): Periodo => ({ de: somarDias(hoje, 2), ate: somarDias(hoje, 4) });

export type ContagemBlocos = Record<BlocoPrazo, number> & { pendentes: number };

const ordemPrazo = (a: TarefaPainel, b: TarefaPainel) =>
  (diaDoPrazo(a.date_deadline) ?? "9999").localeCompare(diaDoPrazo(b.date_deadline) ?? "9999")
  || String(a.task ?? "").localeCompare(String(b.task ?? ""), "pt-BR");

/** Separa as tarefas REAIS pendentes por bloco (cada lista em ordem de prazo). */
export function separarPorBloco(tarefas: TarefaPainel[], hoje: string): Record<BlocoPrazo, TarefaPainel[]> {
  const out: Record<BlocoPrazo, TarefaPainel[]> = {
    atrasadas: [], hoje: [], amanha: [], proximos3: [], semana: [], depois: [], sem_prazo: [],
  };
  for (const t of tarefas) {
    if (!ehTarefaReal(t)) continue;
    const b = blocoDe(t, hoje);
    if (b) out[b].push(t);
  }
  for (const b of ORDEM_BLOCOS) out[b].sort(ordemPrazo);
  return out;
}

/** A contagem que TODAS as telas mostram. */
export function contarBlocos(tarefas: TarefaPainel[], hoje: string): ContagemBlocos {
  const c: ContagemBlocos = { atrasadas: 0, hoje: 0, amanha: 0, proximos3: 0, semana: 0, depois: 0, sem_prazo: 0, pendentes: 0 };
  for (const t of tarefas) {
    if (!ehTarefaReal(t)) continue;
    const b = blocoDe(t, hoje);
    if (!b) continue;
    c[b]++;
    c.pendentes++;
  }
  return c;
}

/** Concluídas (tarefas reais) com data de conclusão dentro do período. */
export function concluidasNoPeriodo(tarefas: TarefaPainel[], periodo: Periodo): TarefaPainel[] {
  return tarefas.filter((t) => {
    if (!ehTarefaReal(t)) return false;
    const d = diaConclusao(t);
    return !!d && d >= periodo.de && d <= periodo.ate;
  });
}

/** concluídas no período ÷ (concluídas no período + pendentes com prazo até o fim do período). Só tarefas reais. */
export function taxaDeConclusao(tarefas: TarefaPainel[], periodo: Periodo): number {
  const feitas = concluidasNoPeriodo(tarefas, periodo).length;
  let devidas = 0;
  for (const t of tarefas) {
    if (!ehTarefaReal(t) || estaConcluida(t)) continue;
    const p = diaDoPrazo(t.date_deadline);
    if (p && p <= periodo.ate) devidas++;
  }
  const base = feitas + devidas;
  return base ? Math.round((feitas / base) * 100) : 100;
}

export interface NaoRespondido {
  tarefa: TarefaPainel;
  /** "mencao": comentário do ADVBox dirigido à pessoa e ainda aberto; "pergunta": tarefa com pergunta/pendência sem retorno. */
  motivo: "mencao" | "pergunta";
  horas: number;
}

const TEM_PERGUNTA = /\?|aguard|pendenc|retorn|favor (informar|responder|confirmar|verificar)|responder|confirmar/;

/**
 * "Não respondido":
 *  - comentário/menção do ADVBox que continua aberto para a pessoa há mais de `horas` horas;
 *  - tarefa real pendente cujo texto traz pergunta ou pendência e que está sem nenhuma mudança há mais de `horas` horas.
 */
export function naoRespondidos(tarefas: TarefaPainel[], agora: Date | number = new Date(), horas = 24): NaoRespondido[] {
  const ms = typeof agora === "number" ? agora : agora.getTime();
  const out: NaoRespondido[] = [];
  for (const t of tarefas) {
    if (estaConcluida(t)) continue;
    const cat = categoriaDe(t);
    if (cat === "alerta") continue;
    if (cat === "comentario") {
      const desde = Date.parse(instanteAdvbox(t.created_at_advbox) || String(t.primeira_vez_vista_em || t.created_at || ""));
      if (Number.isNaN(desde)) continue;
      const h = Math.floor((ms - desde) / 3_600_000);
      if (h >= horas) out.push({ tarefa: t, motivo: "mencao", horas: h });
      continue;
    }
    if (!TEM_PERGUNTA.test(normalizar(`${t.local ?? ""} ${t.comments ?? ""}`))) continue;
    const desde = Date.parse(String(t.alterado_em || t.primeira_vez_vista_em || t.created_at || ""));
    if (Number.isNaN(desde)) continue;
    const h = Math.floor((ms - desde) / 3_600_000);
    if (h >= horas) out.push({ tarefa: t, motivo: "pergunta", horas: h });
  }
  return out.sort((a, b) => b.horas - a.horas);
}

export interface Indicadores extends ContagemBlocos {
  concluidasPeriodo: number;
  taxaConclusao: number;
  comentariosSemResposta: number;
  perguntasSemRetorno: number;
  paradas15: number;
}

export function indicadores(tarefas: TarefaPainel[], hoje: string, periodo: Periodo, agora: Date | number = new Date()): Indicadores {
  const nr = naoRespondidos(tarefas, agora);
  return {
    ...contarBlocos(tarefas, hoje),
    concluidasPeriodo: concluidasNoPeriodo(tarefas, periodo).length,
    taxaConclusao: taxaDeConclusao(tarefas, periodo),
    comentariosSemResposta: nr.filter((x) => x.motivo === "mencao").length,
    perguntasSemRetorno: nr.filter((x) => x.motivo === "pergunta").length,
    paradas15: paradas(tarefas, hoje, 15).length,
  };
}

export type Semaforo = "verde" | "amarelo" | "vermelho";

export interface LinhaGestao extends Indicadores {
  colaborador: ColaboradorPainel;
  maiorAtraso: number;
  semaforo: Semaforo;
}

/** Vermelho: 3+ atrasadas ou algum atraso com mais de 7 dias. Amarelo: alguma atrasada ou 5+ vencendo hoje. */
export function semaforoDe(atrasadas: number, maiorAtraso: number, venceHoje: number): Semaforo {
  if (atrasadas >= 3 || maiorAtraso > 7) return "vermelho";
  if (atrasadas >= 1 || venceHoje >= 5) return "amarelo";
  return "verde";
}

/** Uma linha por colaborador, cada uma calculada com `indicadores` sobre as tarefas DELE (visão dele). */
export function linhasGestao(
  tarefas: TarefaPainel[], colaboradores: ColaboradorPainel[], hoje: string, periodo: Periodo, agora: Date | number = new Date(),
): LinhaGestao[] {
  return colaboradores.map((c) => {
    const minhas = tarefasDe(tarefas, c);
    const ind = indicadores(minhas, hoje, periodo, agora);
    let maiorAtraso = 0;
    for (const t of minhas) if (ehTarefaReal(t) && !estaConcluida(t)) maiorAtraso = Math.max(maiorAtraso, diasDeAtraso(t, hoje));
    return { ...ind, colaborador: c, maiorAtraso, semaforo: semaforoDe(ind.atrasadas, maiorAtraso, ind.hoje) };
  }).sort((a, b) =>
    b.atrasadas - a.atrasadas || b.hoje - a.hoje || b.pendentes - a.pendentes
    || String(a.colaborador.nome).localeCompare(String(b.colaborador.nome), "pt-BR"));
}

/** Tarefas reais pendentes com prazo em cada dia de uma semana (segunda a domingo). */
export function agendaDaSemana(tarefas: TarefaPainel[], segunda: string): Array<{ dia: string; tarefas: TarefaPainel[] }> {
  return [0, 1, 2, 3, 4, 5, 6].map((i) => {
    const dia = somarDias(segunda, i);
    return {
      dia,
      tarefas: tarefas.filter((t) => ehTarefaReal(t) && !estaConcluida(t) && diaDoPrazo(t.date_deadline) === dia).sort(ordemPrazo),
    };
  });
}

/** "faltam 3 dias", "vence hoje", "atrasada há 2 dias"… */
export function textoPrazo(t: TarefaPainel, hoje: string): string {
  const p = diaDoPrazo(t.date_deadline);
  if (!p) return "sem prazo";
  const n = diferencaDias(hoje, p);
  if (n === 0) return "vence hoje";
  if (n === 1) return "vence amanhã";
  if (n > 1) return `faltam ${n} dias`;
  return n === -1 ? "atrasada há 1 dia" : `atrasada há ${-n} dias`;
}

const PARTICULAS = new Set(["de", "da", "do", "das", "dos", "e"]);
/** "CLECIANA MARIA DA SILVA" → "Cleciana Maria" (cabe na tabela sem rolagem). */
export function nomeCurto(nome: string | null | undefined): string {
  const partes = String(nome ?? "").trim().split(/\s+/).filter((p) => p && !PARTICULAS.has(p.toLowerCase()));
  const cap = (p: string) => p.charAt(0).toUpperCase() + p.slice(1).toLowerCase();
  if (!partes.length) return "—";
  const titulo = /^(dr|dra|sr|sra)\.?$/i.test(partes[0]) ? `${cap(partes[0].replace(/\.$/, ""))}. ` : "";
  const resto = titulo ? partes.slice(1) : partes;
  return titulo + resto.slice(0, 2).map(cap).join(" ");
}

/** Endereço da tarefa no ADVBox. */
export const linkAdvbox = (t: Pick<TarefaPainel, "advbox_task_id">) =>
  t.advbox_task_id ? `https://app.advbox.com.br/tasks/${t.advbox_task_id}` : "https://app.advbox.com.br/tasks";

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
