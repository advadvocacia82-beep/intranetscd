-- Painel de Tarefas, avisos automáticos por WhatsApp e análise por IA.
-- Não altera dados existentes das tarefas além de acrescentar colunas de acompanhamento.

-- ─────────── 1. Acompanhamento de cada tarefa ───────────
ALTER TABLE public.advbox_tarefas_cache
  ADD COLUMN IF NOT EXISTS primeira_vez_vista_em timestamptz,
  ADD COLUMN IF NOT EXISTS concluida_em timestamptz,
  ADD COLUMN IF NOT EXISTS alterado_em timestamptz;

-- Valores iniciais: o cadastro no cache é a primeira vez vista; para as já
-- concluídas, a última sincronização é quando a conclusão foi percebida.
UPDATE public.advbox_tarefas_cache SET primeira_vez_vista_em = created_at WHERE primeira_vez_vista_em IS NULL;
UPDATE public.advbox_tarefas_cache SET alterado_em = created_at WHERE alterado_em IS NULL;
UPDATE public.advbox_tarefas_cache SET concluida_em = synced_at WHERE status = 'completed' AND concluida_em IS NULL;

ALTER TABLE public.advbox_tarefas_cache
  ALTER COLUMN primeira_vez_vista_em SET DEFAULT now(),
  ALTER COLUMN alterado_em SET DEFAULT now();

CREATE INDEX IF NOT EXISTS idx_advbox_tarefas_cache_concluida_em ON public.advbox_tarefas_cache (concluida_em);
CREATE INDEX IF NOT EXISTS idx_advbox_tarefas_cache_primeira_vez ON public.advbox_tarefas_cache (primeira_vez_vista_em);

