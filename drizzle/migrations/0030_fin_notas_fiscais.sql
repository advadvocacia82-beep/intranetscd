CREATE TABLE public.fin_notas_fiscais (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  asaas_invoice_id text UNIQUE,
  asaas_payment_id text,
  asaas_customer_id text,
  customer_name text,
  origem text NOT NULL DEFAULT 'manual',
  status text NOT NULL DEFAULT 'PENDENTE_ENVIO',
  valor numeric(14,2) NOT NULL,
  data_efetiva date,
  descricao_servico text,
  observacoes text,
  municipal_service_code text,
  municipal_service_id text,
  municipal_service_name text,
  impostos jsonb,
  numero text,
  pdf_url text,
  xml_url text,
  erro text,
  payload jsonb,
  criado_por uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX fin_notas_fiscais_payment_ativa ON public.fin_notas_fiscais(asaas_payment_id)
  WHERE asaas_payment_id IS NOT NULL AND status NOT IN ('CANCELED','ERROR','FALHA_ENVIO');
CREATE INDEX fin_notas_fiscais_created ON public.fin_notas_fiscais(created_at DESC);
GRANT SELECT ON public.fin_notas_fiscais TO authenticated;
GRANT ALL ON public.fin_notas_fiscais TO service_role;
ALTER TABLE public.fin_notas_fiscais ENABLE ROW LEVEL SECURITY;
CREATE POLICY "fin nf leitura" ON public.fin_notas_fiscais FOR SELECT TO authenticated
  USING (public.is_approved(auth.uid()) AND public.has_financial_access(auth.uid()));

CREATE TABLE public.fin_notas_fiscais_eventos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nota_id uuid REFERENCES public.fin_notas_fiscais(id) ON DELETE SET NULL,
  asaas_invoice_id text,
  event_id text UNIQUE,
  tipo text NOT NULL,
  status_anterior text,
  status_novo text,
  mensagem text,
  detalhes jsonb,
  user_id uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX fin_nf_eventos_nota ON public.fin_notas_fiscais_eventos(nota_id, created_at DESC);
GRANT SELECT ON public.fin_notas_fiscais_eventos TO authenticated;
GRANT ALL ON public.fin_notas_fiscais_eventos TO service_role;
ALTER TABLE public.fin_notas_fiscais_eventos ENABLE ROW LEVEL SECURITY;
CREATE POLICY "fin nf eventos leitura" ON public.fin_notas_fiscais_eventos FOR SELECT TO authenticated
  USING (public.is_approved(auth.uid()) AND public.has_financial_access(auth.uid()));

CREATE TABLE public.fin_notas_config (
  id int PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  emissao_automatica boolean NOT NULL DEFAULT false,
  descricao_padrao text,
  observacoes_padrao text,
  municipal_service_code text,
  municipal_service_id text,
  municipal_service_name text,
  impostos jsonb NOT NULL DEFAULT '{"retainIss":false,"iss":0,"cofins":0,"csll":0,"inss":0,"ir":0,"pis":0}'::jsonb,
  updated_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO public.fin_notas_config (id) VALUES (1);
GRANT SELECT ON public.fin_notas_config TO authenticated;
GRANT ALL ON public.fin_notas_config TO service_role;
ALTER TABLE public.fin_notas_config ENABLE ROW LEVEL SECURITY;
CREATE POLICY "fin nf config leitura" ON public.fin_notas_config FOR SELECT TO authenticated
  USING (public.is_approved(auth.uid()) AND public.has_financial_access(auth.uid()));