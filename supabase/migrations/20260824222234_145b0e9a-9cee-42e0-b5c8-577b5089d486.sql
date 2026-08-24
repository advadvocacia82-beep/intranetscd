-- ── 1. Configuração global do motor ────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.flow_engine_config (
  id text PRIMARY KEY DEFAULT 'default',
  modo text NOT NULL DEFAULT 'simulacao' CHECK (modo IN ('desligado','simulacao','ativo')),
  max_novos_processos_por_tick integer NOT NULL DEFAULT 25,
  max_tarefas_criadas_por_tick integer NOT NULL DEFAULT 10,
  orcamento_chamadas_por_janela integer NOT NULL DEFAULT 20,
  delay_between_requests_ms integer NOT NULL DEFAULT 2000,
  lease_seconds integer NOT NULL DEFAULT 240,
  pausado_em timestamptz,
  pausa_motivo text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.flow_engine_config TO authenticated;
GRANT ALL ON public.flow_engine_config TO service_role;
ALTER TABLE public.flow_engine_config ENABLE ROW LEVEL SECURITY;

CREATE POLICY "flow_engine_config_select" ON public.flow_engine_config
  FOR SELECT TO authenticated USING (public.is_approved(auth.uid()));
CREATE POLICY "flow_engine_config_admin" ON public.flow_engine_config
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE TRIGGER trg_flow_engine_config_updated_at
  BEFORE UPDATE ON public.flow_engine_config
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

INSERT INTO public.flow_engine_config (id, modo) VALUES ('default', 'simulacao')
  ON CONFLICT (id) DO NOTHING;

-- ── 2. Colunas aditivas em flow_run_tasks ──────────────────────────────────────
ALTER TABLE public.flow_run_tasks
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'pendente_envio'
    CHECK (status IN ('pendente_envio','criada','concluida','erro','simulada','removida')),
  ADD COLUMN IF NOT EXISTS simulado boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS ausente_ciclos integer NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_flow_run_tasks_status
  ON public.flow_run_tasks (status, created_at DESC);

-- ── 3. Colunas aditivas em flow_sync_state ─────────────────────────────────────
ALTER TABLE public.flow_sync_state
  ADD COLUMN IF NOT EXISTS chamadas_janela integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS janela_inicio timestamptz,
  ADD COLUMN IF NOT EXISTS itens_processados integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS duracao_ms integer;

-- ── 4. Processos sem fluxo (informação de painel, não é exceção) ───────────────
CREATE TABLE IF NOT EXISTS public.flow_lawsuits_sem_fluxo (
  advbox_lawsuit_id bigint PRIMARY KEY,
  processo_numero text,
  cliente_nome text,
  area text,
  grupo_texto text,
  tipo_texto text,
  visto_em timestamptz NOT NULL DEFAULT now(),
  vezes integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.flow_lawsuits_sem_fluxo TO authenticated;
GRANT ALL ON public.flow_lawsuits_sem_fluxo TO service_role;
ALTER TABLE public.flow_lawsuits_sem_fluxo ENABLE ROW LEVEL SECURITY;

CREATE POLICY "flow_sem_fluxo_select" ON public.flow_lawsuits_sem_fluxo
  FOR SELECT TO authenticated USING (public.is_approved(auth.uid()));

CREATE TRIGGER trg_flow_sem_fluxo_updated_at
  BEFORE UPDATE ON public.flow_lawsuits_sem_fluxo
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ── 5. Log de chamadas à API do ADVBOX feitas pelo motor ──────────────────────
CREATE TABLE IF NOT EXISTS public.flow_api_calls (
  id bigserial PRIMARY KEY,
  endpoint text NOT NULL,
  metodo text NOT NULL DEFAULT 'GET',
  status integer,
  duracao_ms integer,
  tentativa integer NOT NULL DEFAULT 1,
  ok boolean NOT NULL DEFAULT true,
  erro text,
  tick_id text,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.flow_api_calls TO authenticated;
GRANT ALL ON public.flow_api_calls TO service_role;
ALTER TABLE public.flow_api_calls ENABLE ROW LEVEL SECURITY;

CREATE POLICY "flow_api_calls_select" ON public.flow_api_calls
  FOR SELECT TO authenticated USING (public.is_approved(auth.uid()));

CREATE INDEX IF NOT EXISTS idx_flow_api_calls_created ON public.flow_api_calls (created_at DESC);

-- ── 6. Visões de saúde do motor ────────────────────────────────────────────────
CREATE OR REPLACE VIEW public.v_flow_engine_health AS
SELECT
  s.id                                                            AS escopo,
  s.last_run_at,
  s.last_run_status,
  s.last_run_message,
  s.duracao_ms,
  s.itens_processados,
  s.chamadas_janela,
  s.janela_inicio,
  s.lock_holder,
  s.lock_expires_at,
  (SELECT modo FROM public.flow_engine_config WHERE id = 'default')            AS modo,
  (SELECT count(*) FROM public.flow_runs WHERE status = 'ativo')               AS runs_ativas,
  (SELECT count(*) FROM public.flow_runs WHERE status = 'em_excecao')          AS runs_em_excecao,
  (SELECT count(*) FROM public.flow_exceptions WHERE status = 'aberta')        AS excecoes_abertas,
  (SELECT count(*) FROM public.flow_run_tasks WHERE status = 'pendente_envio') AS tarefas_na_fila,
  (SELECT count(*) FROM public.flow_lawsuits_sem_fluxo)                        AS processos_sem_fluxo,
  (SELECT count(*) FROM public.flow_api_calls WHERE created_at > now() - interval '1 hour') AS chamadas_ultima_hora
FROM public.flow_sync_state s;

GRANT SELECT ON public.v_flow_engine_health TO authenticated, service_role;

CREATE OR REPLACE VIEW public.v_flow_api_calls_hora AS
SELECT date_trunc('hour', created_at) AS hora,
       count(*)                        AS chamadas,
       count(*) FILTER (WHERE NOT ok)  AS falhas,
       round(avg(duracao_ms))          AS duracao_media_ms
FROM public.flow_api_calls
GROUP BY 1
ORDER BY 1 DESC;

GRANT SELECT ON public.v_flow_api_calls_hora TO authenticated, service_role;