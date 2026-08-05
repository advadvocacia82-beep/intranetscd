-- 1) Colaboradores: chave ADVBOX e campos complementares
ALTER TABLE public.rh_colaboradores
  ADD COLUMN IF NOT EXISTS advbox_user_id integer,
  ADD COLUMN IF NOT EXISTS setor text,
  ADD COLUMN IF NOT EXISTS unidade text,
  ADD COLUMN IF NOT EXISTS foto_url text,
  ADD COLUMN IF NOT EXISTS observacoes text,
  ADD COLUMN IF NOT EXISTS origem text NOT NULL DEFAULT 'manual';

CREATE UNIQUE INDEX IF NOT EXISTS rh_colaboradores_advbox_user_id_key
  ON public.rh_colaboradores(advbox_user_id) WHERE advbox_user_id IS NOT NULL;

ALTER TABLE public.rh_colaboradores ALTER COLUMN created_by DROP NOT NULL;

-- 2) Tabela complementar vinculada ao ADVBOX
CREATE TABLE IF NOT EXISTS public.rh_colaboradores_detalhes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  advbox_user_id integer NOT NULL UNIQUE,
  colaborador_id uuid REFERENCES public.rh_colaboradores(id) ON DELETE CASCADE,
  data_nascimento date,
  data_admissao date,
  cargo text,
  setor text,
  unidade text,
  departamento_id uuid REFERENCES public.rh_departamentos(id) ON DELETE SET NULL,
  gestor_id uuid REFERENCES public.rh_colaboradores(id) ON DELETE SET NULL,
  telefone text,
  email_pessoal text,
  foto_url text,
  status text NOT NULL DEFAULT 'ativo',
  endereco text,
  documentos jsonb NOT NULL DEFAULT '[]'::jsonb,
  observacoes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.rh_colaboradores_detalhes TO authenticated;
GRANT ALL ON public.rh_colaboradores_detalhes TO service_role;
ALTER TABLE public.rh_colaboradores_detalhes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Aprovados podem ver detalhes" ON public.rh_colaboradores_detalhes
  FOR SELECT TO authenticated USING (public.is_approved(auth.uid()));
CREATE POLICY "RH pode gerenciar detalhes" ON public.rh_colaboradores_detalhes
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'administrativo'))
  WITH CHECK (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'administrativo'));
CREATE TRIGGER trg_rh_colab_detalhes_updated BEFORE UPDATE ON public.rh_colaboradores_detalhes
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 3) Auditoria de sincronização
CREATE TABLE IF NOT EXISTS public.rh_sync_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  fonte text NOT NULL DEFAULT 'advbox',
  status text NOT NULL DEFAULT 'running',
  importados integer NOT NULL DEFAULT 0,
  atualizados integer NOT NULL DEFAULT 0,
  erros integer NOT NULL DEFAULT 0,
  total_advbox integer NOT NULL DEFAULT 0,
  mensagem text,
  detalhes jsonb,
  started_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.rh_sync_runs TO authenticated;
GRANT ALL ON public.rh_sync_runs TO service_role;
ALTER TABLE public.rh_sync_runs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Aprovados podem ver sync runs" ON public.rh_sync_runs
  FOR SELECT TO authenticated USING (public.is_approved(auth.uid()));
CREATE TRIGGER trg_rh_sync_runs_updated BEFORE UPDATE ON public.rh_sync_runs
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 4) Banco de talentos: campos de busca e favoritos
ALTER TABLE public.rh_candidatos
  ADD COLUMN IF NOT EXISTS cidade text,
  ADD COLUMN IF NOT EXISTS estado text,
  ADD COLUMN IF NOT EXISTS profissao text,
  ADD COLUMN IF NOT EXISTS experiencia_anos integer,
  ADD COLUMN IF NOT EXISTS area_interesse text,
  ADD COLUMN IF NOT EXISTS favorito boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS notificar_vagas boolean NOT NULL DEFAULT true;

-- 5) Histórico do processo seletivo
CREATE TABLE IF NOT EXISTS public.rh_aplicacao_eventos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  aplicacao_id uuid NOT NULL REFERENCES public.rh_aplicacoes(id) ON DELETE CASCADE,
  etapa_anterior text,
  etapa_nova text,
  nota integer,
  observacao text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.rh_aplicacao_eventos TO authenticated;
GRANT ALL ON public.rh_aplicacao_eventos TO service_role;
ALTER TABLE public.rh_aplicacao_eventos ENABLE ROW LEVEL SECURITY;
CREATE POLICY "RH ve eventos de aplicacao" ON public.rh_aplicacao_eventos
  FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'administrativo'));
CREATE POLICY "RH cria eventos de aplicacao" ON public.rh_aplicacao_eventos
  FOR INSERT TO authenticated
  WITH CHECK (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'administrativo'));

-- 6) Treinamentos: prova, leitura e certificado
ALTER TABLE public.rh_inscricoes
  ADD COLUMN IF NOT EXISTS nota numeric,
  ADD COLUMN IF NOT EXISTS leitura_confirmada boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS certificado_emitido boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS prova_respostas jsonb;