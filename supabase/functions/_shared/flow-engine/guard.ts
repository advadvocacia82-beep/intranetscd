// Proteções do motor: limite de tarefas por hora e pausa automática com aviso à administração.
//
// Regra: se o motor criar mais tarefas por hora do que o limite configurado, ele PAUSA a si mesmo
// e avisa os administradores. Nada é apagado; as execuções apenas param de andar até alguém liberar.

export interface LimiteHoraResultado {
  excedeu: boolean;
  criadasUltimaHora: number;
  limite: number;
}

export async function verificarLimitePorHora(
  supabase: any,
  limite: number,
): Promise<LimiteHoraResultado> {
  const desde = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const { count, error } = await supabase
    .from('flow_run_tasks')
    .select('id', { count: 'exact', head: true })
    .gte('criado_em', desde)
    .in('status', ['criada', 'simulada']);

  if (error) {
    console.error('[flow-engine] verificarLimitePorHora', error.message);
    return { excedeu: false, criadasUltimaHora: 0, limite };
  }

  const criadas = count ?? 0;
  return { excedeu: limite > 0 && criadas >= limite, criadasUltimaHora: criadas, limite };
}

/** Pausa o motor gravando o motivo e avisa administradores (uma vez por hora, no máximo). */
export async function pausarMotor(
  supabase: any,
  motivo: string,
  detalhes: Record<string, unknown>,
): Promise<void> {
  const agora = new Date().toISOString();

  await supabase
    .from('flow_engine_config')
    .update({ pausado_em: agora, pausa_motivo: motivo, updated_at: agora })
    .eq('id', 'default');

  await supabase.from('flow_audit_log').insert({
    acao: 'motor_pausado_automaticamente',
    entidade: 'flow_engine_config',
    entidade_id: 'default',
    detalhes,
    justificativa: motivo,
  });

  // Avisa a administração no máximo uma vez por hora
  const { data: cfg } = await supabase
    .from('flow_engine_config')
    .select('alerta_ultimo_em')
    .eq('id', 'default')
    .maybeSingle();

  const ultimo = cfg?.alerta_ultimo_em ? new Date(cfg.alerta_ultimo_em).getTime() : 0;
  if (Date.now() - ultimo < 60 * 60 * 1000) return;

  const { data: admins } = await supabase.from('user_roles').select('user_id').eq('role', 'admin');
  const linhas = (admins ?? []).map((a: { user_id: string }) => ({
    user_id: a.user_id,
    type: 'automacao',
    title: 'Automação de fluxos foi pausada',
    body: motivo,
    link: '/automacao',
    metadata: detalhes,
  }));
  if (linhas.length > 0) await supabase.from('notifications').insert(linhas);

  await supabase
    .from('flow_engine_config')
    .update({ alerta_ultimo_em: agora })
    .eq('id', 'default');
}
