-- ─────────────────────────────────────────────────────────────
-- Módulo Formulários (captação de clientes novos)
-- ─────────────────────────────────────────────────────────────

CREATE TABLE public.form_formularios (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nome text NOT NULL,
  area text NOT NULL DEFAULT 'geral',
  descricao text,
  slug text NOT NULL UNIQUE,
  token_publico text NOT NULL UNIQUE DEFAULT encode(gen_random_bytes(24), 'hex'),
  ativo boolean NOT NULL DEFAULT true,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.form_formularios TO authenticated;
GRANT ALL ON public.form_formularios TO service_role;
ALTER TABLE public.form_formularios ENABLE ROW LEVEL SECURITY;
CREATE POLICY "form_formularios_aprovados" ON public.form_formularios
  FOR ALL TO authenticated
  USING (public.is_approved(auth.uid())) WITH CHECK (public.is_approved(auth.uid()));

CREATE TABLE public.form_campos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  formulario_id uuid NOT NULL REFERENCES public.form_formularios(id) ON DELETE CASCADE,
  chave text NOT NULL,
  rotulo text NOT NULL,
  tipo text NOT NULL DEFAULT 'texto',
  ajuda text,
  obrigatorio boolean NOT NULL DEFAULT false,
  ordem integer NOT NULL DEFAULT 0,
  opcoes jsonb NOT NULL DEFAULT '[]'::jsonb,
  condicao_chave text,
  condicao_valores jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (formulario_id, chave)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.form_campos TO authenticated;
GRANT ALL ON public.form_campos TO service_role;
ALTER TABLE public.form_campos ENABLE ROW LEVEL SECURITY;
CREATE POLICY "form_campos_aprovados" ON public.form_campos
  FOR ALL TO authenticated
  USING (public.is_approved(auth.uid())) WITH CHECK (public.is_approved(auth.uid()));
CREATE INDEX idx_form_campos_formulario ON public.form_campos(formulario_id, ordem);

CREATE TABLE public.form_respostas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  formulario_id uuid NOT NULL REFERENCES public.form_formularios(id) ON DELETE CASCADE,
  nome text,
  cpf text,
  telefone text,
  cidade text,
  area text,
  assunto text,
  dados jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'novo',
  observacoes text,
  consentimento_aceito boolean NOT NULL DEFAULT false,
  consentimento_em timestamptz,
  consentimento_texto text,
  origem_user_agent text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.form_respostas TO authenticated;
GRANT ALL ON public.form_respostas TO service_role;
ALTER TABLE public.form_respostas ENABLE ROW LEVEL SECURITY;
CREATE POLICY "form_respostas_aprovados" ON public.form_respostas
  FOR ALL TO authenticated
  USING (public.is_approved(auth.uid())) WITH CHECK (public.is_approved(auth.uid()));
CREATE INDEX idx_form_respostas_status ON public.form_respostas(status, created_at DESC);
CREATE INDEX idx_form_respostas_formulario ON public.form_respostas(formulario_id, created_at DESC);

CREATE TABLE public.form_resposta_arquivos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  resposta_id uuid NOT NULL REFERENCES public.form_respostas(id) ON DELETE CASCADE,
  campo_chave text,
  nome text NOT NULL,
  mime text,
  tamanho bigint,
  storage_path text NOT NULL,
  drive_file_id text,
  drive_folder_id text,
  enviado_drive_em timestamptz,
  enviado_drive_por uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.form_resposta_arquivos TO authenticated;
GRANT ALL ON public.form_resposta_arquivos TO service_role;
ALTER TABLE public.form_resposta_arquivos ENABLE ROW LEVEL SECURITY;
CREATE POLICY "form_resposta_arquivos_aprovados" ON public.form_resposta_arquivos
  FOR ALL TO authenticated
  USING (public.is_approved(auth.uid())) WITH CHECK (public.is_approved(auth.uid()));
CREATE INDEX idx_form_arquivos_resposta ON public.form_resposta_arquivos(resposta_id);

CREATE TABLE public.form_resposta_eventos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  resposta_id uuid NOT NULL REFERENCES public.form_respostas(id) ON DELETE CASCADE,
  tipo text NOT NULL,
  de_status text,
  para_status text,
  detalhe text,
  user_id uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.form_resposta_eventos TO authenticated;
GRANT ALL ON public.form_resposta_eventos TO service_role;
ALTER TABLE public.form_resposta_eventos ENABLE ROW LEVEL SECURITY;
CREATE POLICY "form_eventos_ler" ON public.form_resposta_eventos
  FOR SELECT TO authenticated USING (public.is_approved(auth.uid()));
CREATE POLICY "form_eventos_inserir" ON public.form_resposta_eventos
  FOR INSERT TO authenticated WITH CHECK (public.is_approved(auth.uid()));
CREATE INDEX idx_form_eventos_resposta ON public.form_resposta_eventos(resposta_id, created_at DESC);

CREATE TABLE public.form_drive_envios (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  resposta_id uuid NOT NULL REFERENCES public.form_respostas(id) ON DELETE CASCADE,
  user_id uuid,
  user_email text,
  cliente_advbox_id bigint,
  cliente_nome text,
  cliente_documento text,
  pasta_id text,
  pasta_nome text,
  arquivos jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.form_drive_envios TO authenticated;
GRANT ALL ON public.form_drive_envios TO service_role;
ALTER TABLE public.form_drive_envios ENABLE ROW LEVEL SECURITY;
CREATE POLICY "form_drive_envios_ler" ON public.form_drive_envios
  FOR SELECT TO authenticated USING (public.is_approved(auth.uid()));
CREATE POLICY "form_drive_envios_inserir" ON public.form_drive_envios
  FOR INSERT TO authenticated WITH CHECK (public.is_approved(auth.uid()));

CREATE TABLE public.form_config (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  consentimento_texto text NOT NULL DEFAULT 'Autorizo o escritório SCD Advocacia a tratar os dados e documentos aqui informados exclusivamente para análise do meu caso, conforme a Lei Geral de Proteção de Dados (Lei 13.709/2018). Posso solicitar a exclusão dos meus dados a qualquer momento.',
  formatos_permitidos jsonb NOT NULL DEFAULT '["application/pdf","image/jpeg","image/png","image/webp","image/heic"]'::jsonb,
  tamanho_max_mb integer NOT NULL DEFAULT 15,
  max_arquivos integer NOT NULL DEFAULT 15,
  mensagem_final text NOT NULL DEFAULT 'Recebemos suas informações. Nossa equipe fará a análise e entrará em contato pelo telefone informado.',
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid
);
GRANT SELECT, INSERT, UPDATE ON public.form_config TO authenticated;
GRANT ALL ON public.form_config TO service_role;
ALTER TABLE public.form_config ENABLE ROW LEVEL SECURITY;
CREATE POLICY "form_config_aprovados" ON public.form_config
  FOR ALL TO authenticated
  USING (public.is_approved(auth.uid())) WITH CHECK (public.is_approved(auth.uid()));

INSERT INTO public.form_config (id) VALUES (true) ON CONFLICT (id) DO NOTHING;

-- updated_at automático
CREATE TRIGGER trg_form_formularios_updated BEFORE UPDATE ON public.form_formularios
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER trg_form_campos_updated BEFORE UPDATE ON public.form_campos
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER trg_form_respostas_updated BEFORE UPDATE ON public.form_respostas
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();