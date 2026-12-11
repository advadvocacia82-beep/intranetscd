// Envio de WhatsApp das rotinas de tarefas (instância do Escritório; grupos pela Comercial).
// Todo envio é registrado em `notificacoes_tarefas` com chave única ANTES de sair: o mesmo
// aviso/relatório nunca é enviado duas vezes.
import { getZapiCredentials, zapiCall, ZapiConfigError } from "./zapi-client.ts";

export interface EnvioTarefas {
  tipo: string;
  chave: string;
  colaborador_id: string | null;
  destino: string;           // telefone ou id do grupo
  grupo: boolean;
  mensagem: string;
  tarefa_ids: string[];
  data_ref: string;
}

export async function enviarWhatsApp(destino: string, mensagem: string, grupo: boolean): Promise<{ ok: boolean; erro?: string }> {
  let creds;
  try { creds = getZapiCredentials(grupo ? "comercial" : "atendimento"); }
  catch (e) {
    if (e instanceof ZapiConfigError) return { ok: false, erro: e.message };
    throw e;
  }
  const r = await zapiCall(creds, "/send-text", { body: { phone: destino, message: mensagem } });
  const id = (r.data as any)?.messageId || (r.data as any)?.id || (r.data as any)?.zaapId;
  return r.ok && id ? { ok: true } : { ok: false, erro: r.error || "Z-API não confirmou o envio" };
}

export async function instanciaConectada(grupo: boolean): Promise<boolean> {
  try {
    const st = await zapiCall(getZapiCredentials(grupo ? "comercial" : "atendimento"), "/status");
    return !!(st.data as any)?.connected;
  } catch {
    return false;
  }
}

/** Registra com chave única ANTES de enviar (duplicado = não envia) e grava o resultado. */
export async function registrarEEnviar(
  sb: any, e: EnvioTarefas, modoTeste: boolean, userId: string | null,
): Promise<{ ok: boolean; duplicado?: boolean; id?: string; erro?: string }> {
  const { data: reg, error } = await sb.from("notificacoes_tarefas").insert({
    chave: e.chave, tipo: e.tipo, colaborador_id: e.colaborador_id, destino: e.destino,
    tarefa_id: e.tarefa_ids[0] ?? null, tarefa_ids: e.tarefa_ids, modo_teste: modoTeste,
    mensagem: e.mensagem, status_envio: "pendente", data_ref: e.data_ref, criado_por: userId,
  }).select("id").single();
  if (error) {
    if ((error as any).code === "23505") return { ok: false, duplicado: true };
    return { ok: false, erro: error.message };
  }
  const r = await enviarWhatsApp(e.destino, e.mensagem, e.grupo);
  await sb.from("notificacoes_tarefas").update({
    status_envio: r.ok ? "enviado" : "erro", erro: r.ok ? null : r.erro, enviado_em: r.ok ? new Date().toISOString() : null,
  }).eq("id", reg.id);
  return { ok: r.ok, id: reg.id, erro: r.erro };
}
