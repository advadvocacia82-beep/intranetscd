/**
 * Assistente de Tarefas (IA) — parte pura: escolhe o que está na hora, monta os dados que vão
 * para a IA, detecta se algo mudou e transforma a resposta em conteúdo/tela/WhatsApp.
 *
 * Regra de ouro: as LISTAS de tarefas são montadas aqui, a partir do banco. A IA só escreve o
 * resumo, a ordem de prioridade (apontando o número da tarefa), os alertas e as sugestões.
 * Assim toda tarefa citada existe de verdade, e a IA nunca altera nada no ADVBox.
 */
import {
  type ColaboradorPainel, type LinhaGestao, type TarefaPainel, categoriaDe, concluidasNoPeriodo, contarBlocos,
  diaConclusao, diaDaSemana, diaDoPrazo, diasDeAtraso, ehDiaUtil, ehTarefaReal, estaConcluida, fmtDia, horarioDevido,
  indicadores, linhasGestao, naoRespondidos, nomeCurto, nomeDoDia, normalizar, paradas, periodoDe, pertenceA, primeiroNome,
  proximoDiaUtil, segundaDaSemana, separarPorBloco, somarDias, tarefasDe, textoPrazo,
} from "./tarefas-painel-core.ts";

export type TipoIa = "plano_dia" | "atualizacao" | "fechamento" | "semanal" | "analise";

export interface ConfigIa {
  automatico: boolean;
  modelo: string;
  limite_diario: number;
  hora_plano: string;
  hora_fechamento: string;
  hora_semanal: string;
  atualizacao_inicio: string;
  atualizacao_fim: string;
  atualizacao_intervalo_h: number;
  enviar_whatsapp: boolean;
  modo_teste: boolean;
  telefone_teste: string | null;
  enviar_plano: boolean;
  enviar_fechamento: boolean;
  enviar_semanal: boolean;
  enviar_gestao: boolean;
  telefone_gestao: string | null;
  link_intranet: string;
}

export interface ItemCitado {
  id: string;
  advbox_task_id: string | null;
  tarefa: string;
  cliente: string;
  processo: string;
  prazo: string | null;
  /** "atrasada há 3 dias", "vence hoje", "concluída em 10/12"… */
  nota: string;
  responsavel?: string;
}

export interface SecaoIa {
  titulo: string;
  cor?: "vermelho" | "amarelo" | "verde" | null;
  itens: ItemCitado[];
  /** quantos ficaram de fora da lista (a lista mostra só os primeiros) */
  mais: number;
}

export interface ConteudoIa {
  tipo: TipoIa;
  titulo: string;
  nome: string;
  data: string;
  hora: string;
  resumo: string;
  numeros: Record<string, number>;
  prioridades: Array<ItemCitado & { motivo: string }>;
  secoes: SecaoIa[];
  alertas: string[];
  sugestoes: string[];
  ranking?: Array<{ nome: string; concluidas: number; pendentes: number; atrasadas: number; hoje: number; semaforo: string }>;
}

// ─────────── agenda ───────────

export interface Tarefa15min { tipo: Exclude<TipoIa, "analise">; faixa: string }

/** Último dia útil da semana (sexta; se for feriado, o dia útil anterior). */
export function ultimoDiaUtilDaSemana(hoje: string, feriados: string[]): string {
  let d = somarDias(segundaDaSemana(hoje), 4);
  for (let i = 0; i < 5 && !ehDiaUtil(d, feriados); i++) d = somarDias(d, -1);
  return d;
}

const emMin = (hhmm: string) => { const [h, m] = hhmm.split(":").map(Number); return h * 60 + m; };

/** Horários das atualizações curtas do dia (ex.: 08:00, 10:00 … 16:00); o do fechamento não entra. */
export function faixasDeAtualizacao(cfg: Pick<ConfigIa, "atualizacao_inicio" | "atualizacao_fim" | "atualizacao_intervalo_h" | "hora_fechamento">): string[] {
  const out: string[] = [];
  const passo = Math.max(1, Number(cfg.atualizacao_intervalo_h) || 2) * 60;
  const fim = Math.min(emMin(cfg.atualizacao_fim), emMin(cfg.hora_fechamento) - 1);
  for (let m = emMin(cfg.atualizacao_inicio); m <= fim; m += passo) {
    out.push(`${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`);
  }
  return out;
}

/**
 * O que o assistente deve produzir agora (dias úteis; fora deles, nada).
 * `faixa` entra na chave única, então cada item é gerado no máximo uma vez.
 */