-- Histórico de mudança de status (pendente → concluída e vice-versa).
CREATE TABLE IF NOT EXISTS public.tarefas_status_historico (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tarefa_id uuid NOT NULL REFERENCES public.advbox_tarefas_cache(id) ON DELETE CASCADE,
  advbox_task_id text,
  status_anterior text,
  status_novo text,
  data timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_tarefas_status_historico_tarefa ON public.tarefas_status_historico (tarefa_id, data DESC);
CREATE INDEX IF NOT EXISTS idx_tarefas_status_historico_data ON public.tarefas_status_historico (data DESC);
ALTER TABLE public.tarefas_status_historico ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Tarefas status historico: aprovados leem" ON public.tarefas_status_historico;
CREATE POLICY "Tarefas status historico: aprovados leem" ON public.tarefas_status_historico
  FOR SELECT TO authenticated USING (public.is_approved(auth.uid()));
REVOKE INSERT, UPDATE, DELETE ON public.tarefas_status_historico FROM authenticated, anon;
GRANT SELECT ON public.tarefas_status_historico TO authenticated;
GRANT ALL ON public.tarefas_status_historico TO service_role;

-- Gatilho: funciona com qualquer sincronização (upsert, marcação de concluídas etc.).
-- A sincronização só marca "concluída" quando a coleta do ADVBox veio completa,
-- então coleta parcial nunca gera conclusão falsa.
CREATE OR REPLACE FUNCTION public.tarefas_cache_acompanhar()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.primeira_vez_vista_em := coalesce(NEW.primeira_vez_vista_em, now());
    NEW.alterado_em := coalesce(NEW.alterado_em, now());
    IF NEW.status = 'completed' THEN
      NEW.concluida_em := coalesce(NEW.concluida_em, now());
    END IF;
    RETURN NEW;
  END IF;

  -- UPDATE
  NEW.primeira_vez_vista_em := coalesce(OLD.primeira_vez_vista_em, NEW.primeira_vez_vista_em, OLD.created_at);
  IF NEW.status IS DISTINCT FROM OLD.status THEN
    NEW.concluida_em := CASE WHEN NEW.status = 'completed' THEN now() ELSE NULL END;
  ELSE
    NEW.concluida_em := coalesce(NEW.concluida_em, OLD.concluida_em);
  END IF;
  IF NEW.status IS DISTINCT FROM OLD.status
     OR NEW.task IS DISTINCT FROM OLD.task
     OR NEW.comments IS DISTINCT FROM OLD.comments
     OR NEW.date_deadline IS DISTINCT FROM OLD.date_deadline
     OR NEW.responsible IS DISTINCT FROM OLD.responsible
     OR NEW.responsible_user_ids IS DISTINCT FROM OLD.responsible_user_ids THEN
    NEW.alterado_em := now();
  ELSE
    NEW.alterado_em := coalesce(OLD.alterado_em, NEW.alterado_em);
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.tarefas_cache_registrar_historico()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.tarefas_status_historico (tarefa_id, advbox_task_id, status_anterior, status_novo)
    VALUES (NEW.id, NEW.advbox_task_id, NULL, NEW.status);
  ELSIF NEW.status IS DISTINCT FROM OLD.status THEN
    INSERT INTO public.tarefas_status_historico (tarefa_id, advbox_task_id, status_anterior, status_novo)
    VALUES (NEW.id, NEW.advbox_task_id, OLD.status, NEW.status);
  END IF;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_tarefas_cache_acompanhar ON public.advbox_tarefas_cache;
CREATE TRIGGER trg_tarefas_cache_acompanhar
  BEFORE INSERT OR UPDATE ON public.advbox_tarefas_cache
  FOR EACH ROW EXECUTE FUNCTION public.tarefas_cache_acompanhar();

DROP TRIGGER IF EXISTS trg_tarefas_cache_historico ON public.advbox_tarefas_cache;
CREATE TRIGGER trg_tarefas_cache_historico
  AFTER INSERT OR UPDATE OF status ON public.advbox_tarefas_cache
  FOR EACH ROW EXECUTE FUNCTION public.tarefas_cache_registrar_historico();

-- ─────────── 2. Configuração dos avisos (linha única) ───────────
CREATE TABLE IF NOT EXISTS public.tarefas_avisos_config (
  id smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  ativo boolean NOT NULL DEFAULT false,          -- nada é enviado até um administrador ligar
  modo_teste boolean NOT NULL DEFAULT true,      -- começa mandando tudo só para o telefone de teste
  telefone_teste text,
  aviso_nova boolean NOT NULL DEFAULT true,
  aviso_hoje boolean NOT NULL DEFAULT true,
  aviso_atrasada boolean NOT NULL DEFAULT true,
  aviso_amanha boolean NOT NULL DEFAULT true,
  aviso_semanal boolean NOT NULL DEFAULT true,
  aviso_gestor boolean NOT NULL DEFAULT true,
  hora_manha text NOT NULL DEFAULT '08:00' CHECK (hora_manha ~ '^[0-2][0-9]:[0-5][0-9]$'),
  hora_tarde text NOT NULL DEFAULT '16:00' CHECK (hora_tarde ~ '^[0-2][0-9]:[0-5][0-9]$'),
  hora_gestor text NOT NULL DEFAULT '17:00' CHECK (hora_gestor ~ '^[0-2][0-9]:[0-5][0-9]$'),
  novas_inicio text NOT NULL DEFAULT '07:00' CHECK (novas_inicio ~ '^[0-2][0-9]:[0-5][0-9]$'),
  novas_fim text NOT NULL DEFAULT '19:00' CHECK (novas_fim ~ '^[0-2][0-9]:[0-5][0-9]$'),
  tipos_ignorados text[] NOT NULL DEFAULT ARRAY['COMENTÁRIO']::text[],
  ignorar_sem_prazo boolean NOT NULL DEFAULT true,
  gestor_destino text NOT NULL DEFAULT 'admins' CHECK (gestor_destino IN ('admins', 'grupo')),
  gestor_grupo_id text,
  gestor_grupo_nome text,
  ia_no_resumo boolean NOT NULL DEFAULT true,
  link_intranet text NOT NULL DEFAULT 'https://intranetscd.lovable.app/juridico/tarefas',
  -- "nova tarefa" só vale para tarefas vistas pela 1ª vez depois que o aviso foi ligado (sem enxurrada inicial)
  novas_desde timestamptz,
  atualizado_em timestamptz NOT NULL DEFAULT now(),
  atualizado_por uuid
);
INSERT INTO public.tarefas_avisos_config (id) VALUES (1) ON CONFLICT (id) DO NOTHING;
ALTER TABLE public.tarefas_avisos_config ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Avisos config: aprovados leem" ON public.tarefas_avisos_config;
CREATE POLICY "Avisos config: aprovados leem" ON public.tarefas_avisos_config
  FOR SELECT TO authenticated USING (public.is_approved(auth.uid()));
DROP POLICY IF EXISTS "Avisos config: admin altera" ON public.tarefas_avisos_config;
CREATE POLICY "Avisos config: admin altera" ON public.tarefas_avisos_config
  FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));
