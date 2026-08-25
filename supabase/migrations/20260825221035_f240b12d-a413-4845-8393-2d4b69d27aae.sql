CREATE TABLE public.documentos_marcados (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  codigo_verificacao text NOT NULL UNIQUE,
  nome_cliente text NOT NULL,
  iniciais_cliente text NOT NULL,
  numero_processo text,
  data_marcacao date NOT NULL DEFAULT current_date,
  hash_original text NOT NULL,
  hash_marcado text,
  nome_arquivo text NOT NULL,
  intensidade text NOT NULL DEFAULT 'discreta',
  observacao text,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_documentos_marcados_codigo ON public.documentos_marcados (codigo_verificacao);
CREATE INDEX idx_documentos_marcados_hash ON public.documentos_marcados (hash_original);

GRANT SELECT, INSERT ON public.documentos_marcados TO authenticated;
GRANT ALL ON public.documentos_marcados TO service_role;

ALTER TABLE public.documentos_marcados ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Aprovados leem documentos marcados"
  ON public.documentos_marcados FOR SELECT TO authenticated
  USING (public.is_approved(auth.uid()));

CREATE POLICY "Aprovados registram documentos marcados"
  ON public.documentos_marcados FOR INSERT TO authenticated
  WITH CHECK (public.is_approved(auth.uid()) AND created_by = auth.uid());

CREATE OR REPLACE FUNCTION public.verificar_documento_marcado(p_codigo text)
RETURNS TABLE (
  encontrado boolean,
  iniciais_cliente text,
  numero_processo text,
  data_marcacao date,
  hash_original text,
  intensidade text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT true, d.iniciais_cliente, d.numero_processo, d.data_marcacao, d.hash_original, d.intensidade
  FROM public.documentos_marcados d
  WHERE d.codigo_verificacao = p_codigo
  LIMIT 1
$$;

GRANT EXECUTE ON FUNCTION public.verificar_documento_marcado(text) TO anon, authenticated;