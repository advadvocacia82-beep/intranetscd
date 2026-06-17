
-- 1) totp_secrets: restrict SELECT to owner or admin
DROP POLICY IF EXISTS "Authenticated users can view TOTP secrets" ON public.totp_secrets;
CREATE POLICY "TOTP owner or admin can view" ON public.totp_secrets
  FOR SELECT TO authenticated
  USING (added_by = auth.uid() OR public.has_role(auth.uid(), 'admin'));

-- 2) rh_colaboradores: restrict SELECT to admin/administrativo
DROP POLICY IF EXISTS "Auth users can view colaboradores" ON public.rh_colaboradores;
CREATE POLICY "HR/admin can view colaboradores" ON public.rh_colaboradores
  FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'administrativo'));

-- 3) viabilidade_clientes: restrict to creator or admin
DROP POLICY IF EXISTS "Usuarios autenticados podem ver analises" ON public.viabilidade_clientes;
CREATE POLICY "Creator or admin can view viabilidade" ON public.viabilidade_clientes
  FOR SELECT TO authenticated
  USING (auth.uid() = created_by OR public.has_role(auth.uid(), 'admin'));

-- 4) implantacao_beneficios: restrict all auth-all policies to creator + staff
DROP POLICY IF EXISTS "Auth select implantacao_beneficios" ON public.implantacao_beneficios;
DROP POLICY IF EXISTS "Auth update implantacao_beneficios" ON public.implantacao_beneficios;
DROP POLICY IF EXISTS "Auth delete implantacao_beneficios" ON public.implantacao_beneficios;

CREATE POLICY "Staff or creator can view implantacao" ON public.implantacao_beneficios
  FOR SELECT TO authenticated
  USING (
    auth.uid() = created_by
    OR public.has_role(auth.uid(), 'admin')
    OR public.has_role(auth.uid(), 'advogado')
    OR public.has_role(auth.uid(), 'assistente_juridico')
  );

CREATE POLICY "Staff or creator can update implantacao" ON public.implantacao_beneficios
  FOR UPDATE TO authenticated
  USING (
    auth.uid() = created_by
    OR public.has_role(auth.uid(), 'admin')
    OR public.has_role(auth.uid(), 'advogado')
    OR public.has_role(auth.uid(), 'assistente_juridico')
  );

CREATE POLICY "Admin or creator can delete implantacao" ON public.implantacao_beneficios
  FOR DELETE TO authenticated
  USING (auth.uid() = created_by OR public.has_role(auth.uid(), 'admin'));

-- 5) Storage: ai-training-files (bucket now private). Replace public SELECT policy.
DROP POLICY IF EXISTS "Training files are publicly accessible" ON storage.objects;
CREATE POLICY "Authenticated can read training files"
  ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'ai-training-files');

-- 6) Storage: client-documents. Restrict SELECT to staff roles + clients (kept for portal compatibility, will be tightened via signed URLs later).
DROP POLICY IF EXISTS "Authenticated can view client documents" ON storage.objects;
CREATE POLICY "Staff/clients can view client-documents"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'client-documents' AND (
      public.has_role(auth.uid(), 'admin')
      OR public.has_role(auth.uid(), 'advogado')
      OR public.has_role(auth.uid(), 'assistente_juridico')
      OR public.has_role(auth.uid(), 'administrativo')
      OR public.has_role(auth.uid(), 'estagiario')
      OR public.has_role(auth.uid(), 'cliente')
    )
  );

-- 7) realtime.messages: enable RLS + restrict to authenticated subscribers
ALTER TABLE realtime.messages ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Authenticated can use realtime" ON realtime.messages;
CREATE POLICY "Authenticated can use realtime"
  ON realtime.messages FOR SELECT TO authenticated
  USING (true);
DROP POLICY IF EXISTS "Authenticated can broadcast realtime" ON realtime.messages;
CREATE POLICY "Authenticated can broadcast realtime"
  ON realtime.messages FOR INSERT TO authenticated
  WITH CHECK (true);

-- 8) Security Definer view fin_kpis_subtipo → set security_invoker
ALTER VIEW public.fin_kpis_subtipo SET (security_invoker = true);
