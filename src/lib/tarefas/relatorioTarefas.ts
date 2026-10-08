// Relatórios de tarefas por colaborador / equipe (Jurídico → Tarefas).
// Fonte: advbox_tarefas_cache (pendentes atuais) + advbox_tasks.raw (histórico,
// com conclusão por responsável). Uma linha por (tarefa, responsável).

export type Situacao = "pendente" | "atrasada" | "concluida" | "sem_prazo";
export type FiltroStatus = "todas" | "pendentes" | "atrasadas" | "concluidas" | "sem_prazo";

export interface LinhaRelatorio {
  taskId: string;
  colaboradorId: number;
  colaborador: string;
  cliente: string;
  processo: string;
  tarefa: string;
  responsaveis: string;
  prazo: string | null; // YYYY-MM-DD
  criadaEm: string | null; // YYYY-MM-DD
  concluidaEm: string | null; // YYYY-MM-DD
}

export interface Periodo { de: string | null; ate: string | null }

const dia = (v: unknown): string | null => {
  const s = String(v ?? "").trim();
  return /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : null;
};

export function situacao(l: LinhaRelatorio, hoje: string): Situacao {
  if (l.concluidaEm) return "concluida";
  if (!l.prazo) return "sem_prazo";
  return l.prazo < hoje ? "atrasada" : "pendente";
}

export const ROTULO_SITUACAO: Record<Situacao, string> = {
  pendente: "Pendente", atrasada: "Atrasada", concluida: "Concluída", sem_prazo: "Sem prazo",
};

/** Normaliza as duas fontes. Pendentes do cache prevalecem sobre o histórico. */
export function montarLinhas(
  cache: any[],
  historico: any[],
  nomes: Map<number, string>,
): LinhaRelatorio[] {
  const porChave = new Map<string, LinhaRelatorio>();
  const nome = (id: number, fb?: string) => nomes.get(id) || fb || `ID ${id}`;

  for (const h of historico) {
    const r = h?.raw ?? {};
    const id = String(r.id ?? h.advbox_id ?? "");
    if (!id) continue;
    const users: any[] = Array.isArray(r.users) ? r.users : [];
    const clientes = (r.lawsuit?.customers ?? []).map((c: any) => c?.name).filter(Boolean).join(", ");
    const resp = users.map((u) => u?.name).filter(Boolean).join(", ");
    for (const u of users) {
      const uid = Number(u?.user_id);
      if (!uid) continue;
      porChave.set(`${id}:${uid}`, {
        taskId: id, colaboradorId: uid, colaborador: nome(uid, u?.name),
        cliente: clientes, processo: r.lawsuit?.process_number || "",
        tarefa: r.task || h.title || "", responsaveis: resp,
        prazo: dia(r.date_deadline), criadaEm: dia(r.created_at) || dia(r.date),
        concluidaEm: dia(u?.completed),
      });
    }
  }

  for (const c of cache) {
    const id = String(c.advbox_task_id ?? "");
    const ids: number[] = (c.responsible_user_ids ?? []).map(Number).filter(Boolean);
    for (const uid of ids) {
      const ant = porChave.get(`${id}:${uid}`);
      porChave.set(`${id}:${uid}`, {
        taskId: id, colaboradorId: uid, colaborador: nome(uid, ant?.colaborador),
        cliente: c.customers_display || ant?.cliente || "",
        processo: c.process_number || ant?.processo || "",
        tarefa: c.task || ant?.tarefa || "",
        responsaveis: ids.map((i) => nome(i)).join(", "),
        prazo: dia(c.date_deadline), criadaEm: dia(c.created_at_advbox) || ant?.criadaEm || null,
        concluidaEm: c.status && c.status !== "pending" ? (ant?.concluidaEm ?? dia(c.synced_at)) : null,
      });
    }
  }
  return [...porChave.values()];
}

