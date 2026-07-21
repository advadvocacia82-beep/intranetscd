DROP POLICY IF EXISTS "advbox_accounts_cache read" ON public.advbox_accounts_cache;
DROP POLICY IF EXISTS "advbox_accounts_cache write" ON public.advbox_accounts_cache;

CREATE POLICY "advbox_accounts_cache read" ON public.advbox_accounts_cache
  FOR SELECT TO authenticated
  USING (public.has_financial_access(auth.uid()));

CREATE POLICY "advbox_accounts_cache write" ON public.advbox_accounts_cache
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));