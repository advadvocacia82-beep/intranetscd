
ALTER TABLE public.portal_documentos
  ADD COLUMN IF NOT EXISTS categoria text,
  ADD COLUMN IF NOT EXISTS descricao text,
  ADD COLUMN IF NOT EXISTS tamanho_bytes bigint,
  ADD COLUMN IF NOT EXISTS versao integer NOT NULL DEFAULT 1;

CREATE INDEX IF NOT EXISTS idx_portal_documentos_cliente ON public.portal_documentos(portal_cliente_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_portal_documentos_processo ON public.portal_documentos(processo_id);
