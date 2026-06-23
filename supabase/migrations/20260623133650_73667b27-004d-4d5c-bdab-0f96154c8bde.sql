
-- Permitir que todos os usuários aprovados visualizem os códigos TOTP compartilhados
-- (Autenticador é central de 2FA dos tribunais, compartilhado pelo time)
DROP POLICY IF EXISTS "Owner or admin can view TOTP" ON public.totp_secrets;

CREATE POLICY "Approved users can view TOTP"
ON public.totp_secrets
FOR SELECT
TO authenticated
USING (public.is_approved(auth.uid()));

-- Garantir GRANTs explícitos (defensivo)
GRANT SELECT, INSERT, UPDATE, DELETE ON public.totp_secrets TO authenticated;
GRANT ALL ON public.totp_secrets TO service_role;
