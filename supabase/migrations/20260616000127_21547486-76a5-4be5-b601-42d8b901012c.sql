DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname='storage' AND tablename='objects'
      AND policyname='Users can update their training files'
  ) THEN
    CREATE POLICY "Users can update their training files"
      ON storage.objects FOR UPDATE
      USING (bucket_id = 'ai-training-files' AND auth.role() = 'authenticated')
      WITH CHECK (bucket_id = 'ai-training-files' AND auth.role() = 'authenticated');
  END IF;
END $$;