-- ─────────────────────────────────────────────────────────────
-- Etapa 5: visibilidade, auditoria e proteção da produção
-- ─────────────────────────────────────────────────────────────

ALTER TABLE public.flow_engine_config
  ADD COLUMN IF NOT EXISTS max_tarefas_por_hora integer NOT NULL DEFAULT 50,
  ADD COLUMN IF NOT EXISTS alerta_ultimo_em timestamptz;

-- Auditoria do módulo
CREATE TABLE IF NOT EXISTS public.flow_audit_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  acao text NOT NULL,
  entidade text NOT NULL,
  entidade_id text,
  entidade_nome text,
  detalhes jsonb NOT NULL DEFAULT '{}'::jsonb,
  justificativa text,
  actor_id uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS flow_audit_log_created_idx ON public.flow_audit_log (created_at DESC);
CREATE INDEX IF NOT EXISTS flow_audit_log_entidade_idx ON public.flow_audit_log (entidade, entidade_id);

GRANT SELECT, INSERT ON public.flow_audit_log TO authenticated;
GRANT ALL ON public.flow_audit_log TO service_role;
ALTER TABLE public.flow_audit_log ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS flow_audit_log_read ON public.flow_audit_log;
CREATE POLICY flow_audit_log_read ON public.flow_audit_log
  FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'advogado'));

DROP POLICY IF EXISTS flow_audit_log_insert ON public.flow_audit_log;
CREATE POLICY flow_audit_log_insert ON public.flow_audit_log
  FOR INSERT TO authenticated
  WITH CHECK (public.is_approved(auth.uid()) AND actor_id = auth.uid());

