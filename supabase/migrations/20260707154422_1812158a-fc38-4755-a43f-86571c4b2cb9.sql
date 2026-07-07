
CREATE TABLE IF NOT EXISTS public.advbox_push_log (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  lancamento_id UUID NULL,
  action TEXT NOT NULL,
  http_status INT NULL,
  advbox_transaction_id TEXT NULL,
  request_payload JSONB NULL,
  advbox_response JSONB NULL,
  message TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_advbox_push_log_lanc ON public.advbox_push_log(lancamento_id);
CREATE INDEX IF NOT EXISTS idx_advbox_push_log_created ON public.advbox_push_log(created_at DESC);
GRANT SELECT ON public.advbox_push_log TO authenticated;
GRANT ALL ON public.advbox_push_log TO service_role;
ALTER TABLE public.advbox_push_log ENABLE ROW LEVEL SECURITY;
CREATE POLICY "financeiro_read_push_log" ON public.advbox_push_log
  FOR SELECT TO authenticated
  USING (public.has_financial_access(auth.uid()));
