-- 1) Exclusões: permitir UPDATE (necessário para upsert idempotente)
GRANT SELECT, INSERT, UPDATE, DELETE ON public.fin_sync_exclusions TO authenticated;
GRANT ALL ON public.fin_sync_exclusions TO service_role;

DROP POLICY IF EXISTS "fin_sync_exclusions update" ON public.fin_sync_exclusions;
CREATE POLICY "fin_sync_exclusions update"
ON public.fin_sync_exclusions
FOR UPDATE
TO authenticated
USING (public.has_financial_access(auth.uid()) OR public.has_role(auth.uid(), 'admin'::app_role))
WITH CHECK (public.has_financial_access(auth.uid()) OR public.has_role(auth.uid(), 'admin'::app_role));

-- 2) Cache de cobranças Asaas: gestores financeiros também podem remover
DROP POLICY IF EXISTS "Admins can delete charges" ON public.asaas_charges;
CREATE POLICY "Admins and finance managers can delete charges"
ON public.asaas_charges
FOR DELETE
TO authenticated
USING (
  public.has_role(auth.uid(), 'admin'::app_role)
  OR public.get_financial_role(auth.uid()) = 'manager'
);