REVOKE INSERT, DELETE ON public.tarefas_avisos_config FROM authenticated, anon;
GRANT SELECT, UPDATE ON public.tarefas_avisos_config TO authenticated;
GRANT ALL ON public.tarefas_avisos_config TO service_role;

-- Ao ligar o aviso de nova tarefa, marca o ponto de partida.
CREATE OR REPLACE FUNCTION public.tarefas_avisos_config_marcar()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.atualizado_em := now();
  NEW.atualizado_por := auth.uid();
  IF (NEW.ativo AND NEW.aviso_nova) AND NOT (coalesce(OLD.ativo, false) AND coalesce(OLD.aviso_nova, false)) THEN
    NEW.novas_desde := now();
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_tarefas_avisos_config_marcar ON public.tarefas_avisos_config;
CREATE TRIGGER trg_tarefas_avisos_config_marcar
  BEFORE UPDATE ON public.tarefas_avisos_config
  FOR EACH ROW EXECUTE FUNCTION public.tarefas_avisos_config_marcar();

-- ─────────── 3. Feriados (editável) ───────────
CREATE TABLE IF NOT EXISTS public.tarefas_feriados (
  data date PRIMARY KEY,
  descricao text NOT NULL DEFAULT ''
);
ALTER TABLE public.tarefas_feriados ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Feriados: aprovados leem" ON public.tarefas_feriados;
CREATE POLICY "Feriados: aprovados leem" ON public.tarefas_feriados
  FOR SELECT TO authenticated USING (public.is_approved(auth.uid()));
DROP POLICY IF EXISTS "Feriados: admin gerencia" ON public.tarefas_feriados;
CREATE POLICY "Feriados: admin gerencia" ON public.tarefas_feriados
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));
GRANT SELECT, INSERT, UPDATE, DELETE ON public.tarefas_feriados TO authenticated;
GRANT ALL ON public.tarefas_feriados TO service_role;

INSERT INTO public.tarefas_feriados (data, descricao) VALUES
  ('2026-12-25', 'Natal'),
  ('2027-01-01', 'Confraternização Universal'),
  ('2027-02-08', 'Carnaval'),
  ('2027-02-09', 'Carnaval'),
  ('2027-03-19', 'São José (Ceará)'),
  ('2027-03-25', 'Data Magna do Ceará'),
  ('2027-03-26', 'Sexta-feira Santa'),
  ('2027-04-21', 'Tiradentes'),
  ('2027-05-01', 'Dia do Trabalho'),
  ('2027-05-27', 'Corpus Christi'),
  ('2027-08-15', 'Nossa Senhora da Assunção (Fortaleza)'),
  ('2027-09-07', 'Independência'),
  ('2027-10-12', 'Nossa Senhora Aparecida'),
  ('2027-11-02', 'Finados'),
  ('2027-11-15', 'Proclamação da República'),
  ('2027-11-20', 'Consciência Negra'),
  ('2027-12-25', 'Natal')
ON CONFLICT (data) DO NOTHING;

