/**
 * Motor de prioridades das tarefas (determinístico e auditável).
 * ATENÇÃO: este arquivo é espelhado em supabase/functions/_shared/tarefas-prioridades.ts
 * Qualquer alteração deve ser aplicada nos dois arquivos.
 */

export type Nivel = "critica" | "alta" | "normal" | "acompanhamento" | "revisao";

export interface TarefaBruta {
  advbox_task_id?: string | null;
  id?: string | null;
  task?: string | null;
  comments?: string | null;
  customers_display?: string | null;
  process_number?: string | null;
  date_deadline?: string | null;
  created_at_advbox?: string | null;
  created_at?: string | null;
  status?: string | null;
  responsible?: string | null;
  responsible_user_ids?: number[] | null;
}

export interface TarefaClassificada {
  chave: string;
  rotulo: string;
  cliente: string;
  processo: string;
  prazo: string | null;
  dias: number | null; // negativo = atrasada
  nivel: Nivel;
  motivo: string;
  ordem: number;
  responsaveis: number[];
  bruta: TarefaBruta;
}

const RE_PROCESSUAL =
  /peti[cç]|manifesta|recurso|contesta|impugna|embarg|agravo|apela|contrarraz|r[eé]plica|especifica[cç][aã]o de provas|cumprimento|exig[êe]ncia|intima|contradit|al[eé]ga|dilig[êe]ncia|provid[êe]ncia|prazo|implanta|habilita|c[áa]lculo judicial/i;
const RE_COMPROMISSO = /audi[êe]ncia|per[íi]cia|sess[ãa]o|julgamento|sustenta[cç]|mutir[ãa]o/i;
const RE_ESPERA =
  /aguard|acompanh|monitor|lembrete|coment[áa]rio|verificar andamento|ci[êe]ncia|arquiv|informa[cç][ãa]o do cliente/i;
const RE_URGENTE = /urgent|imediat|prioridade m[áa]xima|hoje/i;

const LIMITE_REVISAO = 365; // atraso acima disso = registro histórico suspeito (revisão)

export const NIVEL_META: Record<Nivel, { emoji: string; label: string }> = {
  critica: { emoji: "🔴", label: "Crítica" },
  alta: { emoji: "🟠", label: "Alta prioridade" },
  normal: { emoji: "🟡", label: "Normal" },
  acompanhamento: { emoji: "⚪", label: "Acompanhamento" },
  revisao: { emoji: "🗂️", label: "Pendência antiga para revisão" },
};

function limpar(v?: string | null): string {
  return (v || "").replace(/\s+/g, " ").trim();
}

/** Remove menções @usuario, prefixos de encaminhamento e traços iniciais. */
function limparRuido(v: string): string {
  return v
    .replace(/@[\w.\-]+\s+encaminhou para\s+@?[\w.\-]+\s+em\s+[\d/: ]+/gi, " ")
    .replace(/@[\w.\-]+/g, " ")
    .replace(/^[\s\-–—:,.]+/, "")
    .replace(/\s+/g, " ")
    .trim();
}

function diaLocal(iso: string, tz = "America/Fortaleza"): string {
  // Data pura "YYYY-MM-DD" já é o dia: convertê-la por Date (meia-noite UTC) dava o dia ANTERIOR em Fortaleza,
  // e a tarefa de hoje saía "atrasada há 1 dia" no relatório.
  const pura = /^(\d{4}-\d{2}-\d{2})(?:[ T]00:00(?::00(?:\.0+)?)?)?$/.exec(String(iso).trim());
  if (pura) return pura[1];
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(iso));
}

function diffDias(dataISO: string, hojeISO: string): number {
  const a = Date.parse(`${diaLocal(dataISO)}T00:00:00Z`);
  const b = Date.parse(`${hojeISO}T00:00:00Z`);
  return Math.round((a - b) / 86400000);
}

export function fmtData(iso?: string | null): string {
  if (!iso) return "sem prazo";
  const [y, m, d] = diaLocal(iso).split("-");
  return `${d}/${m}/${y}`;
}

