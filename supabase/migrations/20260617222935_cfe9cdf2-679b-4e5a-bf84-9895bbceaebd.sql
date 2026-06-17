
DROP POLICY IF EXISTS "Users can update their own profile" ON public.profiles;
CREATE POLICY "Users can update their own profile" ON public.profiles
FOR UPDATE TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (
  auth.uid() = user_id
  AND approved IS NOT DISTINCT FROM (SELECT p.approved FROM public.profiles p WHERE p.user_id = auth.uid())
);

DROP POLICY IF EXISTS "Financial users can view lancamentos" ON public.fin_lancamentos;
