CREATE TABLE public.fin_contratos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cliente_nome text NOT NULL,
  cliente_advbox_id integer NULL,
  descricao text,
  valor_total numeric(14,2) NOT NULL CHECK (valor_total > 0),
  data_contrato date NOT NULL DEFAULT current_date,
  status text NOT NULL DEFAULT 'ativo' CHECK (status IN ('ativo','encerrado','cancelado')),
  observacoes text,
  created_by uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz NULL
);
CREATE TABLE public.fin_contrato_lancamentos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  contrato_id uuid NOT NULL REFERENCES public.fin_contratos(id) ON DELETE CASCADE,
  lancamento_id uuid NOT NULL REFERENCES public.fin_lancamentos(id) ON DELETE CASCADE,
  created_by uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fin_contrato_lancamentos_lancamento_unique UNIQUE (lancamento_id)
);
CREATE INDEX idx_fin_contrato_lancamentos_contrato ON public.fin_contrato_lancamentos(contrato_id);
CREATE INDEX idx_fin_contratos_cliente ON public.fin_contratos(cliente_nome) WHERE deleted_at IS NULL;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.fin_contratos TO authenticated;
GRANT ALL ON public.fin_contratos TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.fin_contrato_lancamentos TO authenticated;
GRANT ALL ON public.fin_contrato_lancamentos TO service_role;

ALTER TABLE public.fin_contratos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fin_contrato_lancamentos ENABLE ROW LEVEL SECURITY;

CREATE POLICY "fin_contratos select" ON public.fin_contratos FOR SELECT TO authenticated USING (public.has_financial_access(auth.uid()));
CREATE POLICY "fin_contratos insert" ON public.fin_contratos FOR INSERT TO authenticated WITH CHECK (public.has_financial_access(auth.uid()));
CREATE POLICY "fin_contratos update" ON public.fin_contratos FOR UPDATE TO authenticated USING (public.has_financial_access(auth.uid())) WITH CHECK (public.has_financial_access(auth.uid()));
CREATE POLICY "fin_contratos delete" ON public.fin_contratos FOR DELETE TO authenticated USING (public.has_role(auth.uid(),'admin'::app_role) OR public.get_financial_role(auth.uid()) = 'manager');

CREATE POLICY "fin_contrato_lanc select" ON public.fin_contrato_lancamentos FOR SELECT TO authenticated USING (public.has_financial_access(auth.uid()));
CREATE POLICY "fin_contrato_lanc insert" ON public.fin_contrato_lancamentos FOR INSERT TO authenticated WITH CHECK (public.has_financial_access(auth.uid()));
CREATE POLICY "fin_contrato_lanc delete" ON public.fin_contrato_lancamentos FOR DELETE TO authenticated USING (public.has_financial_access(auth.uid()));

CREATE OR REPLACE FUNCTION public.fin_contratos_touch() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at := now(); RETURN NEW; END $$;
CREATE TRIGGER trg_fin_contratos_touch BEFORE UPDATE ON public.fin_contratos FOR EACH ROW EXECUTE FUNCTION public.fin_contratos_touch();