/** Deriva um rótulo de ação legível — nunca deixa "COMENTÁRIO" cru. */
export function rotuloTarefa(t: TarefaBruta): { rotulo: string; derivado: boolean } {
  const titulo = limpar(t.task);
  const generico = !titulo || /^(coment[áa]rio|comment|obs|observa[cç][ãa]o|tarefa|andamento)s?\.?$/i.test(titulo);
  if (!generico) return { rotulo: titulo, derivado: false };

  const texto = limparRuido(limpar(t.comments));
  if (texto) {
    const frase = texto.split(/(?<=[.;!?])\s|\n/)[0] || texto;
    const curto = frase.length > 110 ? `${frase.slice(0, 107).trim()}…` : frase;
    const primeira = curto.charAt(0).toUpperCase() + curto.slice(1);
    return { rotulo: primeira, derivado: true };
  }
  return { rotulo: titulo ? `${titulo} (sem detalhe)` : "Acompanhamento sem descrição", derivado: true };
}

/** Classifica uma tarefa. `hojeISO` = YYYY-MM-DD no fuso do escritório. */
export function classificar(t: TarefaBruta, hojeISO: string): TarefaClassificada {
  const { rotulo, derivado } = rotuloTarefa(t);
  const contexto = `${limpar(t.task)} ${limpar(t.comments)}`;
  const processual = RE_PROCESSUAL.test(contexto);
  const compromisso = RE_COMPROMISSO.test(contexto);
  const espera = RE_ESPERA.test(contexto);
  const urgente = RE_URGENTE.test(contexto);

  const dias = t.date_deadline ? diffDias(t.date_deadline, hojeISO) : null;

  let nivel: Nivel;
  let motivo: string;

  if (dias !== null && dias < 0 && Math.abs(dias) > LIMITE_REVISAO) {
    nivel = "revisao";
    motivo = `Atrasada há ${Math.abs(dias)} dias — validade precisa ser revisada no ADVBox`;
  } else if (dias !== null && dias < 0) {
    if (processual || compromisso || urgente) {
      nivel = "critica";
      motivo = `Prazo processual vencido há ${Math.abs(dias)} dia(s)`;
    } else {
      nivel = "alta";
      motivo = `Atrasada há ${Math.abs(dias)} dia(s)`;
    }
  } else if (dias === 0) {
    nivel = "critica";
    motivo = "Vence hoje";
  } else if (urgente || (compromisso && dias !== null && dias <= 3)) {
    nivel = "critica";
    motivo = compromisso ? `Compromisso em ${dias} dia(s)` : "Marcada como urgente";
  } else if (dias !== null && dias <= 3) {
    nivel = "alta";
    motivo = dias === 1 ? "Vence amanhã" : `Vence em ${dias} dias`;
  } else if (dias !== null && dias <= 7 && processual) {
    nivel = "alta";
    motivo = `Prazo processual em ${dias} dias`;
  } else if (dias !== null) {
    nivel = "normal";
    motivo = `Prazo em ${dias} dias`;
  } else if (espera || derivado) {
    nivel = "acompanhamento";
    motivo = "Sem prazo — acompanhamento";
  } else {
    nivel = "normal";
    motivo = "Pendente sem prazo definido";
  }

  // ordenação global (regra 9)
  let ordem: number;
  if (nivel === "revisao") ordem = 900;
  else if (dias !== null && dias < 0 && (processual || compromisso)) ordem = 100;
  else if (dias === 0) ordem = 200;
  else if (urgente || compromisso) ordem = 300;
  else if (dias !== null && dias < 0) ordem = 350;
  else if (dias === 1) ordem = 400;
  else if (dias !== null && dias <= 3) ordem = 500;
  else if (dias !== null) ordem = 600;
  else if (nivel === "normal") ordem = 700;
  else ordem = 800;

  return {
    chave: String(t.advbox_task_id || t.id || `${rotulo}|${t.date_deadline || ""}`),
    rotulo,
    cliente: limpar(t.customers_display) || "—",
    processo: limpar(t.process_number) || "—",
    prazo: t.date_deadline || null,
    dias,
    nivel,
    motivo,
    ordem,
    responsaveis: (t.responsible_user_ids || []).filter((n) => Number.isFinite(n)),
    bruta: t,
  };
}

