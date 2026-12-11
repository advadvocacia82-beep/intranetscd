// Carregamento dos dados de tarefas para as funções `tarefas-avisos` e `tarefas-assistente`.
import type { ColaboradorPainel, TarefaPainel } from "./tarefas-painel-core.ts";

export interface ColaboradorAviso extends ColaboradorPainel {
  whatsapp: string | null;
  receber_alertas: boolean | null;
  intranet_user_id: string | null;
}

const CAMPOS = "id, advbox_task_id, task, customers_display, process_number, responsible, responsible_user_ids, " +
  "date_deadline, status, concluida_em, primeira_vez_vista_em, alterado_em, created_at_advbox, created_at, " +
  "local, comments, responsaveis, conclusao_origem, lawsuit_id";

/** Pendentes + concluídas nos últimos `diasConcluidas` dias (paginado: o cache passa de 1000 linhas). */
export async function carregarTarefas(sb: any, diasConcluidas = 45): Promise<TarefaPainel[]> {
  const desde = new Date(Date.now() - diasConcluidas * 86_400_000).toISOString();
  const out: TarefaPainel[] = [];
  for (const filtro of ["pendentes", "concluidas"] as const) {
    for (let de = 0; ; de += 1000) {
      let q = sb.from("advbox_tarefas_cache").select(CAMPOS).order("id", { ascending: true }).range(de, de + 999);
      q = filtro === "pendentes" ? q.neq("status", "completed") : q.eq("status", "completed").gte("concluida_em", desde);
      const { data, error } = await q;
      if (error) throw new Error(`Falha ao ler tarefas: ${error.message}`);
      out.push(...((data || []) as TarefaPainel[]));
      if (!data || data.length < 1000) break;
    }
  }
  return out;
}

/** Colaboradores válidos (ativos na intranet e no ADVBox) com vínculo no ADVBox. */
export async function carregarColaboradores(sb: any): Promise<ColaboradorAviso[]> {
  const { data, error } = await sb
    .from("colaboradores_advbox")
    .select("id, nome, advbox_user_id, whatsapp, receber_alertas, intranet_user_id, ativo, advbox_ativo, intranet_ativo")
    .order("nome");
  if (error) throw new Error(`Falha ao ler colaboradores: ${error.message}`);
  return ((data || []) as any[])
    .filter((c) => c.ativo && c.advbox_ativo && c.intranet_ativo && c.advbox_user_id)
    .map((c) => ({
      id: c.id, nome: c.nome, advbox_user_id: Number(c.advbox_user_id), whatsapp: c.whatsapp,
      receber_alertas: c.receber_alertas, intranet_user_id: c.intranet_user_id,
    }));
}

export async function carregarFeriados(sb: any): Promise<string[]> {
  const { data } = await sb.from("tarefas_feriados").select("data");
  return ((data || []) as any[]).map((f) => String(f.data).slice(0, 10));
}

export async function carregarConfig(sb: any): Promise<any> {
  const { data, error } = await sb.from("tarefas_avisos_config").select("*").eq("id", 1).maybeSingle();
  if (error) throw new Error(`Falha ao ler configuração: ${error.message}`);
  return data;
}

/** Telefone brasileiro para envio (55 + DDD + número) ou null. */
export function telefoneEnvio(raw: unknown): string | null {
  let d = String(raw ?? "").replace(/\D/g, "").replace(/^0+/, "");
  if (!d) return null;
  if (d.startsWith("55") && (d.length === 12 || d.length === 13)) d = d.slice(2);
  if (d.length !== 10 && d.length !== 11) return null;
  return `55${d}`;
}
