DROP POLICY IF EXISTS "identidade_visual_read" ON storage.objects;
CREATE POLICY "identidade_visual_read" ON storage.objects
  FOR SELECT TO authenticated USING (bucket_id = 'identidade-visual');
DROP POLICY IF EXISTS "identidade_visual_insert" ON storage.objects;
CREATE POLICY "identidade_visual_insert" ON storage.objects
  FOR INSERT TO authenticated WITH CHECK (bucket_id = 'identidade-visual');
DROP POLICY IF EXISTS "identidade_visual_update" ON storage.objects;
CREATE POLICY "identidade_visual_update" ON storage.objects
  FOR UPDATE TO authenticated USING (bucket_id = 'identidade-visual');
DROP POLICY IF EXISTS "identidade_visual_delete" ON storage.objects;
CREATE POLICY "identidade_visual_delete" ON storage.objects
  FOR DELETE TO authenticated USING (bucket_id = 'identidade-visual');