/** Deduplica pelo ID real da tarefa ADVBox e ordena pela regra global. */
export function prepararTarefas(tarefas: TarefaBruta[], hojeISO: string): TarefaClassificada[] {
  const porChave = new Map<string, TarefaClassificada>();
  for (const t of tarefas) {
    const c = classificar(t, hojeISO);
    if (!porChave.has(c.chave)) porChave.set(c.chave, c);
  }
  return [...porChave.values()].sort(
    (a, b) => a.ordem - b.ordem || (a.dias ?? 9e9) - (b.dias ?? 9e9) || a.rotulo.localeCompare(b.rotulo),
  );
}

export function contar(list: TarefaClassificada[]) {
  const c = { critica: 0, alta: 0, normal: 0, acompanhamento: 0, revisao: 0 } as Record<Nivel, number>;
  for (const t of list) c[t.nivel]++;
  return c;
}

function prazoTexto(t: TarefaClassificada): string {
  if (t.dias === null) return "sem prazo";
  if (t.dias < 0) return `${fmtData(t.prazo)} · atrasada ${Math.abs(t.dias)}d`;
  if (t.dias === 0) return `${fmtData(t.prazo)} · vence hoje`;
  if (t.dias === 1) return `${fmtData(t.prazo)} · amanhã`;
  return `${fmtData(t.prazo)} · em ${t.dias} dias`;
}

function dataCabecalho(hojeISO: string): string {
  const d = new Date(`${hojeISO}T12:00:00Z`);
  const semana = d.toLocaleDateString("pt-BR", { weekday: "long", timeZone: "UTC" });
  const [y, m, dd] = hojeISO.split("-");
  return `${semana.charAt(0).toUpperCase() + semana.slice(1)} • ${dd}/${m}/${y}`;
}

/** Relatório executivo do grupo (não despeja todas as tarefas). */
export function montarRelatorioGrupo(
  tarefas: TarefaClassificada[],
  nomePorId: Map<number, string>,
  hojeISO: string,
): string {
  const c = contar(tarefas);
  const nomes = new Set<string>();
  for (const t of tarefas) for (const id of t.responsaveis) nomes.add(nomePorId.get(id) || `ID ${id}`);

  const resp = (t: TarefaClassificada) =>
    t.responsaveis.map((id) => nomePorId.get(id) || `ID ${id}`).join(", ") || limpar(t.bruta.responsible) || "—";

  const L: string[] = [];
  L.push("*RELATÓRIO DE PRIORIDADES — SCD*");
  L.push(dataCabecalho(hojeISO));
  L.push("");
  L.push("*VISÃO DO DIA*");
  L.push(`🔴 ${c.critica} críticas`);
  L.push(`🟠 ${c.alta} alta prioridade`);
  L.push(`🟡 ${c.normal} normais`);
  L.push(`⚪ ${c.acompanhamento} acompanhamentos`);
  if (c.revisao) L.push(`🗂️ ${c.revisao} pendências antigas para revisão`);
  L.push(`👥 ${nomes.size} colaboradores`);

  const criticas = tarefas.filter((t) => t.nivel === "critica");
  if (criticas.length) {
    L.push("");
    L.push("*ATENÇÃO IMEDIATA*");
    criticas.slice(0, 10).forEach((t, i) => {
      L.push("");
      L.push(`🔴 *${i + 1}. ${t.rotulo}*`);
      L.push(`Responsável: ${resp(t)}`);
      L.push(`Cliente: ${t.cliente}`);
      if (t.processo !== "—") L.push(`Processo: ${t.processo}`);
      L.push(`Prazo: ${prazoTexto(t)}`);
    });
    if (criticas.length > 10) L.push(`\n_e mais ${criticas.length - 10} críticas no menu Tarefas._`);
  }

  const hoje = tarefas.filter((t) => t.dias === 0);
  if (hoje.length) {
    L.push("");
    L.push("*VENCE HOJE*");
    for (const t of hoje) L.push(`• *${t.rotulo}* — ${t.cliente} (${resp(t)})`);
  }

  const proximos = tarefas.filter((t) => t.dias !== null && t.dias >= 1 && t.dias <= 3);
  if (proximos.length) {
    L.push("");
    L.push("*PRÓXIMOS 3 DIAS*");
    for (const t of proximos.slice(0, 12)) {
      L.push(`• *${t.rotulo}* — ${t.cliente} — ${prazoTexto(t)} (${resp(t)})`);
    }
    if (proximos.length > 12) L.push(`_e mais ${proximos.length - 12}._`);
  }

  // resumo por colaborador
  const porColab = new Map<string, TarefaClassificada[]>();
  for (const t of tarefas) {
    for (const id of t.responsaveis) {
      const nome = nomePorId.get(id) || `ID ${id}`;
      const arr = porColab.get(nome) || [];
      arr.push(t);
      porColab.set(nome, arr);
    }
  }
  if (porColab.size) {
    L.push("");
    L.push("*EQUIPE*");
    const ordenados = [...porColab.entries()].sort((a, b) => {
      const ca = contar(a[1]), cb = contar(b[1]);
      return cb.critica - ca.critica || cb.alta - ca.alta || a[0].localeCompare(b[0]);
    });
    for (const [nome, list] of ordenados) {
      const cc = contar(list);
      const top = list[0];
      L.push("");
      L.push(`👤 *${(nome || "").toUpperCase()}*`);
      L.push(`🔴 ${cc.critica} | 🟠 ${cc.alta} | 🟡 ${cc.normal} | ⚪ ${cc.acompanhamento}`);
      if (top) L.push(`Principal: ${top.rotulo} — ${top.cliente} — ${prazoTexto(top)}`);
    }
  }

  L.push("");
  L.push("*OUTRAS PENDÊNCIAS*");
  L.push(`🟡 Normais: ${c.normal}`);
  L.push(`⚪ Acompanhamento/sem prazo: ${c.acompanhamento}`);
  if (c.revisao) L.push(`🗂️ Antigas para revisão: ${c.revisao}`);
  L.push("");
  L.push("_Detalhes completos no menu Tarefas da intranet._");
  return L.join("\n");
}

