CREATE TABLE IF NOT EXISTS public.docai_internal_config (
  key text PRIMARY KEY,
  value text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.docai_internal_config TO service_role;
ALTER TABLE public.docai_internal_config ENABLE ROW LEVEL SECURITY;
CREATE POLICY "docai_internal_config sem acesso direto"
  ON public.docai_internal_config FOR SELECT USING (false);