export function devidosAgora(cfg: ConfigIa, hoje: string, hora: string, feriados: string[]): Tarefa15min[] {
  if (!ehDiaUtil(hoje, feriados)) return [];
  const out: Tarefa15min[] = [];
  if (horarioDevido(hora, cfg.hora_plano, 150)) out.push({ tipo: "plano_dia", faixa: "" });
  // atualização: só a faixa mais recente que já chegou (janela de 100 min para recuperar tick perdido)
  const faixas = faixasDeAtualizacao(cfg).filter((f) => horarioDevido(hora, f, 100) && emMin(f) > emMin(cfg.hora_plano));
  if (faixas.length) out.push({ tipo: "atualizacao", faixa: faixas[faixas.length - 1] });
  if (horarioDevido(hora, cfg.hora_fechamento, 180)) out.push({ tipo: "fechamento", faixa: "" });
  if (hoje === ultimoDiaUtilDaSemana(hoje, feriados) && horarioDevido(hora, cfg.hora_semanal, 240)) out.push({ tipo: "semanal", faixa: "" });
  return out;
}

export function chaveDe(tipo: TipoIa, hoje: string, faixa: string, alvo: string): string {
  const base = tipo === "plano_dia" ? "plano" : tipo;
  return `${base}:${hoje}${faixa ? `:${faixa}` : ""}:${alvo}`;
}

// ─────────── retrato (para saber se algo mudou) ───────────

/** id → prazo das tarefas reais pendentes; comentários abertos entram com "c". */
export function retratoDe(minhas: TarefaPainel[]): Record<string, string> {
  const r: Record<string, string> = {};
  for (const t of minhas) {
    if (estaConcluida(t)) continue;
    const cat = categoriaDe(t);
    if (cat === "alerta") continue;
    r[t.id] = cat === "comentario" ? "c" : (diaDoPrazo(t.date_deadline) ?? "");
  }
  return r;
}

