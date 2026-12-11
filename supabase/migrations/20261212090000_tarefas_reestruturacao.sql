-- Reestruturação do menu Jurídico > Tarefas.
-- Esta migration é COMPLETA e pode rodar mais de uma vez: inclui tudo o que a
-- 20261211120000_tarefas_painel_avisos.sql criava (ela falhou e não chegou a ser aplicada)
-- e acrescenta o que é novo. Nada é apagado das tarefas; a tabela `tarefas_historico`
-- (histórico manual e envios de WhatsApp, formato antigo) NÃO é tocada.

-- ═════════ 1. Acompanhamento de cada tarefa (advbox_tarefas_cache) ═════════
ALTER TABLE public.advbox_tarefas_cache
  ADD COLUMN IF NOT EXISTS primeira_vez_vista_em timestamptz,
  ADD COLUMN IF NOT EXISTS concluida_em timestamptz,
  ADD COLUMN IF NOT EXISTS alterado_em timestamptz,
  ADD COLUMN IF NOT EXISTS categoria text NOT NULL DEFAULT 'tarefa',
  ADD COLUMN IF NOT EXISTS responsaveis jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS conclusao_origem text;

-- Tipo do registro pelo título do ADVBox (mesma regra de categoriaDe() em tarefas-painel-core.ts).
CREATE OR REPLACE FUNCTION public.tarefas_categoria(titulo text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT CASE
    WHEN n LIKE 'alerta de tarefa%' OR (n LIKE 'alerta%' AND n LIKE '%excluid%') THEN 'alerta'
    WHEN n LIKE 'comentario%' OR n LIKE 'mencao%' THEN 'comentario'
    ELSE 'tarefa'
  END
  FROM (
    SELECT btrim(regexp_replace(
      translate(lower(coalesce(titulo, '')),
                'áàâãäéèêëíìîïóòôõöúùûüç',
                'aaaaaeeeeiiiiooooouuuuc'),
      '\s+', ' ', 'g')) AS n
  ) x
$$;

UPDATE public.advbox_tarefas_cache SET categoria = public.tarefas_categoria(task)
 WHERE categoria IS DISTINCT FROM public.tarefas_categoria(task);

-- Valores iniciais: o cadastro no cache é a primeira vez vista; para as já concluídas,
-- a última sincronização é quando a conclusão foi percebida (a próxima coleta completa
-- troca pela data real informada pelo ADVBox, quando houver).
UPDATE public.advbox_tarefas_cache SET primeira_vez_vista_em = created_at WHERE primeira_vez_vista_em IS NULL;
UPDATE public.advbox_tarefas_cache SET alterado_em = created_at WHERE alterado_em IS NULL;
UPDATE public.advbox_tarefas_cache SET concluida_em = synced_at WHERE status = 'completed' AND concluida_em IS NULL;

ALTER TABLE public.advbox_tarefas_cache
  ALTER COLUMN primeira_vez_vista_em SET DEFAULT now(),
  ALTER COLUMN alterado_em SET DEFAULT now();

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'advbox_tarefas_cache_categoria_check') THEN
    ALTER TABLE public.advbox_tarefas_cache
      ADD CONSTRAINT advbox_tarefas_cache_categoria_check CHECK (categoria IN ('tarefa', 'comentario', 'alerta'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_advbox_tarefas_cache_concluida_em ON public.advbox_tarefas_cache (concluida_em);
CREATE INDEX IF NOT EXISTS idx_advbox_tarefas_cache_primeira_vez ON public.advbox_tarefas_cache (primeira_vez_vista_em);
CREATE INDEX IF NOT EXISTS idx_advbox_tarefas_cache_categoria ON public.advbox_tarefas_cache (categoria, status);

-- ═════════ 2. Histórico de mudança de status (tabela PRÓPRIA) ═════════
CREATE TABLE IF NOT EXISTS public.tarefas_status_historico (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tarefa_id uuid NOT NULL REFERENCES public.advbox_tarefas_cache(id) ON DELETE CASCADE,
  advbox_task_id text,
  status_anterior text,
  status_novo text,
  data timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.tarefas_status_historico
  ADD COLUMN IF NOT EXISTS concluida_em timestamptz,
  ADD COLUMN IF NOT EXISTS origem text;
CREATE INDEX IF NOT EXISTS idx_tarefas_status_historico_tarefa ON public.tarefas_status_historico (tarefa_id, data DESC);
CREATE INDEX IF NOT EXISTS idx_tarefas_status_historico_data ON public.tarefas_status_historico (data DESC);
ALTER TABLE public.tarefas_status_historico ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Tarefas status historico: aprovados leem" ON public.tarefas_status_historico;
DROP POLICY IF EXISTS "Tarefas status historico: admin ou responsavel leem" ON public.tarefas_status_historico;
CREATE POLICY "Tarefas status historico: admin ou responsavel leem" ON public.tarefas_status_historico
  FOR SELECT TO authenticated USING (
    public.has_role(auth.uid(), 'admin')
    OR EXISTS (
      SELECT 1
        FROM public.advbox_tarefas_cache t
        JOIN public.colaboradores_advbox c ON c.intranet_user_id = auth.uid()
       WHERE t.id = tarefas_status_historico.tarefa_id
         AND c.advbox_user_id = ANY (t.responsible_user_ids)
    )
  );
REVOKE INSERT, UPDATE, DELETE ON public.tarefas_status_historico FROM authenticated, anon;
GRANT SELECT ON public.tarefas_status_historico TO authenticated;
GRANT ALL ON public.tarefas_status_historico TO service_role;

-- Gatilho de acompanhamento. A data de conclusão:
--   • vem do ADVBox quando a sincronização a informa (users[].completed);
--   • senão é o momento em que a coleta COMPLETA percebeu a tarefa fechada/ausente.
-- Coleta parcial nunca fecha tarefa, então nunca gera conclusão falsa.
CREATE OR REPLACE FUNCTION public.tarefas_cache_acompanhar()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.categoria := public.tarefas_categoria(NEW.task);
  IF TG_OP = 'INSERT' THEN
    NEW.primeira_vez_vista_em := coalesce(NEW.primeira_vez_vista_em, now());
    NEW.alterado_em := coalesce(NEW.alterado_em, now());
    IF NEW.status = 'completed' THEN
      NEW.concluida_em := coalesce(NEW.concluida_em, now());
    ELSE
      NEW.concluida_em := NULL;
      NEW.conclusao_origem := NULL;
    END IF;
    RETURN NEW;
  END IF;

  -- UPDATE
  NEW.primeira_vez_vista_em := coalesce(OLD.primeira_vez_vista_em, NEW.primeira_vez_vista_em, OLD.created_at);
  IF NEW.status = 'completed' THEN
    IF OLD.status IS DISTINCT FROM 'completed' THEN
      -- acabou de fechar: data do ADVBox se veio na gravação, senão agora
      NEW.concluida_em := coalesce(
        CASE WHEN NEW.concluida_em IS DISTINCT FROM OLD.concluida_em THEN NEW.concluida_em END, now());
    ELSIF NEW.conclusao_origem = 'advbox' AND NEW.concluida_em IS NOT NULL THEN
      NULL; -- já estava fechada e o ADVBox informou a data real: fica a do ADVBox
    ELSE
      NEW.concluida_em := coalesce(OLD.concluida_em, NEW.concluida_em, now());
    END IF;
    NEW.conclusao_origem := coalesce(NEW.conclusao_origem, OLD.conclusao_origem);
  ELSE
    NEW.concluida_em := NULL;
    NEW.conclusao_origem := NULL;
  END IF;

  IF NEW.status IS DISTINCT FROM OLD.status
     OR NEW.task IS DISTINCT FROM OLD.task
     OR NEW.comments IS DISTINCT FROM OLD.comments
     OR NEW.local IS DISTINCT FROM OLD.local
     OR NEW.date_deadline IS DISTINCT FROM OLD.date_deadline
     OR NEW.responsible IS DISTINCT FROM OLD.responsible
     OR NEW.responsible_user_ids IS DISTINCT FROM OLD.responsible_user_ids
     OR NEW.responsaveis IS DISTINCT FROM OLD.responsaveis THEN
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
    INSERT INTO public.tarefas_status_historico (tarefa_id, advbox_task_id, status_anterior, status_novo, concluida_em, origem)
    VALUES (NEW.id, NEW.advbox_task_id, NULL, NEW.status, NEW.concluida_em, NEW.conclusao_origem);
  ELSIF NEW.status IS DISTINCT FROM OLD.status THEN
    INSERT INTO public.tarefas_status_historico (tarefa_id, advbox_task_id, status_anterior, status_novo, concluida_em, origem)
    VALUES (NEW.id, NEW.advbox_task_id, OLD.status, NEW.status, NEW.concluida_em, NEW.conclusao_origem);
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

-- Visão única para conferência em SQL (a tela usa a mesma classificação e os mesmos blocos de prazo).
CREATE OR REPLACE VIEW public.tarefas_v
WITH (security_invoker = on) AS
SELECT
  t.id, t.advbox_task_id, t.lawsuit_id, t.task, t.categoria, t.status,
  CASE WHEN t.date_deadline ~ '^\d{4}-\d{2}-\d{2}' THEN substr(t.date_deadline, 1, 10)::date END AS prazo,
  t.concluida_em, t.conclusao_origem, t.responsible, t.responsible_user_ids, t.responsaveis,
  t.customers_display, t.process_number, t.primeira_vez_vista_em, t.alterado_em, t.synced_at,
  CASE
    WHEN t.status = 'completed' THEN 'concluida'
    WHEN NOT (t.date_deadline ~ '^\d{4}-\d{2}-\d{2}') THEN 'sem_prazo'
    ELSE CASE
      WHEN substr(t.date_deadline, 1, 10)::date < h.hoje THEN 'atrasadas'
      WHEN substr(t.date_deadline, 1, 10)::date = h.hoje THEN 'hoje'
      WHEN substr(t.date_deadline, 1, 10)::date = h.hoje + 1 THEN 'amanha'
      WHEN substr(t.date_deadline, 1, 10)::date <= h.hoje + 4 THEN 'proximos3'
      WHEN substr(t.date_deadline, 1, 10)::date <= h.domingo THEN 'semana'
      ELSE 'depois'
    END
  END AS bloco
FROM public.advbox_tarefas_cache t
CROSS JOIN (
  SELECT d AS hoje, (d - ((extract(isodow FROM d)::int) - 1) + 6) AS domingo
  FROM (SELECT (now() AT TIME ZONE 'America/Fortaleza')::date AS d) z
) h;
GRANT SELECT ON public.tarefas_v TO authenticated, service_role;

-- ═════════ 3. Configuração dos avisos por WhatsApp (linha única) ═════════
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

-- ═════════ 4. Feriados (editável) ═════════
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

-- ═════════ 5. Registro dos avisos (nunca envia o mesmo aviso duas vezes) ═════════
CREATE TABLE IF NOT EXISTS public.notificacoes_tarefas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  chave text NOT NULL UNIQUE,                       -- ex.: manha:2026-12-11:<colaborador>
  tipo text NOT NULL,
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
-- Tipos aceitos: avisos + envios do Assistente de Tarefas (IA).
ALTER TABLE public.notificacoes_tarefas DROP CONSTRAINT IF EXISTS notificacoes_tarefas_tipo_check;
ALTER TABLE public.notificacoes_tarefas ADD CONSTRAINT notificacoes_tarefas_tipo_check
  CHECK (tipo IN ('nova', 'manha', 'amanha', 'gestor', 'teste', 'reenvio',
                  'ia_plano', 'ia_fechamento', 'ia_semanal', 'ia_gestao'));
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

-- ═════════ 6. Assistente de Tarefas (IA) ═════════
-- 6.1 Resultados: plano do dia, atualizações, fechamento, relatório da semana e análise manual.
CREATE TABLE IF NOT EXISTS public.analises_ia (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  escopo text NOT NULL CHECK (escopo IN ('colaborador', 'equipe')),
  colaborador_id uuid REFERENCES public.colaboradores_advbox(id) ON DELETE CASCADE,
  data date NOT NULL,
  conteudo jsonb NOT NULL DEFAULT '{}'::jsonb,
  modelo text,
  criado_em timestamptz NOT NULL DEFAULT now(),
  criado_por uuid
);
-- Se a tabela já existia no formato da migration anterior (uma análise por dia), completa as colunas.
ALTER TABLE public.analises_ia
  ADD COLUMN IF NOT EXISTS tipo text NOT NULL DEFAULT 'analise',
  ADD COLUMN IF NOT EXISTS chave text,
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'pronto',
  ADD COLUMN IF NOT EXISTS texto text,
  ADD COLUMN IF NOT EXISTS assinatura text,
  ADD COLUMN IF NOT EXISTS retrato jsonb,
  ADD COLUMN IF NOT EXISTS origem text NOT NULL DEFAULT 'manual',
  ADD COLUMN IF NOT EXISTS tokens_entrada integer,
  ADD COLUMN IF NOT EXISTS tokens_saida integer;
ALTER TABLE public.analises_ia ALTER COLUMN conteudo SET DEFAULT '{}'::jsonb;
DROP INDEX IF EXISTS public.ux_analises_ia_dia;
UPDATE public.analises_ia
   SET chave = 'analise:' || data::text || ':' || coalesce(colaborador_id::text, 'equipe') || ':' || id::text
 WHERE chave IS NULL;
ALTER TABLE public.analises_ia ALTER COLUMN chave SET NOT NULL;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'analises_ia_tipo_check') THEN
    ALTER TABLE public.analises_ia ADD CONSTRAINT analises_ia_tipo_check
      CHECK (tipo IN ('plano_dia', 'atualizacao', 'fechamento', 'semanal', 'analise'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'analises_ia_status_check') THEN
    ALTER TABLE public.analises_ia ADD CONSTRAINT analises_ia_status_check CHECK (status IN ('gerando', 'pronto'));
  END IF;
END $$;
-- Chave única = nunca gera (nem cobra) duas vezes o mesmo plano/relatório. Ex.: plano:2026-12-14:<colaborador>
CREATE UNIQUE INDEX IF NOT EXISTS ux_analises_ia_chave ON public.analises_ia (chave);
CREATE INDEX IF NOT EXISTS idx_analises_ia_recentes ON public.analises_ia (escopo, colaborador_id, criado_em DESC);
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

-- 6.2 Configuração (linha única). A IA só LÊ e organiza: nada aqui altera tarefa no ADVBox.
CREATE TABLE IF NOT EXISTS public.tarefas_ia_config (
  id smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  automatico boolean NOT NULL DEFAULT true,        -- gera sozinho na agenda (resultado fica só na intranet)
  modelo text NOT NULL DEFAULT 'gpt-4o-mini',
  limite_diario integer NOT NULL DEFAULT 200 CHECK (limite_diario BETWEEN 0 AND 5000),
  hora_plano text NOT NULL DEFAULT '07:30' CHECK (hora_plano ~ '^[0-2][0-9]:[0-5][0-9]$'),
  hora_fechamento text NOT NULL DEFAULT '18:00' CHECK (hora_fechamento ~ '^[0-2][0-9]:[0-5][0-9]$'),
  hora_semanal text NOT NULL DEFAULT '17:00' CHECK (hora_semanal ~ '^[0-2][0-9]:[0-5][0-9]$'),
  atualizacao_inicio text NOT NULL DEFAULT '08:00' CHECK (atualizacao_inicio ~ '^[0-2][0-9]:[0-5][0-9]$'),
  atualizacao_fim text NOT NULL DEFAULT '18:00' CHECK (atualizacao_fim ~ '^[0-2][0-9]:[0-5][0-9]$'),
  atualizacao_intervalo_h integer NOT NULL DEFAULT 2 CHECK (atualizacao_intervalo_h BETWEEN 1 AND 6),
  -- WhatsApp: DESLIGADO e em modo teste até um administrador mudar
  enviar_whatsapp boolean NOT NULL DEFAULT false,
  modo_teste boolean NOT NULL DEFAULT true,
  telefone_teste text,
  enviar_plano boolean NOT NULL DEFAULT true,
  enviar_fechamento boolean NOT NULL DEFAULT false,
  enviar_semanal boolean NOT NULL DEFAULT true,
  enviar_gestao boolean NOT NULL DEFAULT true,     -- resumo semanal da equipe para a gestão
  telefone_gestao text,
  link_intranet text NOT NULL DEFAULT 'https://intranetscd.lovable.app/juridico/tarefas',
  atualizado_em timestamptz NOT NULL DEFAULT now(),
  atualizado_por uuid
);
INSERT INTO public.tarefas_ia_config (id) VALUES (1) ON CONFLICT (id) DO NOTHING;
ALTER TABLE public.tarefas_ia_config ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "IA config: aprovados leem" ON public.tarefas_ia_config;
CREATE POLICY "IA config: aprovados leem" ON public.tarefas_ia_config
  FOR SELECT TO authenticated USING (public.is_approved(auth.uid()));
DROP POLICY IF EXISTS "IA config: admin altera" ON public.tarefas_ia_config;
CREATE POLICY "IA config: admin altera" ON public.tarefas_ia_config
  FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));
REVOKE INSERT, DELETE ON public.tarefas_ia_config FROM authenticated, anon;
GRANT SELECT, UPDATE ON public.tarefas_ia_config TO authenticated;
GRANT ALL ON public.tarefas_ia_config TO service_role;

CREATE OR REPLACE FUNCTION public.tarefas_ia_config_marcar()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.atualizado_em := now();
  NEW.atualizado_por := auth.uid();
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_tarefas_ia_config_marcar ON public.tarefas_ia_config;
CREATE TRIGGER trg_tarefas_ia_config_marcar
  BEFORE UPDATE ON public.tarefas_ia_config
  FOR EACH ROW EXECUTE FUNCTION public.tarefas_ia_config_marcar();

-- 6.3 Registro de uso (controle de custo e limite diário).
CREATE TABLE IF NOT EXISTS public.tarefas_ia_uso (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  criado_em timestamptz NOT NULL DEFAULT now(),
  dia date NOT NULL,                                -- dia em Fortaleza
  tipo text NOT NULL,                               -- plano_dia, atualizacao, fechamento, semanal, analise, chat
  origem text NOT NULL DEFAULT 'agenda',            -- agenda | manual | chat
  colaborador_id uuid REFERENCES public.colaboradores_advbox(id) ON DELETE SET NULL,
  user_id uuid,
  modelo text,
  tokens_entrada integer NOT NULL DEFAULT 0,
  tokens_saida integer NOT NULL DEFAULT 0,
  ok boolean NOT NULL DEFAULT true,
  erro text,
  pergunta text
);
CREATE INDEX IF NOT EXISTS idx_tarefas_ia_uso_dia ON public.tarefas_ia_uso (dia, criado_em DESC);
ALTER TABLE public.tarefas_ia_uso ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "IA uso: admin ou dono leem" ON public.tarefas_ia_uso;
CREATE POLICY "IA uso: admin ou dono leem" ON public.tarefas_ia_uso
  FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin') OR user_id = auth.uid());
REVOKE INSERT, UPDATE, DELETE ON public.tarefas_ia_uso FROM authenticated, anon;
GRANT SELECT ON public.tarefas_ia_uso TO authenticated;
GRANT ALL ON public.tarefas_ia_uso TO service_role;

-- 6.4 Retrato das tarefas de cada colaborador na última verificação: é assim que a atualização
--     de 2 em 2 horas sabe se algo mudou. Se nada mudou, a IA nem é chamada.
CREATE TABLE IF NOT EXISTS public.tarefas_ia_retratos (
  alvo text PRIMARY KEY,                            -- id do colaborador ou 'equipe'
  dia date NOT NULL,
  assinatura text NOT NULL,
  retrato jsonb NOT NULL DEFAULT '{}'::jsonb,
  atualizado_em timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.tarefas_ia_retratos ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.tarefas_ia_retratos FROM authenticated, anon;
GRANT ALL ON public.tarefas_ia_retratos TO service_role;

-- ═════════ 7. Agendamentos (a cada 15 minutos) ═════════
-- O agendamento se identifica com um código guardado só no banco (nenhum secret novo):
-- as funções `tarefas-avisos` e `tarefas-assistente` conferem o cabeçalho x-tarefas-cron com esta tabela.
CREATE TABLE IF NOT EXISTS public.tarefas_cron_token (
  id smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  token text NOT NULL DEFAULT replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  criado_em timestamptz NOT NULL DEFAULT now()
);
INSERT INTO public.tarefas_cron_token (id) VALUES (1) ON CONFLICT (id) DO NOTHING;
ALTER TABLE public.tarefas_cron_token ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.tarefas_cron_token FROM authenticated, anon;
GRANT ALL ON public.tarefas_cron_token TO service_role;

DO $$
DECLARE
  base constant text := 'https://txopfbocqaznnirfvbvh.supabase.co/functions/v1/';
  -- chave pública (anon) do projeto, a mesma já usada pelos outros agendamentos
  anon constant text := 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InR4b3BmYm9jcWF6bm5pcmZ2YnZoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzAzMTU5ODgsImV4cCI6MjA4NTg5MTk4OH0.rbWRwy9tOTUtXdi2yV477-dQacBTTEu5IJw-tWS4OqI';
  comando text;
  alvo record;
BEGIN
  IF to_regproc('cron.schedule') IS NULL OR to_regproc('net.http_post') IS NULL THEN
    RAISE NOTICE 'pg_cron/pg_net indisponíveis: agendamentos de tarefas NÃO criados.';
    RETURN;
  END IF;
  FOR alvo IN
    SELECT * FROM (VALUES
      ('tarefas-avisos-15min',     'tarefas-avisos',     '*/15 * * * *'),
      ('tarefas-assistente-15min', 'tarefas-assistente', '7-59/15 * * * *')
    ) AS v(nome, funcao, quando)
  LOOP
    PERFORM cron.unschedule(j.jobid) FROM cron.job j WHERE j.jobname = alvo.nome;
    comando := format(
      $cmd$SELECT net.http_post(
        url := %L,
        headers := jsonb_build_object('Content-Type', 'application/json', 'apikey', %L,
                                      'x-tarefas-cron', (SELECT token FROM public.tarefas_cron_token WHERE id = 1)),
        body := '{"acao":"tick"}'::jsonb
      );$cmd$, base || alvo.funcao, anon);
    PERFORM cron.schedule(alvo.nome, alvo.quando, comando);
  END LOOP;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'Agendamentos de tarefas não criados: %', SQLERRM;
END $$;

-- Lista dos agendamentos de tarefas (para a tela de conferência; só administradores).
CREATE OR REPLACE FUNCTION public.tarefas_cron_listar()
RETURNS TABLE (jobname text, schedule text, active boolean)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Apenas administradores.';
  END IF;
  IF to_regclass('cron.job') IS NULL THEN RETURN; END IF;
  RETURN QUERY EXECUTE
    'SELECT j.jobname::text, j.schedule::text, j.active FROM cron.job j WHERE j.jobname LIKE ''tarefas-%'' ORDER BY j.jobname';
END;
$$;
REVOKE ALL ON FUNCTION public.tarefas_cron_listar() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.tarefas_cron_listar() TO authenticated, service_role;
