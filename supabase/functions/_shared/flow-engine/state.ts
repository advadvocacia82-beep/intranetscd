// Estado do motor: configuração global (modo seguro), lease do tick e orçamento de chamadas.

export const ESCOPO_MOTOR = 'flow-engine';

export type ModoMotor = 'desligado' | 'simulacao' | 'ativo';

export interface EngineConfig {
  modo: ModoMotor;
  max_novos_processos_por_tick: number;
  max_tarefas_criadas_por_tick: number;
  orcamento_chamadas_por_janela: number;
  delay_between_requests_ms: number;
  lease_seconds: number;
  pausado_em: string | null;
  pausa_motivo: string | null;
  /** Etapa 4 — classificação por IA */
  limiar_confianca: number;
  max_classificacoes_por_tick: number;
  modelo_ia: string | null;
  ia_timeout_ms: number;
  /** Proteção: máximo de tarefas que o motor pode criar por hora antes de se pausar. */
  max_tarefas_por_hora: number;
}

const PADRAO: EngineConfig = {
  modo: 'simulacao',
  max_novos_processos_por_tick: 25,
  max_tarefas_criadas_por_tick: 10,
  orcamento_chamadas_por_janela: 20,
  delay_between_requests_ms: 2000,
  lease_seconds: 240,
  pausado_em: null,
  pausa_motivo: null,
  limiar_confianca: 0.75,
  max_classificacoes_por_tick: 20,
  modelo_ia: null,
  ia_timeout_ms: 20000,
  max_tarefas_por_hora: 50,
};

export async function getEngineConfig(supabase: any): Promise<EngineConfig> {
  const { data, error } = await supabase
    .from('flow_engine_config')
    .select('*')
    .eq('id', 'default')
    .maybeSingle();
  if (error) console.error('[flow-engine] getEngineConfig', error.message);
  return { ...PADRAO, ...(data ?? {}) } as EngineConfig;
}

export interface SyncState {
  id: string;
  last_offset: number | null;
  last_seen_advbox_id: number | null;
  last_processed_at: string | null;
  chamadas_janela: number;
  janela_inicio: string | null;
  cursor_extra: Record<string, unknown> | null;
}

export async function getSyncState(supabase: any): Promise<SyncState> {
  const { data } = await supabase
    .from('flow_sync_state')
    .select('*')
    .eq('id', ESCOPO_MOTOR)
    .maybeSingle();
  if (data) return data as SyncState;
  const novo = { id: ESCOPO_MOTOR, chamadas_janela: 0, janela_inicio: new Date().toISOString() };
  await supabase.from('flow_sync_state').insert(novo);
  return { ...novo, last_offset: null, last_seen_advbox_id: null, last_processed_at: null, cursor_extra: {} } as SyncState;
}

/**
 * Lease com expiração: garante um único tick por vez. Retorna null quando outro tick detém o lease.
 * A troca é atômica porque o UPDATE condiciona em `lock_expires_at` já vencido (ou nulo).
 */
export async function acquireLease(
  supabase: any,
  tickId: string,
  leaseSeconds: number,
): Promise<SyncState | null> {
  await getSyncState(supabase);
  const agora = new Date();
  const expira = new Date(agora.getTime() + leaseSeconds * 1000).toISOString();

  const { error } = await supabase
    .from('flow_sync_state')
    .update({ lock_holder: tickId, lock_expires_at: expira, updated_at: agora.toISOString() })
    .eq('id', ESCOPO_MOTOR)
    .or(`lock_expires_at.is.null,lock_expires_at.lt.${agora.toISOString()}`);

  if (error) {
    console.error('[flow-engine] acquireLease', error.message);
    return null;
  }

  // Confere quem realmente ficou com o lease (o UPDATE condicional é atômico)
  const { data: atual } = await supabase
    .from('flow_sync_state')
    .select('*')
    .eq('id', ESCOPO_MOTOR)
    .maybeSingle();

  if (!atual || atual.lock_holder !== tickId) return null;
  return atual as SyncState;
}


export async function releaseLease(
  supabase: any,
  tickId: string,
  resumo: {
    status: string;
    mensagem: string;
    duracao_ms: number;
    itens_processados: number;
    chamadas_janela: number;
    janela_inicio: string | null;
    cursor_extra?: Record<string, unknown>;
    last_seen_advbox_id?: number | null;
  },
): Promise<void> {
  const patch: Record<string, unknown> = {
    lock_holder: null,
    lock_expires_at: null,
    last_run_at: new Date().toISOString(),
    last_run_status: resumo.status,
    last_run_message: resumo.mensagem.slice(0, 1000),
    duracao_ms: resumo.duracao_ms,
    itens_processados: resumo.itens_processados,
    chamadas_janela: resumo.chamadas_janela,
    janela_inicio: resumo.janela_inicio,
    last_processed_at: new Date().toISOString(),
  };
  if (resumo.cursor_extra) patch.cursor_extra = resumo.cursor_extra;
  if (resumo.last_seen_advbox_id !== undefined) patch.last_seen_advbox_id = resumo.last_seen_advbox_id;

  const { error } = await supabase
    .from('flow_sync_state')
    .update(patch)
    .eq('id', ESCOPO_MOTOR)
    .eq('lock_holder', tickId);
  // se o lease já expirou e outro tick assumiu, apenas registra
  if (error) console.error('[flow-engine] releaseLease', error.message);
}

/**
 * Janela de rate limit: reinicia o contador quando a janela de 1 minuto virou.
 */
export function resolverJanela(state: SyncState): { chamadas: number; janelaInicio: string } {
  const agora = Date.now();
  const inicio = state.janela_inicio ? new Date(state.janela_inicio).getTime() : 0;
  if (!inicio || agora - inicio > 60_000) {
    return { chamadas: 0, janelaInicio: new Date(agora).toISOString() };
  }
  return { chamadas: state.chamadas_janela ?? 0, janelaInicio: state.janela_inicio! };
}
