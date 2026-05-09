CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS unaccent;

CREATE TABLE IF NOT EXISTS public.fin_import_audit_2026_04 (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pdf_seq INT NOT NULL,
  pdf_data DATE NOT NULL,
  pdf_tipo TEXT NOT NULL,
  pdf_valor NUMERIC NOT NULL,
  pdf_descricao TEXT NOT NULL,
  advbox_lancamento_id UUID,
  acao TEXT NOT NULL CHECK (acao IN ('enriqueceu','inseriu','ignorou')),
  detalhes JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.fin_import_audit_2026_04 ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "audit_admin_read" ON public.fin_import_audit_2026_04;
CREATE POLICY "audit_admin_read" ON public.fin_import_audit_2026_04 FOR SELECT
  USING (public.has_role(auth.uid(),'admin'));

CREATE TABLE IF NOT EXISTS public.fin_pdf_424_staging (
  seq SERIAL PRIMARY KEY,
  data_vencimento DATE NOT NULL,
  data_pagamento DATE,
  tipo TEXT NOT NULL,
  categoria TEXT,
  descricao TEXT NOT NULL,
  valor NUMERIC NOT NULL,
  forma_pagamento TEXT,
  status TEXT,
  competencia DATE,
  sigilo BOOLEAN DEFAULT false
);
ALTER TABLE public.fin_pdf_424_staging ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "staging_admin_all" ON public.fin_pdf_424_staging;
CREATE POLICY "staging_admin_all" ON public.fin_pdf_424_staging FOR ALL
  USING (public.has_role(auth.uid(),'admin'))
  WITH CHECK (public.has_role(auth.uid(),'admin'));

TRUNCATE public.fin_pdf_424_staging RESTART IDENTITY;
TRUNCATE public.fin_import_audit_2026_04;