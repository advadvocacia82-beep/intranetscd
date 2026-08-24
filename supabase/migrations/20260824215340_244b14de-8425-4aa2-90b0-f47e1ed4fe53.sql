-- =====================================================================
-- MÓDULO: Automação de Fluxos ADVBOX — Etapa 1 (fundação, 100% aditiva)
-- Nenhuma tabela, função, política ou rota existente é alterada.
-- =====================================================================

-- ---------- ENUMs ----------
DO $$ BEGIN
  CREATE TYPE public.flow_status AS ENUM ('rascunho','ativo','pausado','arquivado');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.flow_step_type AS ENUM ('gatilho','criar_tarefa','aguardar_conclusao','condicao','ramificacao','encerrar');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.flow_run_status AS ENUM ('ativo','concluido','pausado','em_excecao','cancelado');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.flow_trigger_kind AS ENUM ('grupo_acao','tipo_processo','area','fase','manual');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.flow_classification_source AS ENUM ('ia','regra','manual');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.flow_exception_status AS ENUM ('aberta','resolvida','ignorada');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ---------- trigger de updated_at (reutiliza função existente) ----------
-- public.update_updated_at_column() já existe no projeto.

-- =====================================================================
-- 1) flow_definitions
-- =====================================================================
CREATE TABLE public.flow_definitions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nome text NOT NULL,
  area text,
  descricao text,
  status public.flow_status NOT NULL DEFAULT 'rascunho',
  current_version_id uuid,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.flow_definitions TO authenticated;
GRANT ALL ON public.flow_definitions TO service_role;
ALTER TABLE public.flow_definitions ENABLE ROW LEVEL SECURITY;
CREATE POLICY flow_definitions_read ON public.flow_definitions FOR SELECT TO authenticated
  USING (public.is_approved(auth.uid()) OR public.has_role(auth.uid(),'admin'));
CREATE POLICY flow_definitions_admin ON public.flow_definitions FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));
CREATE INDEX idx_flow_definitions_status ON public.flow_definitions(status);
CREATE TRIGGER trg_flow_definitions_updated BEFORE UPDATE ON public.flow_definitions
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- =====================================================================
-- 2) flow_versions (imutável após publicação)
-- =====================================================================
CREATE TABLE public.flow_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  flow_id uuid NOT NULL REFERENCES public.flow_definitions(id) ON DELETE CASCADE,
  numero_versao integer NOT NULL,
  graph jsonb NOT NULL DEFAULT '{"nodes":[],"edges":[]}'::jsonb,
  publicado_em timestamptz,
  publicado_por uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  notas text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (flow_id, numero_versao)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.flow_versions TO authenticated;
GRANT ALL ON public.flow_versions TO service_role;
ALTER TABLE public.flow_versions ENABLE ROW LEVEL SECURITY;
CREATE POLICY flow_versions_read ON public.flow_versions FOR SELECT TO authenticated
  USING (public.is_approved(auth.uid()) OR public.has_role(auth.uid(),'admin'));
CREATE POLICY flow_versions_admin ON public.flow_versions FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));
CREATE INDEX idx_flow_versions_flow ON public.flow_versions(flow_id, numero_versao DESC);
CREATE TRIGGER trg_flow_versions_updated BEFORE UPDATE ON public.flow_versions
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

ALTER TABLE public.flow_definitions
  ADD CONSTRAINT flow_definitions_current_version_fk
  FOREIGN KEY (current_version_id) REFERENCES public.flow_versions(id) ON DELETE SET NULL;

-- =====================================================================
-- 3) flow_triggers
-- =====================================================================
CREATE TABLE public.flow_triggers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  flow_id uuid NOT NULL REFERENCES public.flow_definitions(id) ON DELETE CASCADE,
  kind public.flow_trigger_kind NOT NULL,
  -- valor textual do ADVBox (ex.: group='CÍVEL', type='EXECUÇÃO')
  valor_texto text,
  -- id numérico do ADVBox (group_id / type_lawsuit_id / stages_id)
  valor_id bigint,
  prioridade integer NOT NULL DEFAULT 100,
  ativo boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT flow_triggers_valor_chk CHECK (valor_texto IS NOT NULL OR valor_id IS NOT NULL)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.flow_triggers TO authenticated;
GRANT ALL ON public.flow_triggers TO service_role;
ALTER TABLE public.flow_triggers ENABLE ROW LEVEL SECURITY;
CREATE POLICY flow_triggers_read ON public.flow_triggers FOR SELECT TO authenticated
  USING (public.is_approved(auth.uid()) OR public.has_role(auth.uid(),'admin'));
