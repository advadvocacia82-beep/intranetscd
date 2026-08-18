DROP POLICY IF EXISTS "gravacoes_reuniao_select_own" ON storage.objects;
DROP POLICY IF EXISTS "gravacoes_reuniao_insert_own" ON storage.objects;
DROP POLICY IF EXISTS "gravacoes_reuniao_delete_own" ON storage.objects;

CREATE POLICY "gravacoes_reuniao_select_own" ON storage.objects
FOR SELECT TO authenticated
USING (
  bucket_id = 'gravacoes-reuniao'
  AND ((storage.foldername(name))[1] = auth.uid()::text OR public.has_role(auth.uid(), 'admin'))
);

CREATE POLICY "gravacoes_reuniao_insert_own" ON storage.objects
FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'gravacoes-reuniao'
  AND (storage.foldername(name))[1] = auth.uid()::text
);

CREATE POLICY "gravacoes_reuniao_delete_own" ON storage.objects
FOR DELETE TO authenticated
USING (
  bucket_id = 'gravacoes-reuniao'
  AND ((storage.foldername(name))[1] = auth.uid()::text OR public.has_role(auth.uid(), 'admin'))
);