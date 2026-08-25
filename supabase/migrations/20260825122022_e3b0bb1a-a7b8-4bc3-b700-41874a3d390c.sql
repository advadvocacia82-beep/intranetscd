ALTER TABLE public.precat_sheet_registros
  ADD COLUMN IF NOT EXISTS overrides jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS edited_by uuid,
  ADD COLUMN IF NOT EXISTS edited_at timestamptz,
  ADD COLUMN IF NOT EXISTS excluido_em timestamptz,
  ADD COLUMN IF NOT EXISTS excluido_por uuid;

GRANT UPDATE ON public.precat_sheet_registros TO authenticated;

DROP POLICY IF EXISTS "Financeiro pode editar registros da planilha" ON public.precat_sheet_registros;
CREATE POLICY "Financeiro pode editar registros da planilha"
ON public.precat_sheet_registros FOR UPDATE TO authenticated
USING (
  public.has_role(auth.uid(), 'admin')
  OR public.get_financial_role(auth.uid()) IN ('operator', 'manager')
)
WITH CHECK (
  public.has_role(auth.uid(), 'admin')
  OR public.get_financial_role(auth.uid()) IN ('operator', 'manager')
);