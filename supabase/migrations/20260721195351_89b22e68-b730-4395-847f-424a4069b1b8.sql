CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE INDEX IF NOT EXISTS idx_advbox_clients_name_trgm
  ON public.advbox_clients USING gin (name gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_advbox_clients_document_trgm
  ON public.advbox_clients USING gin (document gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_advbox_clients_email_trgm
  ON public.advbox_clients USING gin (email gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_asaas_charges_customer_name_trgm
  ON public.asaas_charges USING gin (customer_name gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_fin_lancamentos_cliente_nome_trgm
  ON public.fin_lancamentos USING gin (cliente_nome gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_fin_lancamentos_descricao_trgm
  ON public.fin_lancamentos USING gin (descricao gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_fin_lancamentos_tipo_status_pagamento
  ON public.fin_lancamentos (tipo, status, data_pagamento DESC)
  WHERE data_pagamento IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_fin_lancamentos_tipo_status_vencimento
  ON public.fin_lancamentos (tipo, status, data_vencimento DESC)
  WHERE data_vencimento IS NOT NULL;