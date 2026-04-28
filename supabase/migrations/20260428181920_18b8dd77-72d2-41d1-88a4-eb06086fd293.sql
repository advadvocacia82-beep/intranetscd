
CREATE TABLE public.asaas_charges (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  asaas_id TEXT NOT NULL UNIQUE,
  asaas_customer_id TEXT,
  customer_name TEXT NOT NULL,
  customer_cpf_cnpj TEXT,
  customer_email TEXT,
  customer_phone TEXT,
  internal_customer_id UUID,
  internal_invoice_ref TEXT,
  billing_type TEXT NOT NULL CHECK (billing_type IN ('BOLETO','PIX','CREDIT_CARD','UNDEFINED')),
  value NUMERIC(12,2) NOT NULL,
  net_value NUMERIC(12,2),
  due_date DATE NOT NULL,
  description TEXT,
  external_reference TEXT,
  status TEXT NOT NULL DEFAULT 'PENDING',
  payment_date DATE,
  client_payment_date DATE,
  paid_value NUMERIC(12,2),
  invoice_url TEXT,
  bank_slip_url TEXT,
  transaction_receipt_url TEXT,
  pix_qr_code TEXT,
  pix_payload TEXT,
  bank_slip_barcode TEXT,
  raw_payload JSONB,
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_asaas_charges_status ON public.asaas_charges(status);
CREATE INDEX idx_asaas_charges_due_date ON public.asaas_charges(due_date);
CREATE INDEX idx_asaas_charges_customer_cpf ON public.asaas_charges(customer_cpf_cnpj);
CREATE INDEX idx_asaas_charges_internal_customer ON public.asaas_charges(internal_customer_id);

ALTER TABLE public.asaas_charges ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Financial users can view charges"
  ON public.asaas_charges FOR SELECT TO authenticated
  USING (public.has_financial_access(auth.uid()));

CREATE POLICY "Financial users can insert charges"
  ON public.asaas_charges FOR INSERT TO authenticated
  WITH CHECK (public.has_financial_access(auth.uid()));

CREATE POLICY "Financial users can update charges"
  ON public.asaas_charges FOR UPDATE TO authenticated
  USING (public.has_financial_access(auth.uid()));

CREATE POLICY "Admins can delete charges"
  ON public.asaas_charges FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

CREATE TRIGGER update_asaas_charges_updated_at
  BEFORE UPDATE ON public.asaas_charges
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TABLE public.asaas_webhook_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id TEXT UNIQUE,
  event_type TEXT NOT NULL,
  asaas_payment_id TEXT,
  payload JSONB NOT NULL,
  processed BOOLEAN NOT NULL DEFAULT false,
  error_message TEXT,
  received_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_asaas_webhook_events_payment ON public.asaas_webhook_events(asaas_payment_id);
CREATE INDEX idx_asaas_webhook_events_type ON public.asaas_webhook_events(event_type);

ALTER TABLE public.asaas_webhook_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Financial users can view webhook events"
  ON public.asaas_webhook_events FOR SELECT TO authenticated
  USING (public.has_financial_access(auth.uid()));

INSERT INTO public.system_modules (module_key, label, enabled)
VALUES ('cobrancas-asaas', 'Cobranças Asaas', true)
ON CONFLICT (module_key) DO NOTHING;
