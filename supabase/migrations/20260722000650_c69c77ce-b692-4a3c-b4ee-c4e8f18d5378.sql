DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'advbox_tarefas_cache'
      AND policyname = 'Authenticated users can read cached tasks'
  ) THEN
    EXECUTE 'ALTER POLICY "Authenticated users can read cached tasks" ON public.advbox_tarefas_cache USING (public.is_approved(auth.uid()))';
  END IF;

  IF EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'publicacoes_dje'
      AND policyname = 'Authenticated read publicacoes_dje'
  ) THEN
    EXECUTE 'ALTER POLICY "Authenticated read publicacoes_dje" ON public.publicacoes_dje USING (public.is_approved(auth.uid()))';
  END IF;
END $$;