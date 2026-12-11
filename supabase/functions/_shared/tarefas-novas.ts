import { ehTarefaReal, estaConcluida, type TarefaPainel } from "./tarefas-painel-core.ts";

// Primeira detecção, nunca o estoque anterior à ativação dos avisos.
export function novaAvisavel(tarefa: TarefaPainel, desde: unknown, agora: number): boolean {
  const inicio = Date.parse(String(desde || ""));
  const vista = Date.parse(String(tarefa.primeira_vez_vista_em || ""));
  return ehTarefaReal(tarefa) && !estaConcluida(tarefa)
    && Number.isFinite(inicio) && Number.isFinite(vista)
    && vista > inicio && vista > agora - 3 * 86_400_000 && vista <= agora;
}

// A coleta acorda o emissor; a configuração e a trava por tarefa continuam no servidor.
export async function avisarNovasAposColeta(
  sb: any, url: string, credencial: string, enviar: typeof fetch = fetch,
): Promise<void> {
  const { data, error } = await sb.from("tarefas_avisos_config")
    .select("ativo,aviso_nova").eq("id", 1).maybeSingle();
  if (error) throw new Error(`Configuração de avisos: ${error.message}`);
  if (!data?.ativo || !data?.aviso_nova) return;
  const controle = new AbortController();
  const limite = setTimeout(() => controle.abort(), 20_000);
  try {
    const resposta = await enviar(`${url}/functions/v1/tarefas-avisos`, {
      method: "POST",
      headers: { Authorization: `Bearer ${credencial}`, "Content-Type": "application/json" },
      body: JSON.stringify({ acao: "nova_detectada" }),
      signal: controle.signal,
    });
    const resultado = await resposta.json();
    if (!resposta.ok || resultado.ok === false) throw new Error(`Aviso imediato: ${resultado.erro || resultado.error || resposta.status}`);
  } finally {
    clearTimeout(limite);
  }
}