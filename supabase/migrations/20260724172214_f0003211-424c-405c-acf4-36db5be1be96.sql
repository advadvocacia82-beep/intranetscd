CREATE POLICY "Authenticated can read comercial_allowed_users"
ON public.system_settings FOR SELECT
TO authenticated
USING (key = 'comercial_allowed_users');