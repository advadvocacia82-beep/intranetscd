DO $$
DECLARE p record;
BEGIN
  FOR p IN SELECT policyname FROM pg_policies WHERE schemaname='public' AND tablename='fin_sync_exclusions' LOOP
    EXECUTE format('DROP POLICY %I ON public.fin_sync_exclusions', p.policyname);
  END LOOP;
END $$;

CREATE POLICY "fin_sync_exclusions select"
  ON public.fin_sync_exclusions FOR SELECT TO authenticated
  USING (public.has_financial_access(auth.uid()) OR public.has_role(auth.uid(), 'admin'));

CREATE POLICY "fin_sync_exclusions insert"
  ON public.fin_sync_exclusions FOR INSERT TO authenticated
  WITH CHECK (public.has_financial_access(auth.uid()) OR public.has_role(auth.uid(), 'admin'));

CREATE POLICY "fin_sync_exclusions delete"
  ON public.fin_sync_exclusions FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

GRANT SELECT, INSERT, DELETE ON public.fin_sync_exclusions TO authenticated;
GRANT ALL ON public.fin_sync_exclusions TO service_role;