/** Relatório operacional (PV do colaborador) — fila de trabalho completa. */
export function montarRelatorioIndividual(
  nome: string,
  tarefas: TarefaClassificada[],
  hojeISO: string,
): string {
  const c = contar(tarefas);
  const L: string[] = [];
  L.push("*SUAS PRIORIDADES DE HOJE*");
  L.push(`${nome} • ${dataCabecalho(hojeISO)}`);

  let n = 0;
  const bloco = (titulo: string, list: TarefaClassificada[]) => {
    if (!list.length) return;
    L.push("");
    L.push(titulo);
    for (const t of list) {
      n++;
      L.push(`${n}. *${t.rotulo}* — ${t.cliente}`);
      const det = [`Prazo: ${prazoTexto(t)}`];
      if (t.processo !== "—") det.push(`Processo: ${t.processo}`);
      L.push(`   ${det.join(" | ")}`);
    }
  };

  bloco("🔴 *FAZER PRIMEIRO*", tarefas.filter((t) => t.nivel === "critica"));
  bloco("🟠 *FAZER EM SEGUIDA*", tarefas.filter((t) => t.nivel === "alta"));
  bloco("🟡 *DEPOIS*", tarefas.filter((t) => t.nivel === "normal"));
  bloco("⚪ *ACOMPANHAMENTO*", tarefas.filter((t) => t.nivel === "acompanhamento"));
  bloco("🗂️ *PENDÊNCIAS ANTIGAS PARA REVISÃO*", tarefas.filter((t) => t.nivel === "revisao"));

  L.push("");
  L.push("*Resumo*");
  L.push(`Críticas: ${c.critica}`);
  L.push(`Altas: ${c.alta}`);
  L.push(`Normais: ${c.normal}`);
  L.push(`Acompanhamentos: ${c.acompanhamento}`);
  if (c.revisao) L.push(`Antigas para revisão: ${c.revisao}`);
  return L.join("\n");
}

/** Data local (fuso do escritório) em YYYY-MM-DD. */
export function hojeLocalISO(tz = "America/Fortaleza", d = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}
