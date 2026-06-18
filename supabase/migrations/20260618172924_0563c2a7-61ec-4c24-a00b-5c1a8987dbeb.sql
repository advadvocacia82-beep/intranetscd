
DROP POLICY IF EXISTS "Users view own TOTP" ON public.totp_secrets;
DROP POLICY IF EXISTS "Users insert own TOTP" ON public.totp_secrets;
DROP POLICY IF EXISTS "Users update own TOTP" ON public.totp_secrets;
DROP POLICY IF EXISTS "Users delete own TOTP" ON public.totp_secrets;

-- TOTP de tribunais é centralizado/compartilhado: todos os autenticados veem,
-- qualquer autenticado cadastra; apenas o criador ou admin altera/exclui.
CREATE POLICY "Authenticated can view TOTP"
  ON public.totp_secrets FOR SELECT TO authenticated
  USING (true);

CREATE POLICY "Authenticated can insert TOTP"
  ON public.totp_secrets FOR INSERT TO authenticated
  WITH CHECK (added_by = auth.uid());

CREATE POLICY "Creator or admin update TOTP"
  ON public.totp_secrets FOR UPDATE TO authenticated
  USING (added_by = auth.uid() OR public.has_role(auth.uid(), 'admin'))
  WITH CHECK (added_by = auth.uid() OR public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Creator or admin delete TOTP"
  ON public.totp_secrets FOR DELETE TO authenticated
  USING (added_by = auth.uid() OR public.has_role(auth.uid(), 'admin'));
