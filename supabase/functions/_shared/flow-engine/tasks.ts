// Criação de tarefa no ADVBOX com idempotência em 3 camadas.

import { AdvboxBudgetError, AdvboxFlowClient, AdvboxPermanentError } from '../advbox-client.ts';
import { logEvent, raiseException } from './events.ts';
import { montarContexto, resolverVariaveis, somarDiasUteis, type Step } from './graph.ts';
import type { EngineConfig } from './state.ts';

export interface CriarTarefaCtx {
  supabase: any;
  client: AdvboxFlowClient | null;
  cfg: EngineConfig;
  lawsuitRaw: any;
}

export type ResultadoCriacao = 'criada' | 'simulada' | 'ja_existe' | 'fila' | 'erro';

/**
 * Cria (ou simula) a tarefa da etapa. Idempotência:
 *  1. idempotency_key determinística (run_id:step_key:tentativa_logica);
 *  2. INSERT em flow_run_tasks ANTES do POST — conflito na UNIQUE aborta a criação;
 *  3. gravação do advbox_post_id na mesma linha depois do POST.
 */
export async function criarTarefa(
  ctx: CriarTarefaCtx,
  run: any,
  step: Step,
): Promise<ResultadoCriacao> {
  const { supabase, cfg } = ctx;
  const config = step.config ?? {};
  const idempotencyKey = `${run.id}:${step.step_key}:1`;

  const contexto = montarContexto(ctx.lawsuitRaw, run);
  const titulo = resolverVariaveis(config.advbox_task_nome ?? config.titulo ?? step.step_key, contexto);
  const descricao = resolverVariaveis(config.descricao ?? '', contexto);
  const prazoInterno = config.prazo_interno_dias != null ? somarDiasUteis(Number(config.prazo_interno_dias)) : null;
  const prazoFinal = config.prazo_final_dias != null ? somarDiasUteis(Number(config.prazo_final_dias)) : null;
  const responsavel = config.responsavel_advbox_user_id ?? null;

  // Camada 2 — reserva da linha antes de qualquer chamada externa
  const { data: linha, error: erroInsert } = await supabase
    .from('flow_run_tasks')
    .insert({
      run_id: run.id,
      step_key: step.step_key,
      idempotency_key: idempotencyKey,
      advbox_task_type_id: config.advbox_task_type_id ?? null,
      responsavel_advbox_user_id: responsavel,
      prazo_interno: prazoInterno,
      prazo_final: prazoFinal,
      status: 'pendente_envio',
      tentativas: 0,
    })
    .select('*')
    .maybeSingle();

  if (erroInsert) {
    if (String(erroInsert.code) === '23505' || /duplicate|unique/i.test(erroInsert.message)) {
      return 'ja_existe';
    }
    console.error('[flow-engine] reserva flow_run_tasks', erroInsert.message);
    return 'erro';
  }

  if (!responsavel) {
    await raiseException(supabase, {
      runId: run.id,
      runTaskId: linha.id,
      tipo: 'CONFIG_INVALIDA',
      severidade: 'alta',
      mensagem: `Etapa ${step.step_key} sem responsável ADVBOX configurado`,
      payload: { step_key: step.step_key },
    });
    await supabase.from('flow_run_tasks').update({ status: 'erro', ultimo_erro: 'sem responsável' }).eq('id', linha.id);
    return 'erro';
  }

  const payload: Record<string, unknown> = {
    task: config.advbox_task_type_id ?? titulo,
    lawsuits_id: run.advbox_lawsuit_id,
    users: [responsavel],
    date: new Date().toISOString().slice(0, 10),
    date_deadline: prazoInterno,
    local: titulo,
    notes: `${descricao}\n\n[SCD:${String(run.id).slice(0, 8)}.${step.step_key}]`.trim(),
    urgent: config.prioridade === 'urgente' ? 1 : 0,
    important: config.prioridade === 'alta' || config.prioridade === 'urgente' ? 1 : 0,
  };

  // Modo seguro: simulação NÃO chama POST
  if (cfg.modo !== 'ativo' || !ctx.client) {
    await supabase
      .from('flow_run_tasks')
      .update({ status: 'simulada', simulado: true, payload_enviado: payload, criado_em: new Date().toISOString() })
      .eq('id', linha.id);
    await logEvent(supabase, run.id, 'tarefa_simulada', { step_key: step.step_key, payload });
    return 'simulada';
  }

  if (ctx.client.budgetRestante <= 0) {
    await logEvent(supabase, run.id, 'tarefa_na_fila', { step_key: step.step_key, motivo: 'orcamento_rate_limit' });
    return 'fila';
  }

  try {
    const resposta = await ctx.client.post('posts', payload);
    const postId = Number(resposta?.id ?? resposta?.data?.id ?? 0) || null;

    // Camada 3 — vínculo
    const { error: erroVinculo } = await supabase
      .from('flow_run_tasks')
      .update({
        advbox_post_id: postId,
        status: 'criada',
        criado_em: new Date().toISOString(),
        payload_enviado: payload,
        resposta_advbox: resposta ?? {},
      })
      .eq('id', linha.id);

    if (erroVinculo || !postId) {
      await raiseException(supabase, {
        runId: run.id,
        runTaskId: linha.id,
        tipo: 'TAREFA_CRIADA_SEM_VINCULO',
        severidade: 'alta',
        mensagem: 'Tarefa criada no ADVBOX mas o vínculo local falhou — reconciliar manualmente. NÃO recriar.',
        payload: { payload_enviado: payload, resposta: resposta ?? null, erro: erroVinculo?.message ?? 'id ausente' },
      });
      return 'erro';
    }

    await logEvent(supabase, run.id, 'tarefa_criada', { step_key: step.step_key, advbox_post_id: postId });
    return 'criada';
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    const permanente = e instanceof AdvboxPermanentError;
    const orcamento = e instanceof AdvboxBudgetError;

    await supabase
      .from('flow_run_tasks')
      .update({
        status: orcamento ? 'pendente_envio' : 'erro',
        tentativas: (linha.tentativas ?? 0) + 1,
        ultimo_erro: msg.slice(0, 500),
        payload_enviado: payload,
      })
      .eq('id', linha.id);

    if (orcamento) {
      await logEvent(supabase, run.id, 'tarefa_na_fila', { step_key: step.step_key, motivo: 'orcamento_rate_limit' });
      return 'fila';
    }

    await raiseException(supabase, {
      runId: run.id,
      runTaskId: linha.id,
      tipo: permanente ? 'FALHA_CRIACAO_TAREFA' : 'FALHA_API_ADVBOX',
      severidade: 'alta',
      mensagem: msg,
      payload: { step_key: step.step_key, payload_enviado: payload, permanente },
    });
    return 'erro';
  }
}
