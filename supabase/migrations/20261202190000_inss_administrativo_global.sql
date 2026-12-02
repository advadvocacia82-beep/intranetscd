-- INSS Administrativo é um cadastro GLOBAL do escritório: todo usuário aprovado vê, edita e exclui todos
-- os registros (antes cada usuário só via os que ele mesmo cadastrou). O INSERT continua gravando o autor
-- em user_id (política de insert inalterada).
DROP POLICY IF EXISTS "Users can view own inss records" ON public.inss_administrativo;
DROP POLICY IF EXISTS "Users can update own inss records" ON public.inss_administrativo;
DROP POLICY IF EXISTS "Users can delete own inss records" ON public.inss_administrativo;
DROP POLICY IF EXISTS "INSS adm: aprovados veem todos" ON public.inss_administrativo;
DROP POLICY IF EXISTS "INSS adm: aprovados editam todos" ON public.inss_administrativo;
DROP POLICY IF EXISTS "INSS adm: aprovados excluem todos" ON public.inss_administrativo;

CREATE POLICY "INSS adm: aprovados veem todos" ON public.inss_administrativo
  FOR SELECT TO authenticated
  USING (public.is_approved(auth.uid()) OR public.has_role(auth.uid(), 'admin'));

CREATE POLICY "INSS adm: aprovados editam todos" ON public.inss_administrativo
  FOR UPDATE TO authenticated
  USING (public.is_approved(auth.uid()) OR public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.is_approved(auth.uid()) OR public.has_role(auth.uid(), 'admin'));

CREATE POLICY "INSS adm: aprovados excluem todos" ON public.inss_administrativo
  FOR DELETE TO authenticated
  USING (public.is_approved(auth.uid()) OR public.has_role(auth.uid(), 'admin'));
