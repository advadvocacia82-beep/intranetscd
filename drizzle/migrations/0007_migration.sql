CREATE TABLE public.form_documentos_gerados (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  resposta_id uuid NOT NULL REFERENCES public.form_respostas(id) ON DELETE CASCADE,
  tipo text NOT NULL CHECK (tipo IN ('procuracao','hipossuficiencia','contrato')),
  versao integer NOT NULL DEFAULT 1,
  titulo text NOT NULL,
  conteudo text NOT NULL,
  dados jsonb NOT NULL DEFAULT '{}'::jsonb,
  cliente_advbox_id text,
  cliente_nome text,
  drive_file_id text,
  drive_folder_id text,
  salvo_drive_em timestamptz,
  user_id uuid,
  user_email text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.form_documentos_gerados TO authenticated;
GRANT ALL ON public.form_documentos_gerados TO service_role;
ALTER TABLE public.form_documentos_gerados ENABLE ROW LEVEL SECURITY;
CREATE POLICY "form_docs_gerados_ler" ON public.form_documentos_gerados
  FOR SELECT TO authenticated USING (public.is_approved(auth.uid()));
CREATE POLICY "form_docs_gerados_inserir" ON public.form_documentos_gerados
  FOR INSERT TO authenticated WITH CHECK (public.is_approved(auth.uid()));
CREATE POLICY "form_docs_gerados_atualizar" ON public.form_documentos_gerados
  FOR UPDATE TO authenticated USING (public.is_approved(auth.uid())) WITH CHECK (public.is_approved(auth.uid()));
CREATE INDEX idx_form_docs_gerados_resposta ON public.form_documentos_gerados(resposta_id, tipo, versao DESC);