/** Assinatura curta do retrato (FNV-1a). `extra` permite forçar mudança (ex.: lembrete da tarde). */
export function assinaturaDe(retrato: Record<string, string>, extra = ""): string {
  const txt = Object.keys(retrato).sort().map((k) => `${k}=${retrato[k]}`).join("|") + `#${extra}`;
  let h = 0x811c9dc5;
  for (let i = 0; i < txt.length; i++) { h ^= txt.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return `${Object.keys(retrato).length}-${h.toString(16)}`;
}

export interface Mudancas { novas: string[]; saiu: string[]; prazoMudou: string[] }

export function compararRetratos(antes: Record<string, string> | null | undefined, agora: Record<string, string>): Mudancas {
  const a = antes ?? {};
  return {
    novas: Object.keys(agora).filter((k) => !(k in a)),
    saiu: Object.keys(a).filter((k) => !(k in agora)),
    prazoMudou: Object.keys(agora).filter((k) => k in a && a[k] !== agora[k]),
  };
}

// ─────────── dados para a IA ───────────

const cliente = (t: TarefaPainel) => String(t.customers_display ?? "").split(",")[0].trim();

export function citar(t: TarefaPainel, hoje: string, nota?: string, responsavel?: string): ItemCitado {
  const concl = diaConclusao(t);
  return {
    id: t.id,
    advbox_task_id: t.advbox_task_id ?? null,
    tarefa: String(t.task ?? "").trim() || "Tarefa",
    cliente: cliente(t),
    processo: String(t.process_number ?? "").trim(),
    prazo: diaDoPrazo(t.date_deadline),
    nota: nota ?? (concl ? `concluída em ${fmtDia(concl).slice(0, 5)}` : textoPrazo(t, hoje)),
    ...(responsavel ? { responsavel } : {}),
  };
}

const LIMITE_SECAO = 12;
function secao(titulo: string, itens: ItemCitado[], cor: SecaoIa["cor"] = null, limite = LIMITE_SECAO): SecaoIa {
  return { titulo, cor, itens: itens.slice(0, limite), mais: Math.max(0, itens.length - limite) };
}

const urgente = (t: TarefaPainel, c?: ColaboradorPainel) =>
  (t.responsaveis ?? []).some((u) => (!c || Number(u.user_id) === Number(c.advbox_user_id)) && (u.urgent || u.important));

/** Atrasadas por prioridade: marcadas como urgente/importante no ADVBox primeiro, depois o maior atraso. */
function ordenarAtrasadas(lista: TarefaPainel[], hoje: string, c?: ColaboradorPainel): TarefaPainel[] {
  return [...lista].sort((a, b) =>
    Number(urgente(b, c)) - Number(urgente(a, c)) || diasDeAtraso(b, hoje) - diasDeAtraso(a, hoje));
}

export interface PacoteIa {
  /** nada relevante para dizer (não chama a IA) */
  vazio: boolean;
  titulo: string;
  nome: string;
  numeros: Record<string, number>;
  secoes: SecaoIa[];
  /** tarefas numeradas que a IA pode citar em "prioridades" */
  candidatas: ItemCitado[];
  ranking?: ConteudoIa["ranking"];
  instrucao: string;
  tarefaIds: string[];
}

const TITULOS: Record<TipoIa, string> = {
  plano_dia: "Plano do dia", atualizacao: "Atualização", fechamento: "Fechamento do dia",
  semanal: "Relatório da semana", analise: "Análise",
};

/** Pacote de UM colaborador. `agora` em ms. `antes` = retrato da última análise do dia (para a atualização). */
export function pacoteColaborador(
  tipo: TipoIa, c: ColaboradorPainel, tarefas: TarefaPainel[], hoje: string, agora: number, feriados: string[],
  antes?: Record<string, string> | null,
): PacoteIa {
  const minhas = tarefasDe(tarefas, c);
  const blocos = separarPorBloco(minhas, hoje);
  const cont = contarBlocos(minhas, hoje);
  const semana = periodoDe("semana", hoje);
  const nr = naoRespondidos(minhas, agora);
  const mencoes = nr.filter((x) => x.motivo === "mencao");
  const perguntas = nr.filter((x) => x.motivo === "pergunta");
  const atrasadas = ordenarAtrasadas(blocos.atrasadas, hoje, c);
  const nome = primeiroNome(c.nome) || "Colaborador";
  const cit = (t: TarefaPainel, nota?: string) => citar(t, hoje, nota);
  const base = { titulo: TITULOS[tipo], nome };
  const itensNr = [
    ...mencoes.map((x) => cit(x.tarefa, `comentário sem resposta há ${Math.floor(x.horas / 24) || 1} dia(s)`)),
    ...perguntas.map((x) => cit(x.tarefa, `pergunta/pendência sem retorno há ${Math.floor(x.horas / 24) || 1} dia(s)`)),
  ];

  if (tipo === "plano_dia" || tipo === "analise") {
    const d1 = proximoDiaUtil(hoje, feriados);
    const d2 = proximoDiaUtil(d1, feriados);
    const proximos = minhas.filter((t) => {
      const p = diaDoPrazo(t.date_deadline);
      return ehTarefaReal(t) && !estaConcluida(t) && !!p && p > hoje && p <= d2;
    }).sort((a, b) => String(diaDoPrazo(a.date_deadline)).localeCompare(String(diaDoPrazo(b.date_deadline))));
    const secoes = [
      secao("Vencem hoje", blocos.hoje.map((t) => cit(t)), "amarelo"),
      secao("Atrasadas (por prioridade)", atrasadas.map((t) => cit(t)), "vermelho"),
      secao(`Próximos 2 dias úteis (até ${nomeDoDia(d2)} ${fmtDia(d2).slice(0, 5)})`, proximos.map((t) => cit(t, `${nomeDoDia(diaDoPrazo(t.date_deadline)!)} ${fmtDia(diaDoPrazo(t.date_deadline)).slice(0, 5)}`))),
      secao("Não respondido", itensNr, "amarelo", 8),
    ].filter((s) => s.itens.length);
    return {
      ...base, vazio: !blocos.hoje.length && !atrasadas.length && !proximos.length && !itensNr.length,
      numeros: { hoje: cont.hoje, atrasadas: cont.atrasadas, amanha: cont.amanha, proximos_2_dias_uteis: proximos.length, nao_respondido: itensNr.length, pendentes: cont.pendentes },
      secoes, candidatas: [...blocos.hoje, ...atrasadas, ...proximos].slice(0, 30).map((t) => cit(t)),
      instrucao: "Monte o PLANO DO DIA deste colaborador: por onde começar e em que ordem. Prioridades: até 5 tarefas, na ordem de execução.",
      tarefaIds: [...blocos.hoje, ...atrasadas].map((t) => t.id),
    };
  }

  if (tipo === "atualizacao") {
    const retrato = retratoDe(minhas);
    const mud = compararRetratos(antes, retrato);
    const porId = new Map(minhas.map((t) => [t.id, t]));
    const novas = mud.novas.map((id) => porId.get(id)).filter(Boolean) as TarefaPainel[];
    const prazoMudou = mud.prazoMudou.map((id) => porId.get(id)).filter(Boolean) as TarefaPainel[];
    const concluidasHoje = minhas.filter((t) => ehTarefaReal(t) && diaConclusao(t) === hoje);
    const secoes = [
      secao("Novas desde a última atualização", novas.map((t) => cit(t, categoriaDe(t) === "comentario" ? "novo comentário/menção" : undefined)), "amarelo"),
      secao("Prazo alterado", prazoMudou.map((t) => cit(t))),
      secao("Ainda vencem hoje", blocos.hoje.map((t) => cit(t)), "amarelo"),
      secao("Concluídas hoje", concluidasHoje.map((t) => cit(t)), "verde"),
    ].filter((s) => s.itens.length);
    return {
      ...base, vazio: !novas.length && !prazoMudou.length && !mud.saiu.length && !blocos.hoje.length,
      numeros: { novas: novas.length, sairam_da_lista: mud.saiu.length, prazo_alterado: prazoMudou.length, ainda_vencem_hoje: cont.hoje, concluidas_hoje: concluidasHoje.length, atrasadas: cont.atrasadas },
      secoes, candidatas: [...novas.filter(ehTarefaReal), ...blocos.hoje].slice(0, 15).map((t) => cit(t)),
      instrucao: "Escreva uma ATUALIZAÇÃO CURTA (no máximo 2 frases no resumo) dizendo só o que mudou desde a última atualização e o que ainda vence hoje. Prioridades: no máximo 3.",
      tarefaIds: [...novas, ...blocos.hoje].map((t) => t.id),
    };
  }

  if (tipo === "fechamento") {
    const concluidasHoje = minhas.filter((t) => ehTarefaReal(t) && diaConclusao(t) === hoje);
    const amanha = proximoDiaUtil(hoje, feriados);
    const paraAmanha = minhas.filter((t) => {
      const p = diaDoPrazo(t.date_deadline);
      return ehTarefaReal(t) && !estaConcluida(t) && !!p && p > hoje && p <= amanha;
    });
    const secoes = [
      secao("Concluídas hoje", concluidasHoje.map((t) => cit(t)), "verde"),
      secao("Venciam hoje e ficaram abertas (viram atraso amanhã)", blocos.hoje.map((t) => cit(t, "vencia hoje")), "vermelho"),
      secao("Já estavam atrasadas", atrasadas.map((t) => cit(t)), "vermelho"),
      secao(`Para ${nomeDoDia(amanha)} ${fmtDia(amanha).slice(0, 5)}`, paraAmanha.map((t) => cit(t))),
    ].filter((s) => s.itens.length);
    return {
      ...base, vazio: !concluidasHoje.length && !blocos.hoje.length && !atrasadas.length && !paraAmanha.length,
      numeros: { concluidas_hoje: concluidasHoje.length, ficaram_de_hoje: cont.hoje, atrasadas: cont.atrasadas, proximo_dia_util: paraAmanha.length, pendentes: cont.pendentes },
      secoes, candidatas: [...blocos.hoje, ...paraAmanha, ...atrasadas].slice(0, 20).map((t) => cit(t)),
      instrucao: "Escreva o FECHAMENTO DO DIA: o que foi concluído, o que ficou pendente e o que virou atraso. Prioridades: até 3 tarefas para começar o próximo dia útil.",
      tarefaIds: [...concluidasHoje, ...blocos.hoje].map((t) => t.id),
    };
  }

  // semanal
  const feitas = concluidasNoPeriodo(minhas, semana);
  const faltam = minhas.filter((t) => {
    const p = diaDoPrazo(t.date_deadline);
    return ehTarefaReal(t) && !estaConcluida(t) && !!p && p >= hoje && p <= semana.ate;
  });
  const par = paradas(minhas, hoje, 15);
  const secoes = [
    secao("Concluídas na semana", feitas.map((t) => cit(t)), "verde"),
    secao("Faltam para fechar a semana", faltam.map((t) => cit(t)), "amarelo"),
    secao("Atrasadas", atrasadas.map((t) => cit(t)), "vermelho"),
    secao("Comentários/menções e perguntas sem resposta", itensNr, "amarelo", 8),
    secao("Paradas há mais de 15 dias", par.map((x) => cit(x.tarefa, `parada há ${x.diasParada} dias`)), null, 8),
  ].filter((s) => s.itens.length);
  return {
    ...base, vazio: !feitas.length && !faltam.length && !atrasadas.length && !itensNr.length && !par.length,
    numeros: { concluidas_semana: feitas.length, faltam_na_semana: faltam.length, atrasadas: cont.atrasadas, nao_respondido: itensNr.length, paradas_15_dias: par.length, pendentes: cont.pendentes },
    secoes, candidatas: [...faltam, ...atrasadas].slice(0, 25).map((t) => cit(t)),
    instrucao: "Escreva o RELATÓRIO DA SEMANA deste colaborador: o que fez, o que falta, atrasos, o que não foi respondido e o que está parado. Prioridades: até 5 tarefas para a próxima semana.",
    tarefaIds: [...feitas, ...faltam, ...atrasadas].map((t) => t.id),
  };
}

/** Pacote da EQUIPE (para a gestão). */
export function pacoteEquipe(
  tipo: TipoIa, colaboradores: ColaboradorPainel[], tarefas: TarefaPainel[], hoje: string, agora: number,
): PacoteIa {
  const periodo = tipo === "semanal" ? periodoDe("semana", hoje) : periodoDe("hoje", hoje);
  const linhas: LinhaGestao[] = linhasGestao(tarefas, colaboradores, hoje, periodo, agora)
    .filter((l) => l.pendentes + l.concluidasPeriodo + l.comentariosSemResposta > 0);
  const daEquipe = tarefas.filter((t) => colaboradores.some((c) => pertenceA(t, c)));
  const ind = indicadores(daEquipe, hoje, periodo, agora);
  const nomes = (t: TarefaPainel) => colaboradores.filter((c) => pertenceA(t, c)).map((c) => nomeCurto(c.nome)).join(", ");
  const blocos = separarPorBloco(daEquipe, hoje);
  const maisAtrasadas = ordenarAtrasadas(blocos.atrasadas, hoje).slice(0, 40);
  const par = paradas(daEquipe, hoje, 15);
  const ranking = [...linhas]
    .sort((a, b) => b.concluidasPeriodo - a.concluidasPeriodo || a.atrasadas - b.atrasadas)
    .map((l) => ({
      nome: nomeCurto(l.colaborador.nome), concluidas: l.concluidasPeriodo, pendentes: l.pendentes,
      atrasadas: l.atrasadas, hoje: l.hoje, semaforo: l.semaforo,
    }));
  const secoes = [
    secao("Maiores atrasos da equipe", maisAtrasadas.map((t) => citar(t, hoje, undefined, nomes(t))), "vermelho", 10),
    secao("Vencem hoje", blocos.hoje.map((t) => citar(t, hoje, undefined, nomes(t))), "amarelo", 15),
    ...(tipo === "semanal" ? [secao("Paradas há mais de 15 dias", par.map((x) => citar(x.tarefa, hoje, `parada há ${x.diasParada} dias`, nomes(x.tarefa))), null, 10)] : []),
  ].filter((s) => s.itens.length);
  const instrucao = tipo === "semanal"
    ? "Escreva o RELATÓRIO DA SEMANA para a GESTÃO: quem mais concluiu, onde estão os gargalos (nomes e números) e, em 'sugestoes', redistribuições práticas (de quem para quem e por quê)."
    : tipo === "fechamento"
      ? "Escreva o FECHAMENTO DO DIA para a GESTÃO: quanto a equipe concluiu, o que ficou aberto e quem precisa de atenção amanhã."
      : tipo === "atualizacao"
        ? "Escreva uma ATUALIZAÇÃO CURTA para a GESTÃO (no máximo 2 frases): o que mudou e o que ainda vence hoje."
        : "Escreva o PLANO DO DIA para a GESTÃO: onde está o risco hoje (quem tem mais vencendo/atrasado) e o que acompanhar primeiro.";
  return {
    vazio: !linhas.length, titulo: `${TITULOS[tipo]} — equipe`, nome: "Equipe",
    numeros: {
      pendentes: ind.pendentes, atrasadas: ind.atrasadas, hoje: ind.hoje, amanha: ind.amanha, proximos_3_dias: ind.proximos3,
      concluidas_periodo: ind.concluidasPeriodo, taxa_conclusao_pct: ind.taxaConclusao,
      comentarios_sem_resposta: ind.comentariosSemResposta, paradas_15_dias: ind.paradas15,
    },
    secoes, candidatas: [...blocos.hoje, ...maisAtrasadas].slice(0, 25).map((t) => citar(t, hoje, undefined, nomes(t))),
    ranking, instrucao, tarefaIds: [],
  };
}

// ─────────── conversa com a IA ───────────

export const SISTEMA_RELATORIO =
  "Você é o Assistente de Tarefas de um escritório de advocacia. Você só LÊ, organiza e sugere: nunca diz que alterou, " +
  "concluiu ou criou tarefa. Use SOMENTE os dados recebidos; não invente tarefa, cliente, prazo ou número. " +
  "Responda SOMENTE com JSON no formato {\"resumo\": string, \"prioridades\": [{\"n\": number, \"motivo\": string}], " +
  "\"alertas\": [string], \"sugestoes\": [string]}. " +
  "resumo: até 4 frases curtas, linguagem simples, tom profissional e cordial, citando números. " +
  "prioridades: use o campo n das tarefas em 'tarefas_numeradas' (nunca outro número); motivo curto (prazo, atraso, urgência). " +
  "alertas: riscos concretos (até 4). sugestoes: ações práticas (até 4). Listas vazias são permitidas.";

export function mensagemUsuario(p: PacoteIa, hoje: string, hora: string): string {
  return JSON.stringify({
    pedido: p.instrucao,
    hoje, dia_da_semana: nomeDoDia(hoje), hora,
    para: p.nome,
    numeros: p.numeros,
    ranking: p.ranking,
    listas: p.secoes.map((s) => ({
      titulo: s.titulo, total: s.itens.length + s.mais,
      itens: s.itens.map((i) => `${i.tarefa}${i.cliente ? ` – ${i.cliente}` : ""} (${i.nota})${i.responsavel ? ` [${i.responsavel}]` : ""}`),
    })),
    tarefas_numeradas: p.candidatas.map((i, n) => ({
      n: n + 1, tarefa: i.tarefa, cliente: i.cliente || undefined, processo: i.processo || undefined,
      prazo: i.prazo, situacao: i.nota, responsavel: i.responsavel,
    })),
  });
}

const textos = (v: unknown, max: number) =>
  (Array.isArray(v) ? v : []).map((x) => String(x ?? "").trim()).filter(Boolean).slice(0, max).map((x) => x.slice(0, 300));

/** Junta a resposta da IA com as listas montadas do banco. Resposta inválida vira um resumo só com números. */
export function montarConteudo(tipo: TipoIa, p: PacoteIa, respostaIa: string, hoje: string, hora: string): ConteudoIa {
  let j: any = {};
  try { j = JSON.parse((respostaIa.match(/\{[\s\S]*\}/) || ["{}"])[0]); } catch { j = {}; }
  const prioridades: ConteudoIa["prioridades"] = [];
  const vistos = new Set<number>();
  for (const x of Array.isArray(j?.prioridades) ? j.prioridades : []) {
    const n = Number(x?.n);
    const item = p.candidatas[n - 1];
    if (!item || vistos.has(n)) continue; // número que não existe = ignorado (nunca cita tarefa inexistente)
    vistos.add(n);
    prioridades.push({ ...item, motivo: String(x?.motivo ?? "").trim().slice(0, 200) });
    if (prioridades.length >= 5) break;
  }
  const resumo = String(j?.resumo ?? "").trim().slice(0, 900)
    || Object.entries(p.numeros).map(([k, v]) => `${k.replace(/_/g, " ")}: ${v}`).join(" · ");
  return {
    tipo, titulo: p.titulo, nome: p.nome, data: hoje, hora, resumo, numeros: p.numeros, prioridades,
    secoes: p.secoes, alertas: textos(j?.alertas, 4), sugestoes: textos(j?.sugestoes, 4),
    ...(p.ranking ? { ranking: p.ranking } : {}),
  };
}

const EMOJI: Record<string, string> = { vermelho: "🔴", amarelo: "🟡", verde: "🟢" };

/** Texto pronto para WhatsApp (e para a pré-visualização). */
export function textoWhatsApp(c: ConteudoIa, link: string): string {
  const linha = (i: ItemCitado) =>
    `• ${i.tarefa}${i.cliente ? ` – ${i.cliente}` : ""}${i.responsavel ? ` [${i.responsavel}]` : ""} (${i.nota})`;
  const partes: string[] = [
    `🤖 *${c.titulo}* · ${nomeDoDia(c.data)} ${fmtDia(c.data).slice(0, 5)}${c.nome && c.nome !== "Equipe" ? `\n${c.nome}, segue o seu resumo:` : ""}`,
    c.resumo,
  ];
  if (c.prioridades.length) {
    partes.push(`*Prioridades*\n${c.prioridades.map((p, i) => `${i + 1}. ${p.tarefa}${p.cliente ? ` – ${p.cliente}` : ""}${p.motivo ? ` — ${p.motivo}` : ""}`).join("\n")}`);
  }
  if (c.ranking?.length) {
    partes.push(`*Equipe*\n${c.ranking.slice(0, 15).map((r, i) => `${i + 1}. ${EMOJI[r.semaforo] ?? ""} ${r.nome}: ${r.concluidas} concluída(s), ${r.pendentes} pendente(s), ${r.atrasadas} atrasada(s)`).join("\n")}`);
  }
  for (const s of c.secoes) {
    const itens = s.itens.slice(0, 8).map(linha);
    const resto = s.mais + Math.max(0, s.itens.length - 8);
    partes.push(`${s.cor ? `${EMOJI[s.cor]} ` : ""}*${s.titulo}* (${s.itens.length + s.mais})\n${itens.join("\n")}${resto ? `\n…e mais ${resto}` : ""}`);
  }
  if (c.alertas.length) partes.push(`⚠️ *Alertas*\n${c.alertas.map((a) => `• ${a}`).join("\n")}`);
  if (c.sugestoes.length) partes.push(`💡 *Sugestões*\n${c.sugestoes.map((a) => `• ${a}`).join("\n")}`);
  if (link) partes.push(`Detalhes: ${link}`);
  return partes.filter(Boolean).join("\n\n");
}

// ─────────── "Pergunte à IA" ───────────

export const SISTEMA_CHAT =
  "Você é o Assistente de Tarefas de um escritório de advocacia e responde perguntas sobre as tarefas do ADVBox. " +
  "Regras: (1) responda SOMENTE com base nas linhas de 'DADOS' abaixo; se a resposta não estiver nelas, diga claramente " +
  "que não encontrou nos dados — nunca invente tarefa, cliente, prazo ou número; (2) sempre cite as tarefas usadas, cada " +
  "uma no formato «#ID tipo – cliente (prazo)», usando exatamente o #ID da linha; (3) você só lê e sugere: não altera nem " +
  "conclui tarefas; (4) seja direto, em português, com listas curtas; (5) use o calendário informado para entender " +
  "'hoje', 'amanhã', 'quarta', 'esta semana'.";

const PARADAS_STOP = new Set(["para", "quais", "qual", "tarefas", "tarefa", "esta", "esse", "essa", "esta", "estao", "falta", "faltam",
  "fechar", "semana", "processo", "cliente", "quem", "como", "onde", "quando", "tem", "temos", "hoje", "amanha", "sobre", "paradas",
  "atrasadas", "pendentes", "concluidas", "quantas", "segunda", "terca", "quarta", "quinta", "sexta", "sabado", "domingo", "proxima", "dias"]);

function linhaChat(t: TarefaPainel, hoje: string, resp: string): string {
  const concl = diaConclusao(t);
  const cat = categoriaDe(t);
  return [
    `#${t.advbox_task_id ?? t.id.slice(0, 8)}`,
    `${cat === "comentario" ? "[comentário] " : ""}${String(t.task ?? "").slice(0, 70)}`,
    cliente(t).slice(0, 50) || "sem cliente",
    t.process_number ? `proc ${t.process_number}` : "sem processo",
    concl ? `concluída em ${concl}` : `prazo ${diaDoPrazo(t.date_deadline) ?? "sem prazo"} (${textoPrazo(t, hoje)})`,
    `resp: ${resp || "—"}`,
  ].join(" | ");
}

export interface ContextoChat { texto: string; linhas: number; citaveis: Map<string, TarefaPainel> }

/**
 * Seleciona as linhas relevantes para a pergunta (economia de tokens):
 * colaborador citado → tarefas dele; nº de processo/nome de cliente → tarefas que casam;
 * caso contrário → quadro da equipe + atrasadas + próximos 7 dias + paradas.
 */
export function contextoChat(
  pergunta: string, tarefas: TarefaPainel[], colaboradores: ColaboradorPainel[], hoje: string, agora: number,
): ContextoChat {
  const q = normalizar(pergunta);
  const palavras = q.split(/[^a-z0-9]+/).filter((w) => w.length >= 4 && !PARADAS_STOP.has(w));
  const digitos = (pergunta.match(/\d[\d.\-/]{5,}\d/g) || []).map((d) => d.replace(/\D/g, "")).filter((d) => d.length >= 6);
  const citados = colaboradores.filter((c) => {
    const partes = normalizar(c.nome).split(" ").filter((p) => p.length >= 3 && !["dra", "dr", "dos", "das"].includes(p));
    return partes.length > 0 && q.split(/[^a-z0-9]+/).includes(partes[0]);
  });
  const nomesDe = (t: TarefaPainel) =>
    colaboradores.filter((c) => pertenceA(t, c)).map((c) => nomeCurto(c.nome)).join(", ") || String(t.responsible ?? "");
  const visiveis = tarefas.filter((t) => categoriaDe(t) !== "alerta");
  const desde = somarDias(hoje, -14);
  const recente = (t: TarefaPainel) => !estaConcluida(t) || (diaConclusao(t) ?? "") >= desde;

  let escolhidas: TarefaPainel[] = [];
  const blocosTxt: string[] = [];
  if (citados.length) {
    for (const c of citados) escolhidas.push(...tarefasDe(visiveis, c).filter(recente));
  }
  const casaTexto = (t: TarefaPainel) => {
    const alvo = normalizar(`${t.customers_display ?? ""} ${t.task ?? ""}`);
    const proc = String(t.process_number ?? "").replace(/\D/g, "");
    return digitos.some((d) => proc.includes(d)) || palavras.some((w) => alvo.includes(w));
  };
  if (!citados.length && (digitos.length || palavras.length)) {
    escolhidas = visiveis.filter((t) => recente(t) && casaTexto(t));
  }
  if (!escolhidas.length || escolhidas.length > 300) {
    // visão geral
    const reais = visiveis.filter(ehTarefaReal);
    const b = separarPorBloco(reais, hoje);
    const lim7 = somarDias(hoje, 7);
    const prox = reais.filter((t) => { const p = diaDoPrazo(t.date_deadline); return !estaConcluida(t) && !!p && p >= hoje && p <= lim7; });
    const par = paradas(reais, hoje, 15).slice(0, 30).map((x) => x.tarefa);
    const feitas = concluidasNoPeriodo(reais, periodoDe("semana", hoje));
    const base = escolhidas.length > 300 ? escolhidas.slice(0, 120) : [];
    escolhidas = [...base, ...ordenarAtrasadas(b.atrasadas, hoje).slice(0, 80), ...prox.slice(0, 140), ...par, ...feitas.slice(0, 60)];
  }
  // sem repetição, com limite
  const unicas = [...new Map(escolhidas.map((t) => [t.id, t])).values()].slice(0, 320);

  if (colaboradores.length > 1) {
    const linhas = linhasGestao(tarefas, colaboradores, hoje, periodoDe("semana", hoje), agora)
      .filter((l) => l.pendentes + l.concluidasPeriodo > 0)
      .map((l) => `${nomeCurto(l.colaborador.nome)}: pendentes ${l.pendentes}, atrasadas ${l.atrasadas}, hoje ${l.hoje}, amanhã ${l.amanha}, próximos 3 dias ${l.proximos3}, concluídas na semana ${l.concluidasPeriodo}, comentários sem resposta ${l.comentariosSemResposta}, paradas ${l.paradas15}`);
    blocosTxt.push(`QUADRO DA EQUIPE (semana ${periodoDe("semana", hoje).de} a ${periodoDe("semana", hoje).ate}):\n${linhas.join("\n")}`);
  }
  const calendario = Array.from({ length: 10 }, (_, i) => somarDias(hoje, i - 1))
    .map((d) => `${d} = ${nomeDoDia(d)}${d === hoje ? " (HOJE)" : ""}`).join("; ");
  const citaveis = new Map<string, TarefaPainel>();
  for (const t of unicas) citaveis.set(String(t.advbox_task_id ?? t.id.slice(0, 8)), t);
  const texto = [
    `CALENDÁRIO: ${calendario}. A semana vai de segunda a domingo; dias úteis de segunda a sexta.`,
    ...blocosTxt,
    `DADOS (${unicas.length} linha(s); formato: #ID | tipo | cliente | processo | situação | responsáveis):\n${unicas.map((t) => linhaChat(t, hoje, nomesDe(t))).join("\n") || "(nenhuma tarefa encontrada para esta pergunta)"}`,
  ].join("\n\n");
  return { texto, linhas: unicas.length, citaveis };
}

/** IDs (#123) que a resposta citou e que realmente estavam nos dados enviados. */
export function tarefasCitadas(resposta: string, citaveis: Map<string, TarefaPainel>, hoje: string): ItemCitado[] {
  const out: ItemCitado[] = [];
  const vistos = new Set<string>();
  for (const m of resposta.matchAll(/#([A-Za-z0-9-]{3,})/g)) {
    const t = citaveis.get(m[1]);
    if (!t || vistos.has(m[1])) continue;
    vistos.add(m[1]);
    out.push(citar(t, hoje));
  }
  return out.slice(0, 30);
}

/** dia da semana 5 = sexta (usado em testes e na tela). */
export const ehSexta = (dia: string) => diaDaSemana(dia) === 5;
