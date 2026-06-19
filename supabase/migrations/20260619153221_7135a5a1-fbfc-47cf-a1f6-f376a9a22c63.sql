-- Corrige finding crítico SUPA_lov: totp_secrets_all_authenticated_read
DROP POLICY IF EXISTS "Authenticated can view TOTP" ON public.totp_secrets;

CREATE POLICY "Owner or admin can view TOTP"
ON public.totp_secrets
FOR SELECT
TO authenticated
USING (
  added_by = auth.uid()
  OR public.has_role(auth.uid(), 'admin'::app_role)
);