CREATE POLICY flow_triggers_admin ON public.flow_triggers FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));
CREATE INDEX idx_flow_triggers_match ON public.flow_triggers(kind, valor_id, valor_texto) WHERE ativo;
CREATE INDEX idx_flow_triggers_flow ON public.flow_triggers(flow_id);
CREATE TRIGGER trg_flow_triggers_updated BEFORE UPDATE ON public.flow_triggers
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- =====================================================================
-- 4) flow_steps
-- =====================================================================
CREATE TABLE public.flow_steps (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  version_id uuid NOT NULL REFERENCES public.flow_versions(id) ON DELETE CASCADE,
  step_key text NOT NULL,
  tipo public.flow_step_type NOT NULL,
  config jsonb NOT NULL DEFAULT '{}'::jsonb,
  ordem integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (version_id, step_key)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.flow_steps TO authenticated;
GRANT ALL ON public.flow_steps TO service_role;
ALTER TABLE public.flow_steps ENABLE ROW LEVEL SECURITY;
CREATE POLICY flow_steps_read ON public.flow_steps FOR SELECT TO authenticated
  USING (public.is_approved(auth.uid()) OR public.has_role(auth.uid(),'admin'));
CREATE POLICY flow_steps_admin ON public.flow_steps FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));
CREATE INDEX idx_flow_steps_version ON public.flow_steps(version_id, ordem);
CREATE TRIGGER trg_flow_steps_updated BEFORE UPDATE ON public.flow_steps
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- =====================================================================
-- 5) flow_step_outcomes  (a "gaiola" da IA)
-- =====================================================================
CREATE TABLE public.flow_step_outcomes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  step_id uuid NOT NULL REFERENCES public.flow_steps(id) ON DELETE CASCADE,
  outcome_key text NOT NULL,
  rotulo text NOT NULL,
  sinonimos text[] NOT NULL DEFAULT '{}',
  exemplos text[] NOT NULL DEFAULT '{}',
  proximo_step_key text,
  ordem integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (step_id, outcome_key)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.flow_step_outcomes TO authenticated;
GRANT ALL ON public.flow_step_outcomes TO service_role;
ALTER TABLE public.flow_step_outcomes ENABLE ROW LEVEL SECURITY;
CREATE POLICY flow_step_outcomes_read ON public.flow_step_outcomes FOR SELECT TO authenticated
  USING (public.is_approved(auth.uid()) OR public.has_role(auth.uid(),'admin'));
CREATE POLICY flow_step_outcomes_admin ON public.flow_step_outcomes FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));
CREATE INDEX idx_flow_step_outcomes_step ON public.flow_step_outcomes(step_id, ordem);
CREATE TRIGGER trg_flow_step_outcomes_updated BEFORE UPDATE ON public.flow_step_outcomes
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- =====================================================================
-- 6) flow_runs
-- =====================================================================
CREATE TABLE public.flow_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  flow_id uuid NOT NULL REFERENCES public.flow_definitions(id) ON DELETE RESTRICT,
  version_id uuid NOT NULL REFERENCES public.flow_versions(id) ON DELETE RESTRICT,
  advbox_lawsuit_id bigint NOT NULL,
  advbox_customer_id bigint,
  processo_numero text,
  cliente_nome text,
  current_step_key text,
  status public.flow_run_status NOT NULL DEFAULT 'ativo',
  iniciado_em timestamptz NOT NULL DEFAULT now(),
  concluido_em timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.flow_runs TO authenticated;
GRANT ALL ON public.flow_runs TO service_role;
ALTER TABLE public.flow_runs ENABLE ROW LEVEL SECURITY;
CREATE POLICY flow_runs_read ON public.flow_runs FOR SELECT TO authenticated
  USING (public.is_approved(auth.uid()) OR public.has_role(auth.uid(),'admin'));
-- escrita: apenas o motor (service_role, que ignora RLS)
CREATE UNIQUE INDEX uniq_flow_runs_active_lawsuit
  ON public.flow_runs(advbox_lawsuit_id) WHERE status = 'ativo';
CREATE INDEX idx_flow_runs_lawsuit ON public.flow_runs(advbox_lawsuit_id);
CREATE INDEX idx_flow_runs_status_updated ON public.flow_runs(status, updated_at DESC);
CREATE INDEX idx_flow_runs_flow ON public.flow_runs(flow_id, status);
CREATE TRIGGER trg_flow_runs_updated BEFORE UPDATE ON public.flow_runs
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- =====================================================================
-- 7) flow_run_tasks
-- =====================================================================
CREATE TABLE public.flow_run_tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id uuid NOT NULL REFERENCES public.flow_runs(id) ON DELETE CASCADE,
  step_key text NOT NULL,
  idempotency_key text NOT NULL UNIQUE,
  advbox_post_id bigint,
  advbox_task_type_id bigint,
  responsavel_advbox_user_id bigint,
  prazo_interno date,
  prazo_final date,
  criado_em timestamptz,
  concluido_em timestamptz,
  concluido_por_advbox_user_id bigint,
  texto_conclusao_bruto text,
  outcome_key text,
  outcome_confianca numeric(4,3),
  outcome_origem public.flow_classification_source,
  payload_enviado jsonb,
  resposta_advbox jsonb,
  tentativas integer NOT NULL DEFAULT 0,
  ultimo_erro text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.flow_run_tasks TO authenticated;