-- ── Perfis do módulo ───────────────────────────────────────
-- Administrador: tudo. Advogado (coordenação): acompanha e resolve. Demais: só o que é seu.
CREATE OR REPLACE FUNCTION public.flow_pode_operar(_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.has_role(_user_id, 'admin') OR public.has_role(_user_id, 'advogado');
$$;

CREATE OR REPLACE FUNCTION public.flow_advbox_ids(_user_id uuid)
RETURNS bigint[] LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT COALESCE(
    array_agg(DISTINCT x) FILTER (WHERE x IS NOT NULL),
    ARRAY[]::bigint[]
  )
  FROM (
    SELECT m.advbox_id::bigint AS x FROM public.advbox_users_map m WHERE m.user_id = _user_id
    UNION
    SELECT c.advbox_user_id::bigint FROM public.colaboradores_advbox c
    JOIN public.profiles p ON lower(p.user_id::text) = lower(p.user_id::text)
    WHERE p.user_id = _user_id AND c.email IS NOT NULL
      AND lower(c.email) = lower((SELECT u.email FROM auth.users u WHERE u.id = _user_id))
  ) s;
$$;

CREATE OR REPLACE FUNCTION public.flow_run_visivel(_user_id uuid, _run_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.flow_pode_operar(_user_id)
     OR EXISTS (
          SELECT 1 FROM public.flow_run_tasks t
          WHERE t.run_id = _run_id
            AND t.responsavel_advbox_user_id = ANY (public.flow_advbox_ids(_user_id))
        );
$$;

-- Leitura por perfil
DROP POLICY IF EXISTS flow_runs_read ON public.flow_runs;
CREATE POLICY flow_runs_read ON public.flow_runs
  FOR SELECT TO authenticated
  USING (public.is_approved(auth.uid()) AND public.flow_run_visivel(auth.uid(), id));

DROP POLICY IF EXISTS flow_run_tasks_read ON public.flow_run_tasks;
CREATE POLICY flow_run_tasks_read ON public.flow_run_tasks
  FOR SELECT TO authenticated
  USING (public.is_approved(auth.uid()) AND public.flow_run_visivel(auth.uid(), run_id));

DROP POLICY IF EXISTS flow_run_events_read ON public.flow_run_events;
CREATE POLICY flow_run_events_read ON public.flow_run_events
  FOR SELECT TO authenticated
  USING (public.is_approved(auth.uid()) AND public.flow_run_visivel(auth.uid(), run_id));

DROP POLICY IF EXISTS flow_exceptions_read ON public.flow_exceptions;
CREATE POLICY flow_exceptions_read ON public.flow_exceptions
  FOR SELECT TO authenticated
  USING (public.is_approved(auth.uid()) AND public.flow_run_visivel(auth.uid(), run_id));

DROP POLICY IF EXISTS flow_exceptions_admin_update ON public.flow_exceptions;
CREATE POLICY flow_exceptions_operar_update ON public.flow_exceptions
  FOR UPDATE TO authenticated
  USING (public.flow_pode_operar(auth.uid()));

-- ── Tela de Execuções: paginação no servidor ───────────────
CREATE OR REPLACE FUNCTION public.flow_execucoes_listar(
  p_pagina integer DEFAULT 1,
  p_tamanho integer DEFAULT 50,
  p_ordenar text DEFAULT 'atualizacao',
  p_direcao text DEFAULT 'desc',
  p_flow_id uuid DEFAULT NULL,
  p_area text DEFAULT NULL,
  p_status text DEFAULT NULL,
  p_responsavel bigint DEFAULT NULL,
  p_de date DEFAULT NULL,
  p_ate date DEFAULT NULL,
  p_busca text DEFAULT NULL,
  p_atrasadas boolean DEFAULT false,
  p_em_excecao boolean DEFAULT false,
  p_paradas_dias integer DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_tudo boolean := public.flow_pode_operar(v_uid);
  v_ids bigint[] := public.flow_advbox_ids(v_uid);
  v_off integer := GREATEST(p_pagina, 1) - 1;
  v_lim integer := LEAST(GREATEST(p_tamanho, 1), 200);
  v_total integer;
  v_rows jsonb;
BEGIN
  IF v_uid IS NULL OR NOT public.is_approved(v_uid) THEN
    RETURN jsonb_build_object('total', 0, 'linhas', '[]'::jsonb);
  END IF;

  CREATE TEMP TABLE IF NOT EXISTS _tmp_exec (x int) ON COMMIT DROP;

  WITH atual AS (
    SELECT DISTINCT ON (t.run_id)
           t.run_id, t.id AS task_id, t.step_key, t.responsavel_advbox_user_id,
           t.prazo_interno, t.prazo_final, t.status AS task_status, t.criado_em,
           t.concluido_em
    FROM public.flow_run_tasks t
    ORDER BY t.run_id, t.criado_em DESC NULLS LAST, t.created_at DESC
  ),
  exc AS (
    SELECT run_id, count(*)::int AS abertas
    FROM public.flow_exceptions WHERE status = 'aberta' GROUP BY run_id
  ),
  base AS (
    SELECT
      r.id, r.flow_id, r.version_id, r.status::text AS status,
      r.processo_numero, r.cliente_nome, r.current_step_key,
      r.iniciado_em, r.concluido_em, r.updated_at,
      d.nome AS fluxo_nome, d.area AS area,
      v.numero_versao,
      a.task_id, a.step_key AS tarefa_step_key, a.responsavel_advbox_user_id,
      a.prazo_interno, a.prazo_final, a.task_status,
      COALESCE(e.abertas, 0) AS excecoes_abertas,
      COALESCE(cb.nome, NULL) AS responsavel_nome
    FROM public.flow_runs r
    LEFT JOIN public.flow_definitions d ON d.id = r.flow_id
    LEFT JOIN public.flow_versions v ON v.id = r.version_id
    LEFT JOIN atual a ON a.run_id = r.id
    LEFT JOIN exc e ON e.run_id = r.id
    LEFT JOIN public.colaboradores_advbox cb ON cb.advbox_user_id = a.responsavel_advbox_user_id
    WHERE (v_tudo OR EXISTS (
            SELECT 1 FROM public.flow_run_tasks t2
            WHERE t2.run_id = r.id AND t2.responsavel_advbox_user_id = ANY (v_ids)))
      AND (p_flow_id IS NULL OR r.flow_id = p_flow_id)
      AND (p_area IS NULL OR d.area = p_area)
      AND (p_status IS NULL OR r.status::text = p_status)
      AND (p_responsavel IS NULL OR a.responsavel_advbox_user_id = p_responsavel)
      AND (p_de IS NULL OR r.iniciado_em >= p_de::timestamptz)
      AND (p_ate IS NULL OR r.iniciado_em < (p_ate + 1)::timestamptz)
      AND (p_busca IS NULL OR p_busca = '' OR
           r.cliente_nome ILIKE '%' || p_busca || '%' OR
           r.processo_numero ILIKE '%' || p_busca || '%')
      AND (NOT p_atrasadas OR (a.prazo_final IS NOT NULL AND a.prazo_final < CURRENT_DATE))
      AND (NOT p_em_excecao OR COALESCE(e.abertas, 0) > 0)
      AND (p_paradas_dias IS NULL OR r.updated_at < now() - (p_paradas_dias || ' days')::interval)
  )
  SELECT count(*)::int INTO v_total FROM base;

  WITH atual AS (
    SELECT DISTINCT ON (t.run_id)
           t.run_id, t.id AS task_id, t.step_key, t.responsavel_advbox_user_id,
           t.prazo_interno, t.prazo_final, t.status AS task_status, t.criado_em
    FROM public.flow_run_tasks t
    ORDER BY t.run_id, t.criado_em DESC NULLS LAST, t.created_at DESC
  ),
  exc AS (
    SELECT run_id, count(*)::int AS abertas
    FROM public.flow_exceptions WHERE status = 'aberta' GROUP BY run_id
  ),
  base AS (
    SELECT
      r.id, r.flow_id, r.version_id, r.status::text AS status,
      r.processo_numero, r.cliente_nome, r.current_step_key,
      r.iniciado_em, r.concluido_em, r.updated_at,
      d.nome AS fluxo_nome, d.area AS area,
      v.numero_versao,
      a.step_key AS tarefa_step_key, a.responsavel_advbox_user_id,
      a.prazo_interno, a.prazo_final, a.task_status,
      COALESCE(e.abertas, 0) AS excecoes_abertas,
      cb.nome AS responsavel_nome
    FROM public.flow_runs r
    LEFT JOIN public.flow_definitions d ON d.id = r.flow_id
    LEFT JOIN public.flow_versions v ON v.id = r.version_id
    LEFT JOIN atual a ON a.run_id = r.id
    LEFT JOIN exc e ON e.run_id = r.id
    LEFT JOIN public.colaboradores_advbox cb ON cb.advbox_user_id = a.responsavel_advbox_user_id
    WHERE (v_tudo OR EXISTS (
            SELECT 1 FROM public.flow_run_tasks t2
            WHERE t2.run_id = r.id AND t2.responsavel_advbox_user_id = ANY (v_ids)))
      AND (p_flow_id IS NULL OR r.flow_id = p_flow_id)
      AND (p_area IS NULL OR d.area = p_area)
      AND (p_status IS NULL OR r.status::text = p_status)
      AND (p_responsavel IS NULL OR a.responsavel_advbox_user_id = p_responsavel)
      AND (p_de IS NULL OR r.iniciado_em >= p_de::timestamptz)
      AND (p_ate IS NULL OR r.iniciado_em < (p_ate + 1)::timestamptz)
      AND (p_busca IS NULL OR p_busca = '' OR
           r.cliente_nome ILIKE '%' || p_busca || '%' OR
           r.processo_numero ILIKE '%' || p_busca || '%')
      AND (NOT p_atrasadas OR (a.prazo_final IS NOT NULL AND a.prazo_final < CURRENT_DATE))
      AND (NOT p_em_excecao OR COALESCE(e.abertas, 0) > 0)
      AND (p_paradas_dias IS NULL OR r.updated_at < now() - (p_paradas_dias || ' days')::interval)
  )
  SELECT COALESCE(jsonb_agg(to_jsonb(o) ORDER BY o.ord), '[]'::jsonb) INTO v_rows
  FROM (
    SELECT b.*, row_number() OVER (
      ORDER BY
        CASE WHEN p_ordenar = 'prazo' AND p_direcao = 'asc' THEN b.prazo_final END ASC NULLS LAST,
        CASE WHEN p_ordenar = 'prazo' AND p_direcao <> 'asc' THEN b.prazo_final END DESC NULLS LAST,
        CASE WHEN p_ordenar = 'status' THEN b.status END ASC,
        CASE WHEN p_ordenar = 'atualizacao' AND p_direcao = 'asc' THEN b.updated_at END ASC,
        CASE WHEN p_ordenar = 'atualizacao' AND p_direcao <> 'asc' THEN b.updated_at END DESC,
        b.updated_at DESC
    ) AS ord
    FROM base b
    ORDER BY ord
    OFFSET v_off * v_lim LIMIT v_lim
  ) o;

  RETURN jsonb_build_object('total', v_total, 'linhas', v_rows);
END;
$$;

GRANT EXECUTE ON FUNCTION public.flow_execucoes_listar(integer,integer,text,text,uuid,text,text,bigint,date,date,text,boolean,boolean,integer) TO authenticated;

-- ── Painel: números reais e séries dos gráficos ────────────
CREATE OR REPLACE FUNCTION public.flow_dashboard_resumo()
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_res jsonb;
BEGIN
  IF v_uid IS NULL OR NOT public.is_approved(v_uid) THEN
    RETURN '{}'::jsonb;
  END IF;

  SELECT jsonb_build_object(
    'fluxos_ativos', (SELECT count(*) FROM public.flow_definitions WHERE status = 'ativo'),
    'processos_em_automacao', (SELECT count(*) FROM public.flow_runs WHERE status = 'ativo'),
    'por_fluxo', (
      SELECT COALESCE(jsonb_agg(jsonb_build_object('fluxo', d.nome, 'total', x.total) ORDER BY x.total DESC), '[]'::jsonb)
      FROM (SELECT flow_id, count(*)::int AS total FROM public.flow_runs WHERE status = 'ativo' GROUP BY flow_id) x
      JOIN public.flow_definitions d ON d.id = x.flow_id
    ),
    'tarefas_hoje', (SELECT count(*) FROM public.flow_run_tasks WHERE criado_em >= date_trunc('day', now())),
    'tarefas_semana', (SELECT count(*) FROM public.flow_run_tasks WHERE criado_em >= now() - interval '7 days'),
    'tarefas_ultima_hora', (SELECT count(*) FROM public.flow_run_tasks WHERE criado_em >= now() - interval '1 hour'),
    'aguardando', (SELECT count(*) FROM public.flow_run_tasks WHERE concluido_em IS NULL AND status IN ('criada','simulada','pendente_envio')),
    'atrasadas_interno', (SELECT count(*) FROM public.flow_run_tasks WHERE concluido_em IS NULL AND prazo_interno IS NOT NULL AND prazo_interno < CURRENT_DATE),
    'atrasadas_final', (SELECT count(*) FROM public.flow_run_tasks WHERE concluido_em IS NULL AND prazo_final IS NOT NULL AND prazo_final < CURRENT_DATE),
    'processos_sem_fluxo', (SELECT count(*) FROM public.flow_lawsuits_sem_fluxo),
    'erros_integracao_24h', (SELECT count(*) FROM public.flow_api_calls WHERE ok = false AND created_at >= now() - interval '24 hours'),
    'excecoes_por_tipo', (
      SELECT COALESCE(jsonb_agg(jsonb_build_object('tipo', tipo, 'total', total) ORDER BY total DESC), '[]'::jsonb)
      FROM (SELECT tipo, count(*)::int AS total FROM public.flow_exceptions WHERE status = 'aberta' GROUP BY tipo) t
    ),
    'motor', (
      SELECT jsonb_build_object(
        'modo', c.modo, 'pausado_em', c.pausado_em, 'pausa_motivo', c.pausa_motivo,
        'max_tarefas_por_hora', c.max_tarefas_por_hora,
        'orcamento_janela', c.orcamento_chamadas_por_janela
      ) FROM public.flow_engine_config c WHERE c.id = 'default'
    ),
    'sync', (
      SELECT jsonb_build_object(
        'last_run_at', s.last_run_at, 'last_run_status', s.last_run_status,
        'duracao_ms', s.duracao_ms, 'itens_processados', s.itens_processados,
        'chamadas_janela', s.chamadas_janela, 'janela_inicio', s.janela_inicio
      ) FROM public.flow_sync_state s WHERE s.id = 'flow-engine'
    ),
    'chamadas_ultima_hora', (SELECT count(*) FROM public.flow_api_calls WHERE created_at >= now() - interval '1 hour'),
    'serie_tarefas', (
      SELECT COALESCE(jsonb_agg(jsonb_build_object('dia', dia, 'total', total) ORDER BY dia), '[]'::jsonb)
      FROM (
        SELECT to_char(date_trunc('day', criado_em), 'YYYY-MM-DD') AS dia, count(*)::int AS total
        FROM public.flow_run_tasks
        WHERE criado_em >= now() - interval '30 days'
        GROUP BY 1
      ) s
    ),
    'tempo_medio_etapa', (
      SELECT COALESCE(jsonb_agg(jsonb_build_object('fluxo', fluxo, 'etapa', etapa, 'horas', horas) ORDER BY horas DESC), '[]'::jsonb)
      FROM (
        SELECT d.nome AS fluxo, t.step_key AS etapa,
               round(avg(EXTRACT(EPOCH FROM (t.concluido_em - t.criado_em)) / 3600.0)::numeric, 1) AS horas
        FROM public.flow_run_tasks t
        JOIN public.flow_runs r ON r.id = t.run_id
        JOIN public.flow_definitions d ON d.id = r.flow_id
        WHERE t.concluido_em IS NOT NULL AND t.criado_em IS NOT NULL
        GROUP BY 1, 2
        LIMIT 20
      ) s
    ),
    'resultados_por_etapa', (
      SELECT COALESCE(jsonb_agg(jsonb_build_object('etapa', etapa, 'resultado', resultado, 'total', total) ORDER BY total DESC), '[]'::jsonb)
      FROM (
        SELECT step_key AS etapa, outcome_key AS resultado, count(*)::int AS total
        FROM public.flow_run_tasks
        WHERE outcome_key IS NOT NULL
        GROUP BY 1, 2
        LIMIT 30
      ) s
    ),
    'classificacao_por_fluxo', (
      SELECT COALESCE(jsonb_agg(jsonb_build_object('fluxo', fluxo, 'automatico', automatico, 'excecao', excecao) ORDER BY fluxo), '[]'::jsonb)
      FROM (
        SELECT d.nome AS fluxo,
               count(*) FILTER (WHERE t.outcome_key IS NOT NULL)::int AS automatico,
               count(*) FILTER (WHERE ex.id IS NOT NULL)::int AS excecao
        FROM public.flow_run_tasks t
        JOIN public.flow_runs r ON r.id = t.run_id
        JOIN public.flow_definitions d ON d.id = r.flow_id
        LEFT JOIN public.flow_exceptions ex ON ex.run_task_id = t.id
        WHERE t.concluido_em IS NOT NULL
        GROUP BY 1
        LIMIT 20
      ) s
    )
  ) INTO v_res;

  RETURN v_res;
END;
$$;

GRANT EXECUTE ON FUNCTION public.flow_dashboard_resumo() TO authenticated;

-- ── Ações em massa: pausar / retomar execuções ─────────────
CREATE OR REPLACE FUNCTION public.flow_execucoes_pausar(
  p_ids uuid[],
  p_pausar boolean,
  p_justificativa text
)
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_n integer := 0;
  v_id uuid;
BEGIN
  IF NOT public.flow_pode_operar(v_uid) THEN
    RAISE EXCEPTION 'Sem permissão para pausar ou retomar execuções';
  END IF;
  IF p_justificativa IS NULL OR length(btrim(p_justificativa)) < 3 THEN
    RAISE EXCEPTION 'Informe o motivo';
  END IF;

  FOREACH v_id IN ARRAY p_ids LOOP
    UPDATE public.flow_runs
       SET status = CASE WHEN p_pausar THEN 'pausado'::flow_run_status ELSE 'ativo'::flow_run_status END,
           updated_at = now()
     WHERE id = v_id
       AND status = CASE WHEN p_pausar THEN 'ativo'::flow_run_status ELSE 'pausado'::flow_run_status END;
    IF FOUND THEN
      v_n := v_n + 1;
      INSERT INTO public.flow_run_events (run_id, tipo, payload)
      VALUES (v_id, CASE WHEN p_pausar THEN 'execucao_pausada' ELSE 'execucao_retomada' END,
              jsonb_build_object('justificativa', p_justificativa, 'actor_id', v_uid));
    END IF;
  END LOOP;

  INSERT INTO public.flow_audit_log (acao, entidade, entidade_id, detalhes, justificativa, actor_id)
  VALUES (CASE WHEN p_pausar THEN 'execucoes_pausadas' ELSE 'execucoes_retomadas' END,
          'flow_run', NULL, jsonb_build_object('quantidade', v_n, 'ids', p_ids), p_justificativa, v_uid);

  RETURN v_n;
END;
$$;

GRANT EXECUTE ON FUNCTION public.flow_execucoes_pausar(uuid[],boolean,text) TO authenticated;