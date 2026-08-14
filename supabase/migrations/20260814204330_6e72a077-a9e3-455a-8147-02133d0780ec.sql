ALTER TABLE public.portal_processos_vinculados
  ADD COLUMN IF NOT EXISTS arquivado boolean NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS idx_ppv_cliente_arquivado
  ON public.portal_processos_vinculados (portal_cliente_id, arquivado);