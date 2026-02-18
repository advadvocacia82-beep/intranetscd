
-- Biblioteca de documentos: pastas e arquivos
CREATE TABLE IF NOT EXISTS public.doc_pastas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nome text NOT NULL,
  parent_id uuid REFERENCES public.doc_pastas(id) ON DELETE CASCADE,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.doc_pastas ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can manage pastas"
  ON public.doc_pastas FOR ALL
  TO authenticated
  USING (true)
  WITH CHECK (true);

CREATE TABLE IF NOT EXISTS public.doc_arquivos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nome text NOT NULL,
  tipo text NOT NULL DEFAULT 'Outro',
  pasta_id uuid REFERENCES public.doc_pastas(id) ON DELETE SET NULL,
  file_url text,
  file_name text,
  file_size bigint,
  file_type text,
  conteudo text,
  versao integer NOT NULL DEFAULT 1,
  tags text[] DEFAULT '{}',
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.doc_arquivos ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can manage arquivos"
  ON public.doc_arquivos FOR ALL
  TO authenticated
  USING (true)
  WITH CHECK (true);

CREATE TABLE IF NOT EXISTS public.doc_versoes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  arquivo_id uuid NOT NULL REFERENCES public.doc_arquivos(id) ON DELETE CASCADE,
  versao integer NOT NULL,
  file_url text,
  conteudo text,
  observacoes text,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.doc_versoes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can manage versoes"
  ON public.doc_versoes FOR ALL
  TO authenticated
  USING (true)
  WITH CHECK (true);

-- Solicitações administrativas
CREATE TABLE IF NOT EXISTS public.solicitacoes_admin (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tipo text NOT NULL,
  assunto text NOT NULL,
  descricao text,
  status text NOT NULL DEFAULT 'aberta',
  solicitante_id uuid NOT NULL,
  responsavel_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.solicitacoes_admin ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own requests"
  ON public.solicitacoes_admin FOR SELECT
  TO authenticated
  USING (auth.uid() = solicitante_id OR public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Users can create requests"
  ON public.solicitacoes_admin FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = solicitante_id);

CREATE POLICY "Admins can update all requests"
  ON public.solicitacoes_admin FOR UPDATE
  TO authenticated
  USING (auth.uid() = solicitante_id OR public.has_role(auth.uid(), 'admin'));

CREATE TABLE IF NOT EXISTS public.solicitacoes_comentarios (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  solicitacao_id uuid NOT NULL REFERENCES public.solicitacoes_admin(id) ON DELETE CASCADE,
  autor_id uuid NOT NULL,
  conteudo text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.solicitacoes_comentarios ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Participants can manage comments"
  ON public.solicitacoes_comentarios FOR ALL
  TO authenticated
  USING (
    public.has_role(auth.uid(), 'admin') OR
    EXISTS (
      SELECT 1 FROM public.solicitacoes_admin s
      WHERE s.id = solicitacao_id AND s.solicitante_id = auth.uid()
    )
  )
  WITH CHECK (auth.uid() = autor_id);

-- Storage bucket for doc library
INSERT INTO storage.buckets (id, name, public) VALUES ('documentos-biblioteca', 'documentos-biblioteca', false)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Auth users can upload to doc library"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'documentos-biblioteca');

CREATE POLICY "Auth users can read doc library"
  ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'documentos-biblioteca');

CREATE POLICY "Auth users can delete from doc library"
  ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'documentos-biblioteca');
