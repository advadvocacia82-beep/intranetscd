// Linha do tempo (append-only) e fila de exceções do motor.

export type TipoExcecao =
  | 'MULTIPLOS_FLUXOS'
  | 'AGUARDANDO_CLASSIFICACAO'
  | 'TAREFA_CRIADA_SEM_VINCULO'
  | 'TAREFA_REMOVIDA'
  | 'FALHA_CRIACAO_TAREFA'
  | 'CONFIG_INVALIDA'
  | 'DESTINO_INEXISTENTE'
  | 'PRAZO_ESTOURADO'
  | 'FALHA_API_ADVBOX'
  // Etapa 4 — classificação e nomes consolidados na tela de Exceções
  | 'ERRO_API'
  | 'USUARIO_NAO_ENCONTRADO'
  | 'PROCESSO_SEM_FLUXO'
  | 'BAIXA_CONFIANCA'
  | 'NAO_CLASSIFICADO'
  | 'CONCLUSAO_SEM_TEXTO'
  | 'IA_INDISPONIVEL'
  | 'FLUXO_QUEBRADO'
  | 'DADOS_INCONSISTENTES';

export async function logEvent(
  supabase: any,
  runId: string,
  tipo: string,
  payload: Record<string, unknown> = {},
): Promise<void> {
  const { error } = await supabase.from('flow_run_events').insert({ run_id: runId, tipo, payload });
  if (error) console.error('[flow-engine] logEvent', tipo, error.message);
  console.log(JSON.stringify({ fonte: 'flow-engine', evento: tipo, run_id: runId, ...payload }));
}

export async function raiseException(
  supabase: any,
  args: {
    runId?: string | null;
    runTaskId?: string | null;
    tipo: TipoExcecao;
    severidade?: 'baixa' | 'media' | 'alta';
    mensagem: string;
    payload?: Record<string, unknown>;
    /** Pausa a run naquela etapa (padrão: true quando há runId). */
    pausarRun?: boolean;
  },
): Promise<void> {
  const { error } = await supabase.from('flow_exceptions').insert({
    run_id: args.runId ?? null,
    run_task_id: args.runTaskId ?? null,
    tipo: args.tipo,
    severidade: args.severidade ?? 'media',
    mensagem: args.mensagem.slice(0, 2000),
    payload: args.payload ?? {},
  });
  if (error) console.error('[flow-engine] raiseException', args.tipo, error.message);

  const pausar = args.pausarRun ?? Boolean(args.runId);
  if (args.runId && pausar) {
    await supabase.from('flow_runs').update({ status: 'em_excecao' }).eq('id', args.runId);
    await logEvent(supabase, args.runId, 'excecao_aberta', {
      tipo: args.tipo,
      mensagem: args.mensagem.slice(0, 300),
    });
  }
  console.error(
    JSON.stringify({ fonte: 'flow-engine', evento: 'excecao', tipo: args.tipo, run_id: args.runId ?? null, mensagem: args.mensagem.slice(0, 300) }),
  );
}
