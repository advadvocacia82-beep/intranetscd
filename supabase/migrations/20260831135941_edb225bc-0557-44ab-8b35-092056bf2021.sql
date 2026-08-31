-- 1. Campos de confiabilidade na cobrança
ALTER TABLE public.asaas_charges
  ADD COLUMN IF NOT EXISTS generation_state text NOT NULL DEFAULT 'CONFIRMADA',
  ADD COLUMN IF NOT EXISTS generation_error text,
  ADD COLUMN IF NOT EXISTS idempotency_key text,
  ADD COLUMN IF NOT EXISTS digitable_line text,
  ADD COLUMN IF NOT EXISTS pix_copia_cola text,
  ADD COLUMN IF NOT EXISTS replaced_by_charge_id text,
  ADD COLUMN IF NOT EXISTS replaces_charge_id text,
  ADD COLUMN IF NOT EXISTS last_validated_at timestamptz,
  ADD COLUMN IF NOT EXISTS gateway_missing boolean NOT NULL DEFAULT false;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'asaas_charges_generation_state_check'
  ) THEN
    ALTER TABLE public.asaas_charges
      ADD CONSTRAINT asaas_charges_generation_state_check
      CHECK (generation_state IN ('CONFIRMADA','FALHA_NA_GERACAO','EM_RECONCILIACAO','CANCELADA','SUBSTITUIDA'));
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS asaas_charges_idempotency_key_uidx
  ON public.asaas_charges (idempotency_key) WHERE idempotency_key IS NOT NULL;

-- 2. Histórico de status
CREATE TABLE IF NOT EXISTS public.asaas_charge_status_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  asaas_id text NOT NULL,
  lancamento_id uuid,
  status_anterior text,
  status_novo text NOT NULL,
  origem text NOT NULL,
  payment_date date,
  paid_value numeric(12,2),
  payment_method text,
  transaction_id text,
  detalhes jsonb,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.asaas_charge_status_history TO authenticated;
GRANT ALL ON public.asaas_charge_status_history TO service_role;

ALTER TABLE public.asaas_charge_status_history ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Financial users can view charge history" ON public.asaas_charge_status_history;
CREATE POLICY "Financial users can view charge history"
  ON public.asaas_charge_status_history FOR SELECT TO authenticated
  USING (public.has_financial_access(auth.uid()));

CREATE INDEX IF NOT EXISTS asaas_charge_status_history_asaas_idx
  ON public.asaas_charge_status_history (asaas_id, created_at DESC);

-- 3. Inconsistências financeiras
CREATE TABLE IF NOT EXISTS public.fin_inconsistencias (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tipo text NOT NULL,
  asaas_id text,
  lancamento_id uuid,
  cliente_nome text,
  cliente_cpf_cnpj text,
  descricao text,
  vencimento date,
  valor_sistema numeric(12,2),
  valor_gateway numeric(12,2),
  status_sistema text,
  status_gateway text,
  data_pagamento date,
  divergencia text,
  correcao text,
  situacao text NOT NULL DEFAULT 'aberta',
  detalhes jsonb,
  detectado_em timestamptz NOT NULL DEFAULT now(),
  resolvido_em timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.fin_inconsistencias TO authenticated;
GRANT ALL ON public.fin_inconsistencias TO service_role;

ALTER TABLE public.fin_inconsistencias ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Financial users can view inconsistencies" ON public.fin_inconsistencias;
CREATE POLICY "Financial users can view inconsistencies"
  ON public.fin_inconsistencias FOR SELECT TO authenticated
  USING (public.has_financial_access(auth.uid()));

DROP POLICY IF EXISTS "Financial users can update inconsistencies" ON public.fin_inconsistencias;
CREATE POLICY "Financial users can update inconsistencies"
  ON public.fin_inconsistencias FOR UPDATE TO authenticated
  USING (public.has_financial_access(auth.uid()));

DROP POLICY IF EXISTS "Financial users can insert inconsistencies" ON public.fin_inconsistencias;
CREATE POLICY "Financial users can insert inconsistencies"
  ON public.fin_inconsistencias FOR INSERT TO authenticated
  WITH CHECK (public.has_financial_access(auth.uid()));

DROP POLICY IF EXISTS "Managers can delete inconsistencies" ON public.fin_inconsistencias;
CREATE POLICY "Managers can delete inconsistencies"
  ON public.fin_inconsistencias FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::app_role) OR public.get_financial_role(auth.uid()) = 'manager');

CREATE UNIQUE INDEX IF NOT EXISTS fin_inconsistencias_abertas_uidx
  ON public.fin_inconsistencias (tipo, coalesce(asaas_id, ''), coalesce(lancamento_id::text, ''))
  WHERE situacao = 'aberta';

DROP TRIGGER IF EXISTS update_fin_inconsistencias_updated_at ON public.fin_inconsistencias;
CREATE TRIGGER update_fin_inconsistencias_updated_at
  BEFORE UPDATE ON public.fin_inconsistencias
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 4. Visão de detecção automática
CREATE OR REPLACE VIEW public.v_fin_cobrancas_problematicas
WITH (security_invoker = true) AS
WITH dup AS (
  SELECT customer_cpf_cnpj, value, due_date, count(*) AS qtd
  FROM public.asaas_charges
  WHERE customer_cpf_cnpj IS NOT NULL
    AND status NOT IN ('DELETED','REFUNDED')
  GROUP BY 1,2,3
  HAVING count(*) > 1
)
SELECT
  c.asaas_id,
  c.customer_name,
  c.customer_cpf_cnpj,
  c.description,
  c.due_date,
  c.value,
  c.status            AS status_gateway,
  c.generation_state,
  c.billing_type,
  c.payment_date,
  l.id                AS lancamento_id,
  l.status            AS status_sistema,
  l.valor             AS valor_sistema,
  CASE
    WHEN c.generation_state = 'FALHA_NA_GERACAO' THEN 'falha_na_geracao'
    WHEN c.gateway_missing THEN 'cobranca_inexistente'
    WHEN c.invoice_url IS NULL AND c.bank_slip_url IS NULL
         AND c.status IN ('PENDING','OVERDUE') THEN 'boleto_invalido'
    WHEN c.billing_type = 'PIX' AND c.pix_copia_cola IS NULL AND c.pix_qr_code IS NULL
         AND c.status IN ('PENDING','OVERDUE') THEN 'pix_invalido'
    WHEN c.status IN ('RECEIVED','CONFIRMED','RECEIVED_IN_CASH')
         AND l.status IN ('pendente','atrasado','vencido','a_vencer') THEN 'parcela_paga_pendente'
    WHEN c.status IN ('RECEIVED','CONFIRMED','RECEIVED_IN_CASH') AND l.id IS NULL THEN 'pagamento_sem_baixa'
    WHEN l.id IS NOT NULL AND abs(coalesce(l.valor,0) - c.value) > 0.01 THEN 'valor_divergente'
    WHEN c.status IN ('DELETED','REFUNDED','CHARGEBACK','REPROVED')
         AND coalesce(l.status,'') IN ('pendente','atrasado','vencido','a_vencer') THEN 'cobranca_cancelada_em_aberto'
    WHEN d.qtd IS NOT NULL THEN 'cobranca_duplicada'
  END AS tipo
FROM public.asaas_charges c
LEFT JOIN public.fin_lancamentos l ON l.asaas_charge_id = c.asaas_id
LEFT JOIN dup d
  ON d.customer_cpf_cnpj = c.customer_cpf_cnpj AND d.value = c.value AND d.due_date = c.due_date;

GRANT SELECT ON public.v_fin_cobrancas_problematicas TO authenticated;