-- ─────────── 4. Registro dos avisos (nunca envia o mesmo aviso duas vezes) ───────────
CREATE TABLE IF NOT EXISTS public.notificacoes_tarefas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  chave text NOT NULL UNIQUE,                       -- ex.: manha:2026-12-11:<colaborador>
  tipo text NOT NULL CHECK (tipo IN ('nova', 'manha', 'amanha', 'gestor', 'teste', 'reenvio')),
  tarefa_id uuid REFERENCES public.advbox_tarefas_cache(id) ON DELETE SET NULL,
  tarefa_ids uuid[] NOT NULL DEFAULT '{}',
  colaborador_id uuid REFERENCES public.colaboradores_advbox(id) ON DELETE SET NULL,
  destino text,                                     -- telefone ou grupo efetivamente usado
  modo_teste boolean NOT NULL DEFAULT false,
  mensagem text NOT NULL DEFAULT '',
  status_envio text NOT NULL DEFAULT 'pendente' CHECK (status_envio IN ('pendente', 'enviado', 'erro', 'sem_conteudo')),
  erro text,
  data_ref date,
  criado_em timestamptz NOT NULL DEFAULT now(),
  enviado_em timestamptz,
  criado_por uuid
);
CREATE INDEX IF NOT EXISTS idx_notificacoes_tarefas_criado ON public.notificacoes_tarefas (criado_em DESC);
CREATE INDEX IF NOT EXISTS idx_notificacoes_tarefas_colab ON public.notificacoes_tarefas (colaborador_id, criado_em DESC);
ALTER TABLE public.notificacoes_tarefas ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Notificacoes tarefas: admin ou dono leem" ON public.notificacoes_tarefas;
CREATE POLICY "Notificacoes tarefas: admin ou dono leem" ON public.notificacoes_tarefas
  FOR SELECT TO authenticated USING (
    public.has_role(auth.uid(), 'admin')
    OR EXISTS (SELECT 1 FROM public.colaboradores_advbox c
               WHERE c.id = notificacoes_tarefas.colaborador_id AND c.intranet_user_id = auth.uid())
  );
REVOKE INSERT, UPDATE, DELETE ON public.notificacoes_tarefas FROM authenticated, anon;
GRANT SELECT ON public.notificacoes_tarefas TO authenticated;
GRANT ALL ON public.notificacoes_tarefas TO service_role;

-- Trava por tarefa do aviso de "nova tarefa" (várias tarefas podem ir na mesma mensagem).
CREATE TABLE IF NOT EXISTS public.notificacoes_tarefas_novas (
  tarefa_id uuid NOT NULL REFERENCES public.advbox_tarefas_cache(id) ON DELETE CASCADE,
  colaborador_id uuid NOT NULL REFERENCES public.colaboradores_advbox(id) ON DELETE CASCADE,
  notificacao_id uuid REFERENCES public.notificacoes_tarefas(id) ON DELETE SET NULL,
  criado_em timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tarefa_id, colaborador_id)
);
ALTER TABLE public.notificacoes_tarefas_novas ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.notificacoes_tarefas_novas FROM authenticated, anon;
GRANT ALL ON public.notificacoes_tarefas_novas TO service_role;

-- ─────────── 5. Análises da IA (uma por pessoa/equipe por dia) ───────────
CREATE TABLE IF NOT EXISTS public.analises_ia (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  escopo text NOT NULL CHECK (escopo IN ('colaborador', 'equipe')),
  colaborador_id uuid REFERENCES public.colaboradores_advbox(id) ON DELETE CASCADE,
  data date NOT NULL,
  conteudo jsonb NOT NULL,
  modelo text,
  criado_em timestamptz NOT NULL DEFAULT now(),
  criado_por uuid
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_analises_ia_dia
  ON public.analises_ia (escopo, coalesce(colaborador_id, '00000000-0000-0000-0000-000000000000'::uuid), data);
ALTER TABLE public.analises_ia ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Analises IA: admin ou dono leem" ON public.analises_ia;
CREATE POLICY "Analises IA: admin ou dono leem" ON public.analises_ia
  FOR SELECT TO authenticated USING (
    public.has_role(auth.uid(), 'admin')
    OR (escopo = 'colaborador' AND EXISTS (
      SELECT 1 FROM public.colaboradores_advbox c
      WHERE c.id = analises_ia.colaborador_id AND c.intranet_user_id = auth.uid()))
  );
REVOKE INSERT, UPDATE, DELETE ON public.analises_ia FROM authenticated, anon;
GRANT SELECT ON public.analises_ia TO authenticated;
GRANT ALL ON public.analises_ia TO service_role;
