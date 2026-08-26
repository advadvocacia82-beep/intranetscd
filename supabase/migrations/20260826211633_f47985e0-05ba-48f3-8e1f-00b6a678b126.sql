ALTER TABLE public.doc_templates
  ADD COLUMN IF NOT EXISTS usar_config_global boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS cabecalho_html text,
  ADD COLUMN IF NOT EXISTS rodape_html text,
  ADD COLUMN IF NOT EXISTS fonte_padrao text,
  ADD COLUMN IF NOT EXISTS tamanho_fonte text,
  ADD COLUMN IF NOT EXISTS numerar_paginas boolean NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS public.doc_config_global (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cabecalho_html text,
  rodape_html text,
  timbre_url text,
  logo_url text,
  margens jsonb NOT NULL DEFAULT '{"top":2.5,"right":2,"bottom":2.5,"left":3}'::jsonb,
  fonte_padrao text NOT NULL DEFAULT 'Times New Roman, serif',
  tamanho_fonte text NOT NULL DEFAULT '12pt',
  numerar_paginas boolean NOT NULL DEFAULT false,
  updated_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.doc_config_global TO authenticated;
GRANT ALL ON public.doc_config_global TO service_role;

ALTER TABLE public.doc_config_global ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "doc_config_global_select" ON public.doc_config_global;
CREATE POLICY "doc_config_global_select" ON public.doc_config_global
  FOR SELECT TO authenticated USING (public.is_approved(auth.uid()));

DROP POLICY IF EXISTS "doc_config_global_write" ON public.doc_config_global;
CREATE POLICY "doc_config_global_write" ON public.doc_config_global
  FOR ALL TO authenticated
  USING (public.is_approved(auth.uid()))
  WITH CHECK (public.is_approved(auth.uid()));

DROP TRIGGER IF EXISTS trg_doc_config_global_updated_at ON public.doc_config_global;
CREATE TRIGGER trg_doc_config_global_updated_at
  BEFORE UPDATE ON public.doc_config_global
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

INSERT INTO public.doc_config_global (cabecalho_html, rodape_html)
SELECT NULL, NULL WHERE NOT EXISTS (SELECT 1 FROM public.doc_config_global);