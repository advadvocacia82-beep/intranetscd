ALTER TABLE public.precat_sheet_registros
  ADD COLUMN IF NOT EXISTS origem text NOT NULL DEFAULT 'planilha',
  ADD COLUMN IF NOT EXISTS tribunal text,
  ADD COLUMN IF NOT EXISTS vara text,
  ADD COLUMN IF NOT EXISTS honorarios_contratuais numeric,
  ADD COLUMN IF NOT EXISTS honorarios_sucumbenciais numeric,
  ADD COLUMN IF NOT EXISTS percentual_honorarios numeric,
  ADD COLUMN IF NOT EXISTS data_expedicao date,
  ADD COLUMN IF NOT EXISTS forma_recebimento text,
  ADD COLUMN IF NOT EXISTS telefone text,
  ADD COLUMN IF NOT EXISTS created_by uuid;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'precat_sheet_registros_origem_check') THEN
    ALTER TABLE public.precat_sheet_registros
      ADD CONSTRAINT precat_sheet_registros_origem_check CHECK (origem IN ('planilha','manual'));
  END IF;
END $$;

GRANT SELECT, INSERT, UPDATE ON public.precat_sheet_registros TO authenticated;
GRANT ALL ON public.precat_sheet_registros TO service_role;

DROP POLICY IF EXISTS "Financeiro pode criar registros manuais" ON public.precat_sheet_registros;
CREATE POLICY "Financeiro pode criar registros manuais"
ON public.precat_sheet_registros
FOR INSERT
TO authenticated
WITH CHECK (
  origem = 'manual'
  AND (
    has_role(auth.uid(), 'admin'::app_role)
    OR get_financial_role(auth.uid()) = ANY (ARRAY['operator','manager'])
  )
);