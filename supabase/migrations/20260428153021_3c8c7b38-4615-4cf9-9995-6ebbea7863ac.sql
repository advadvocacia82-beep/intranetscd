
CREATE TABLE public.viabilidade_clientes (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  created_by UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  nome TEXT NOT NULL,
  cpf TEXT NOT NULL,
  data_nascimento DATE,
  telefone TEXT,
  email TEXT,
  endereco TEXT,
  tipo_pessoa TEXT DEFAULT 'fisica',
  rg TEXT,
  profissao TEXT,
  estado_civil TEXT,
  como_conheceu TEXT,
  tipo_acao TEXT,
  descricao_caso TEXT,
  titulo TEXT,
  status TEXT NOT NULL DEFAULT 'pendente',
  parecer_viabilidade TEXT,
  recomendacao TEXT,
  modelo_usado TEXT,
  analise_realizada_em TIMESTAMPTZ,
  documentos TEXT[] DEFAULT '{}',
  observacoes TEXT,
  advbox_customer_id TEXT
);

CREATE INDEX idx_viabilidade_created_by ON public.viabilidade_clientes(created_by);
CREATE INDEX idx_viabilidade_status ON public.viabilidade_clientes(status);
CREATE INDEX idx_viabilidade_cpf ON public.viabilidade_clientes(cpf);

ALTER TABLE public.viabilidade_clientes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Usuarios autenticados podem ver analises"
  ON public.viabilidade_clientes FOR SELECT
  TO authenticated USING (true);

CREATE POLICY "Usuarios podem criar analises"
  ON public.viabilidade_clientes FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = created_by);

CREATE POLICY "Usuarios podem atualizar suas analises ou admin"
  ON public.viabilidade_clientes FOR UPDATE
  TO authenticated
  USING (auth.uid() = created_by OR public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Usuarios podem excluir suas analises ou admin"
  ON public.viabilidade_clientes FOR DELETE
  TO authenticated
  USING (auth.uid() = created_by OR public.has_role(auth.uid(), 'admin'));

CREATE TRIGGER update_viabilidade_clientes_updated_at
  BEFORE UPDATE ON public.viabilidade_clientes
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

INSERT INTO storage.buckets (id, name, public)
VALUES ('viabilidade-docs', 'viabilidade-docs', false)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Usuarios veem seus docs de viabilidade"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'viabilidade-docs'
    AND (auth.uid()::text = (storage.foldername(name))[1] OR public.has_role(auth.uid(), 'admin'))
  );

CREATE POLICY "Usuarios enviam seus docs de viabilidade"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'viabilidade-docs'
    AND auth.uid()::text = (storage.foldername(name))[1]
  );

CREATE POLICY "Usuarios removem seus docs de viabilidade"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'viabilidade-docs'
    AND (auth.uid()::text = (storage.foldername(name))[1] OR public.has_role(auth.uid(), 'admin'))
  );

INSERT INTO public.system_modules (module_key, label, enabled)
VALUES ('viabilidade', 'Viabilidade Jurídica', true)
ON CONFLICT (module_key) DO NOTHING;
