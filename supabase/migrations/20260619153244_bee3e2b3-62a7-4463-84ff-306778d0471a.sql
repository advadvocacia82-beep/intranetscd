DROP POLICY IF EXISTS "advbox_people_cache read" ON public.advbox_people_cache;
DROP POLICY IF EXISTS "advbox_people_cache write" ON public.advbox_people_cache;

CREATE POLICY "Approved staff can read advbox_people_cache"
ON public.advbox_people_cache
FOR SELECT
TO authenticated
USING (public.is_approved(auth.uid()));

CREATE POLICY "Admins can manage advbox_people_cache"
ON public.advbox_people_cache
FOR ALL
TO authenticated
USING (public.has_role(auth.uid(), 'admin'::app_role))
WITH CHECK (public.has_role(auth.uid(), 'admin'::app_role));