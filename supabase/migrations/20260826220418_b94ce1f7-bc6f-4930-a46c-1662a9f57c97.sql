ALTER TABLE public.doc_templates
  ADD COLUMN IF NOT EXISTS arquivo_original_url text,
  ADD COLUMN IF NOT EXISTS arquivo_original_nome text,
  ADD COLUMN IF NOT EXISTS variaveis_detectadas jsonb;

DROP POLICY IF EXISTS "modelos_originais_select" ON storage.objects;
CREATE POLICY "modelos_originais_select" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'modelos-originais' AND public.is_approved(auth.uid()));

DROP POLICY IF EXISTS "modelos_originais_insert" ON storage.objects;
CREATE POLICY "modelos_originais_insert" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'modelos-originais' AND public.is_approved(auth.uid()));

DROP POLICY IF EXISTS "modelos_originais_delete" ON storage.objects;
CREATE POLICY "modelos_originais_delete" ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'modelos-originais' AND public.is_approved(auth.uid()));