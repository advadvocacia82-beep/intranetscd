DROP POLICY IF EXISTS "Authenticated users can view colaboradores" ON public.colaboradores_advbox;
DROP POLICY IF EXISTS "Authenticated users can insert colaboradores" ON public.colaboradores_advbox;
DROP POLICY IF EXISTS "Authenticated users can update colaboradores" ON public.colaboradores_advbox;
DROP POLICY IF EXISTS "Authenticated users can delete colaboradores" ON public.colaboradores_advbox;

CREATE POLICY "Staff can view colaboradores"
  ON public.colaboradores_advbox FOR SELECT TO authenticated
  USING (
    public.has_role(auth.uid(), 'admin')
    OR public.has_role(auth.uid(), 'advogado')
    OR public.has_role(auth.uid(), 'assistente_juridico')
    OR public.has_role(auth.uid(), 'administrativo')
    OR public.has_role(auth.uid(), 'estagiario')
  );
CREATE POLICY "Admin/RH can insert colaboradores"
  ON public.colaboradores_advbox FOR INSERT TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'administrativo'));
CREATE POLICY "Admin/RH can update colaboradores"
  ON public.colaboradores_advbox FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'administrativo'));
CREATE POLICY "Admin/RH can delete colaboradores"
  ON public.colaboradores_advbox FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'administrativo'));

DROP POLICY IF EXISTS "Authenticated users can select precatorios" ON public.precatorios;
DROP POLICY IF EXISTS "Authenticated users can insert precatorios" ON public.precatorios;
DROP POLICY IF EXISTS "Authenticated users can update precatorios" ON public.precatorios;
DROP POLICY IF EXISTS "Authenticated users can delete precatorios" ON public.precatorios;

CREATE POLICY "Financial/staff can view precatorios"
  ON public.precatorios FOR SELECT TO authenticated
  USING (
    public.has_role(auth.uid(), 'admin')
    OR public.has_role(auth.uid(), 'advogado')
    OR public.has_role(auth.uid(), 'administrativo')
    OR public.has_financial_access(auth.uid())
  );
CREATE POLICY "Financial/staff can insert precatorios"
  ON public.precatorios FOR INSERT TO authenticated
  WITH CHECK (
    public.has_role(auth.uid(), 'admin')
    OR public.has_role(auth.uid(), 'advogado')
    OR public.has_role(auth.uid(), 'administrativo')
    OR public.has_financial_access(auth.uid())
  );
CREATE POLICY "Financial/staff can update precatorios"
  ON public.precatorios FOR UPDATE TO authenticated
  USING (
    public.has_role(auth.uid(), 'admin')
    OR public.has_role(auth.uid(), 'advogado')
    OR public.has_role(auth.uid(), 'administrativo')
    OR public.has_financial_access(auth.uid())
  );
CREATE POLICY "Admin can delete precatorios"
  ON public.precatorios FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "Authenticated users can select rpvs" ON public.rpvs;
DROP POLICY IF EXISTS "Authenticated users can insert rpvs" ON public.rpvs;
DROP POLICY IF EXISTS "Authenticated users can update rpvs" ON public.rpvs;
DROP POLICY IF EXISTS "Authenticated users can delete rpvs" ON public.rpvs;

CREATE POLICY "Financial/staff can view rpvs"
  ON public.rpvs FOR SELECT TO authenticated
  USING (
    public.has_role(auth.uid(), 'admin')
    OR public.has_role(auth.uid(), 'advogado')
    OR public.has_role(auth.uid(), 'administrativo')
    OR public.has_financial_access(auth.uid())
  );
CREATE POLICY "Financial/staff can insert rpvs"
  ON public.rpvs FOR INSERT TO authenticated
  WITH CHECK (
    public.has_role(auth.uid(), 'admin')
    OR public.has_role(auth.uid(), 'advogado')
    OR public.has_role(auth.uid(), 'administrativo')
    OR public.has_financial_access(auth.uid())
  );
CREATE POLICY "Financial/staff can update rpvs"
  ON public.rpvs FOR UPDATE TO authenticated
  USING (
    public.has_role(auth.uid(), 'admin')
    OR public.has_role(auth.uid(), 'advogado')
    OR public.has_role(auth.uid(), 'administrativo')
    OR public.has_financial_access(auth.uid())
  );
CREATE POLICY "Admin can delete rpvs"
  ON public.rpvs FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "Autenticados leem anexos internos" ON storage.objects;
CREATE POLICY "Users read own internal-messages attachments"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'internal-messages'
    AND (auth.uid())::text = (storage.foldername(name))[1]
  );