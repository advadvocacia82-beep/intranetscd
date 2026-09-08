ALTER TABLE public.asaas_charges
  ADD COLUMN IF NOT EXISTS installment_id text,
  ADD COLUMN IF NOT EXISTS installment_number integer,
  ADD COLUMN IF NOT EXISTS installment_count integer,
  ADD COLUMN IF NOT EXISTS pdf_fingerprint text,
  ADD COLUMN IF NOT EXISTS canceled_at timestamptz,
  ADD COLUMN IF NOT EXISTS canceled_by uuid,
  ADD COLUMN IF NOT EXISTS cancel_reason text,
  ADD COLUMN IF NOT EXISTS cancel_gateway_response jsonb;

CREATE INDEX IF NOT EXISTS asaas_charges_installment_idx ON public.asaas_charges (installment_id) WHERE installment_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS asaas_charges_external_ref_ativa_uidx
  ON public.asaas_charges (external_reference)
  WHERE external_reference IS NOT NULL AND canceled_at IS NULL;

CREATE TABLE IF NOT EXISTS public.asaas_documento_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid,
  operacao text NOT NULL,
  asaas_id text,
  installment_id text,
  lancamento_id uuid,
  customer_name text,
  installment_number integer,
  due_date date,
  value numeric,
  status_gateway text,
  resultado text NOT NULL,
  motivo text,
  duracao_ms integer,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.asaas_documento_log TO authenticated;
GRANT ALL ON public.asaas_documento_log TO service_role;

ALTER TABLE public.asaas_documento_log ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Financeiro pode ver o log de documentos"
  ON public.asaas_documento_log FOR SELECT TO authenticated
  USING (public.has_financial_access(auth.uid()));

CREATE INDEX IF NOT EXISTS asaas_documento_log_created_idx ON public.asaas_documento_log (created_at DESC);
CREATE INDEX IF NOT EXISTS asaas_documento_log_charge_idx ON public.asaas_documento_log (asaas_id);