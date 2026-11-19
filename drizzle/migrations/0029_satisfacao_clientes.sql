CREATE TABLE public.satisfacao_respostas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nome_cliente text,
  como_conheceu text NOT NULL,
  quem_indicou text,
  motivos text[] NOT NULL DEFAULT '{}',
  area_juridica text NOT NULL,
  nota_atendimento smallint NOT NULL CHECK (nota_atendimento BETWEEN 0 AND 10),
  nota_comunicacao smallint NOT NULL CHECK (nota_comunicacao BETWEEN 0 AND 10),
  nota_geral smallint NOT NULL CHECK (nota_geral BETWEEN 0 AND 10),
  nota_indicaria smallint NOT NULL CHECK (nota_indicaria BETWEEN 0 AND 10),
  sugestoes text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX satisfacao_respostas_created_idx ON public.satisfacao_respostas (created_at DESC);
GRANT SELECT, DELETE ON public.satisfacao_respostas TO authenticated;
GRANT ALL ON public.satisfacao_respostas TO service_role;
ALTER TABLE public.satisfacao_respostas ENABLE ROW LEVEL SECURITY;
CREATE POLICY satisfacao_admin_select ON public.satisfacao_respostas FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY satisfacao_admin_delete ON public.satisfacao_respostas FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'admin'::app_role));