/** Data usada para enquadrar a tarefa no período. */
export function dataReferencia(l: LinhaRelatorio): string | null {
  return l.concluidaEm || l.prazo || l.criadaEm;
}

export function filtrarLinhas(
  linhas: LinhaRelatorio[],
  f: { colaboradorId: number | null; status: FiltroStatus; periodo: Periodo },
  hoje: string,
): LinhaRelatorio[] {
  return linhas.filter((l) => {
    if (f.colaboradorId && l.colaboradorId !== f.colaboradorId) return false;
    const s = situacao(l, hoje);
    if (f.status === "pendentes" && s !== "pendente" && s !== "sem_prazo") return false;
    if (f.status === "atrasadas" && s !== "atrasada") return false;
    if (f.status === "concluidas" && s !== "concluida") return false;
    if (f.status === "sem_prazo" && s !== "sem_prazo") return false;
    if (f.periodo.de || f.periodo.ate) {
      const d = dataReferencia(l);
      if (!d) return false;
      if (f.periodo.de && d < f.periodo.de) return false;
      if (f.periodo.ate && d > f.periodo.ate) return false;
    }
    return true;
  }).sort((a, b) =>
    a.colaborador.localeCompare(b.colaborador) || (a.prazo || "9999").localeCompare(b.prazo || "9999"));
}

export function periodoMes(ano: number, mes: number): Periodo {
  const fim = new Date(Date.UTC(ano, mes, 0)).getUTCDate();
  const m = String(mes).padStart(2, "0");
  return { de: `${ano}-${m}-01`, ate: `${ano}-${m}-${String(fim).padStart(2, "0")}` };
}
export const periodoAno = (ano: number): Periodo => ({ de: `${ano}-01-01`, ate: `${ano}-12-31` });

export function indicadores(linhas: LinhaRelatorio[], hoje: string) {
  const r = { total: linhas.length, pendentes: 0, atrasadas: 0, concluidas: 0, sem_prazo: 0 };
  for (const l of linhas) {
    const s = situacao(l, hoje);
    if (s === "pendente") r.pendentes++;
    else if (s === "atrasada") r.atrasadas++;
    else if (s === "concluida") r.concluidas++;
    else r.sem_prazo++;
  }
  return r;
}

const br = (d: string | null) => (d ? d.split("-").reverse().join("/") : "sem prazo");

/** Texto para WhatsApp. */
export function mensagemWhatsapp(
  linhas: LinhaRelatorio[], titulo: string, hoje: string, limitePorPessoa = 15,
): string {
  const ind = indicadores(linhas, hoje);
  const out = [
    `📋 *${titulo}*`, `Gerado em ${br(hoje)}`, "",
    `Total: ${ind.total} | ✅ Concluídas: ${ind.concluidas} | ⏳ Pendentes: ${ind.pendentes} | 🔴 Atrasadas: ${ind.atrasadas} | ⚪ Sem prazo: ${ind.sem_prazo}`,
  ];
  const grupos = new Map<string, LinhaRelatorio[]>();
  for (const l of linhas) grupos.set(l.colaborador, [...(grupos.get(l.colaborador) ?? []), l]);
  for (const [nome, ls] of grupos) {
    const i = indicadores(ls, hoje);
    out.push("", `👤 *${nome}* — ${i.total} tarefa(s), ${i.atrasadas} atrasada(s), ${i.concluidas} concluída(s)`);
    for (const l of ls.slice(0, limitePorPessoa)) {
      const s = situacao(l, hoje);
      const ic = s === "concluida" ? "✅" : s === "atrasada" ? "🔴" : s === "sem_prazo" ? "⚪" : "⏳";
      out.push(`${ic} ${l.tarefa}${l.cliente ? ` — ${l.cliente}` : ""} (${br(l.prazo)})`);
    }
    if (ls.length > limitePorPessoa) out.push(`… e mais ${ls.length - limitePorPessoa} tarefa(s)`);
  }
  return out.join("\n");
}