GRANT ALL ON public.flow_run_tasks TO service_role;
ALTER TABLE public.flow_run_tasks ENABLE ROW LEVEL SECURITY;
CREATE POLICY flow_run_tasks_read ON public.flow_run_tasks FOR SELECT TO authenticated
  USING (public.is_approved(auth.uid()) OR public.has_role(auth.uid(),'admin'));
CREATE UNIQUE INDEX uniq_flow_run_tasks_post ON public.flow_run_tasks(advbox_post_id)
  WHERE advbox_post_id IS NOT NULL;
CREATE INDEX idx_flow_run_tasks_run ON public.flow_run_tasks(run_id, created_at DESC);
CREATE INDEX idx_flow_run_tasks_aguardando ON public.flow_run_tasks(advbox_post_id)
  WHERE concluido_em IS NULL AND advbox_post_id IS NOT NULL;
CREATE INDEX idx_flow_run_tasks_prazo ON public.flow_run_tasks(prazo_interno)
  WHERE concluido_em IS NULL;
CREATE TRIGGER trg_flow_run_tasks_updated BEFORE UPDATE ON public.flow_run_tasks
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- =====================================================================
-- 8) flow_run_events (append-only)
-- =====================================================================
CREATE TABLE public.flow_run_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id uuid NOT NULL REFERENCES public.flow_runs(id) ON DELETE CASCADE,
  tipo text NOT NULL,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  ocorrido_em timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.flow_run_events TO authenticated;
GRANT SELECT, INSERT ON public.flow_run_events TO service_role;
ALTER TABLE public.flow_run_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY flow_run_events_read ON public.flow_run_events FOR SELECT TO authenticated
  USING (public.is_approved(auth.uid()) OR public.has_role(auth.uid(),'admin'));
-- sem política de UPDATE/DELETE: linha do tempo é imutável
CREATE INDEX idx_flow_run_events_run ON public.flow_run_events(run_id, ocorrido_em DESC);
CREATE INDEX idx_flow_run_events_tipo ON public.flow_run_events(tipo, ocorrido_em DESC);

CREATE OR REPLACE FUNCTION public.flow_run_events_block_mutation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RAISE EXCEPTION 'flow_run_events e append-only: UPDATE/DELETE nao permitidos';
END;
$$;
CREATE TRIGGER trg_flow_run_events_immutable
  BEFORE UPDATE OR DELETE ON public.flow_run_events
  FOR EACH ROW EXECUTE FUNCTION public.flow_run_events_block_mutation();

-- =====================================================================
-- 9) flow_exceptions
-- =====================================================================
CREATE TABLE public.flow_exceptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id uuid REFERENCES public.flow_runs(id) ON DELETE SET NULL,
  run_task_id uuid REFERENCES public.flow_run_tasks(id) ON DELETE SET NULL,
  tipo text NOT NULL,
  severidade text NOT NULL DEFAULT 'media',
  mensagem text NOT NULL,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  status public.flow_exception_status NOT NULL DEFAULT 'aberta',
  resolvido_por uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  resolvido_em timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT flow_exceptions_sev_chk CHECK (severidade IN ('baixa','media','alta','critica'))
);
GRANT SELECT, UPDATE ON public.flow_exceptions TO authenticated;
GRANT ALL ON public.flow_exceptions TO service_role;
ALTER TABLE public.flow_exceptions ENABLE ROW LEVEL SECURITY;
CREATE POLICY flow_exceptions_read ON public.flow_exceptions FOR SELECT TO authenticated
  USING (public.is_approved(auth.uid()) OR public.has_role(auth.uid(),'admin'));
CREATE POLICY flow_exceptions_admin_update ON public.flow_exceptions FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));
CREATE INDEX idx_flow_exceptions_abertas ON public.flow_exceptions(created_at DESC) WHERE status = 'aberta';
CREATE INDEX idx_flow_exceptions_run ON public.flow_exceptions(run_id);
CREATE TRIGGER trg_flow_exceptions_updated BEFORE UPDATE ON public.flow_exceptions
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- =====================================================================
-- 10) flow_sync_state (cursores + lock/lease do motor)
-- =====================================================================
CREATE TABLE public.flow_sync_state (
  id text PRIMARY KEY,
  last_offset integer NOT NULL DEFAULT 0,
  last_seen_advbox_id bigint,
  last_processed_at timestamptz,
  last_run_at timestamptz,
  last_run_status text,
  last_run_message text,
  lock_holder text,
  lock_expires_at timestamptz,
  cursor_extra jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.flow_sync_state TO authenticated;
GRANT ALL ON public.flow_sync_state TO service_role;
ALTER TABLE public.flow_sync_state ENABLE ROW LEVEL SECURITY;
CREATE POLICY flow_sync_state_read ON public.flow_sync_state FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(),'admin'));
CREATE TRIGGER trg_flow_sync_state_updated BEFORE UPDATE ON public.flow_sync_state
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();