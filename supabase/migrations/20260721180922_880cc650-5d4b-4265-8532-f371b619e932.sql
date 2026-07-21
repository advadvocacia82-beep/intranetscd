
ALTER TABLE public.portal_clientes
  ADD COLUMN IF NOT EXISTS ultima_sincronizacao_advbox TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS status_sincronizacao TEXT,
  ADD COLUMN IF NOT EXISTS ultima_sync_resultado JSONB;

CREATE INDEX IF NOT EXISTS idx_advbox_clients_document ON public.advbox_clients(document);
CREATE INDEX IF NOT EXISTS idx_advbox_clients_cpf ON public.advbox_clients(cpf);
CREATE INDEX IF NOT EXISTS idx_advbox_lawsuits_customer_id ON public.advbox_lawsuits(customer_id);
CREATE INDEX IF NOT EXISTS idx_advbox_movements_lawsuit_id ON public.advbox_movements(lawsuit_id);
