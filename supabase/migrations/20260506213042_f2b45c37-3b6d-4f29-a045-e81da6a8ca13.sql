
CREATE TABLE public.asaas_transfers (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  asaas_transfer_id TEXT UNIQUE,
  transfer_type TEXT NOT NULL CHECK (transfer_type IN ('PIX','TED','INTERNAL')),
  pix_subtype TEXT CHECK (pix_subtype IN ('KEY','QRCODE','CPF','MANUAL','EMAIL','PHONE','EVP')),
  recipient_name TEXT,
  recipient_cpf_cnpj TEXT,
  bank_code TEXT,
  bank_name TEXT,
  agency TEXT,
  account TEXT,
  account_digit TEXT,
  account_type TEXT,
  pix_key TEXT,
  pix_key_type TEXT,
  pix_qrcode_payload TEXT,
  value NUMERIC(14,2) NOT NULL CHECK (value > 0),
  description TEXT,
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','BANK_PROCESSING','DONE','FAILED','CANCELLED')),
  scheduled_date DATE,
  effective_date DATE,
  receipt_url TEXT,
  raw_response JSONB,
  error_message TEXT,
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_asaas_transfers_status ON public.asaas_transfers(status);
CREATE INDEX idx_asaas_transfers_type ON public.asaas_transfers(transfer_type);
CREATE INDEX idx_asaas_transfers_created_at ON public.asaas_transfers(created_at DESC);

ALTER TABLE public.asaas_transfers ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Financial users can view transfers"
  ON public.asaas_transfers FOR SELECT
  USING (public.has_financial_access(auth.uid()));

CREATE POLICY "Operators and managers can create transfers"
  ON public.asaas_transfers FOR INSERT
  WITH CHECK (public.get_financial_role(auth.uid()) IN ('operator','manager'));

CREATE POLICY "Operators and managers can update transfers"
  ON public.asaas_transfers FOR UPDATE
  USING (public.get_financial_role(auth.uid()) IN ('operator','manager'));

CREATE TRIGGER update_asaas_transfers_updated_at
  BEFORE UPDATE ON public.asaas_transfers
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


CREATE TABLE public.asaas_payment_logs (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  transfer_id UUID REFERENCES public.asaas_transfers(id) ON DELETE SET NULL,
  event_type TEXT NOT NULL,
  status TEXT,
  user_id UUID,
  payload JSONB,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_asaas_payment_logs_created_at ON public.asaas_payment_logs(created_at DESC);
CREATE INDEX idx_asaas_payment_logs_transfer ON public.asaas_payment_logs(transfer_id);

ALTER TABLE public.asaas_payment_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Financial users can view payment logs"
  ON public.asaas_payment_logs FOR SELECT
  USING (public.has_financial_access(auth.uid()));

CREATE POLICY "Service role inserts payment logs"
  ON public.asaas_payment_logs FOR INSERT
  WITH CHECK (true);
