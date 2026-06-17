
DROP POLICY IF EXISTS "Authenticated users can upload birthday videos" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can update birthday videos" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can delete birthday videos" ON storage.objects;

CREATE POLICY "Admin upload birthday-videos" ON storage.objects
FOR INSERT TO authenticated
WITH CHECK (bucket_id='birthday-videos' AND (public.has_role(auth.uid(),'admin'::app_role) OR public.has_role(auth.uid(),'administrativo'::app_role)));

CREATE POLICY "Admin update birthday-videos" ON storage.objects
FOR UPDATE TO authenticated
USING (bucket_id='birthday-videos' AND (public.has_role(auth.uid(),'admin'::app_role) OR public.has_role(auth.uid(),'administrativo'::app_role)));

CREATE POLICY "Admin delete birthday-videos" ON storage.objects
FOR DELETE TO authenticated
USING (bucket_id='birthday-videos' AND (public.has_role(auth.uid(),'admin'::app_role) OR public.has_role(auth.uid(),'administrativo'::app_role)));
