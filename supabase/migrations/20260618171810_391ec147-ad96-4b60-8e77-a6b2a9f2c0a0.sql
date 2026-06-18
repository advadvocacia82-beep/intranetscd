-- Reset TOTP policies to per-user isolation
DROP POLICY IF EXISTS "Admins can delete TOTP secrets" ON public.totp_secrets;
DROP POLICY IF EXISTS "Admins can insert TOTP secrets" ON public.totp_secrets;
DROP POLICY IF EXISTS "Admins can update TOTP secrets" ON public.totp_secrets;
DROP POLICY IF EXISTS "TOTP owner or admin can view" ON public.totp_secrets;

CREATE POLICY "Users view own TOTP"
  ON public.totp_secrets FOR SELECT TO authenticated
  USING (added_by = auth.uid());

CREATE POLICY "Users insert own TOTP"
  ON public.totp_secrets FOR INSERT TO authenticated
  WITH CHECK (added_by = auth.uid());

CREATE POLICY "Users update own TOTP"
  ON public.totp_secrets FOR UPDATE TO authenticated
  USING (added_by = auth.uid())
  WITH CHECK (added_by = auth.uid());

CREATE POLICY "Users delete own TOTP"
  ON public.totp_secrets FOR DELETE TO authenticated
  USING (added_by = auth.uid());
