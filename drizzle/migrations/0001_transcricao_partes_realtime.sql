ALTER TABLE public.transcricao_partes REPLICA IDENTITY FULL;
DO $$
BEGIN
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.transcricao_partes;
  EXCEPTION WHEN duplicate_object THEN NULL;
  END;
END $$;