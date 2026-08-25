ALTER TABLE public.precat_sheet_registros
ADD COLUMN IF NOT EXISTS client_name_source text NOT NULL DEFAULT 'sheet'
CHECK (client_name_source IN ('sheet', 'beneficiario', 'advbox_lawsuit', 'fin_lancamento', 'manual', 'unidentified'));

UPDATE public.precat_sheet_registros
SET client_name_source = CASE
  WHEN overrides ? 'cliente' THEN 'manual'
  WHEN cliente IS NULL OR btrim(cliente) = '' THEN 'unidentified'
  WHEN cliente = beneficiario THEN 'beneficiario'
  ELSE 'sheet'
END
WHERE client_name_source = 'sheet';