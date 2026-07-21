-- system_settings: only admins can read
DO $$
DECLARE r RECORD;
BEGIN
  FOR r IN SELECT policyname FROM pg_policies WHERE schemaname='public' AND tablename='system_settings' AND cmd='SELECT' LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.system_settings', r.policyname);
  END LOOP;
END$$;
CREATE POLICY "system_settings admin read" ON public.system_settings
  FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

-- integracoes: only admins can read (contains API config/secrets)
DO $$
DECLARE r RECORD;
BEGIN
  FOR r IN SELECT policyname FROM pg_policies WHERE schemaname='public' AND tablename='integracoes' AND cmd='SELECT' LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.integracoes', r.policyname);
  END LOOP;
END$$;
CREATE POLICY "integracoes admin read" ON public.integracoes
  FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));