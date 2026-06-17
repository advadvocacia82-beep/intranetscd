DROP POLICY IF EXISTS "advbox_birthdays_select_auth" ON public.advbox_birthdays;
CREATE POLICY "advbox_birthdays_select_staff" ON public.advbox_birthdays
  FOR SELECT TO authenticated
  USING (
    public.has_role(auth.uid(), 'admin')
    OR public.has_role(auth.uid(), 'advogado')
    OR public.has_role(auth.uid(), 'administrativo')
  );

DROP POLICY IF EXISTS "advbox_clients_select_auth" ON public.advbox_clients;
CREATE POLICY "advbox_clients_select_staff" ON public.advbox_clients
  FOR SELECT TO authenticated
  USING (
    public.has_role(auth.uid(), 'admin')
    OR public.has_role(auth.uid(), 'advogado')
    OR public.has_role(auth.uid(), 'assistente_juridico')
    OR public.has_role(auth.uid(), 'administrativo')
  );

DROP POLICY IF EXISTS "asaas_customers_select_auth" ON public.asaas_customers;
CREATE POLICY "asaas_customers_select_financial" ON public.asaas_customers
  FOR SELECT TO authenticated
  USING (public.has_financial_access(auth.uid()));

DROP POLICY IF EXISTS "Auth select colaboradores_advbox" ON public.colaboradores_advbox;
DROP POLICY IF EXISTS "Auth insert colaboradores_advbox" ON public.colaboradores_advbox;
DROP POLICY IF EXISTS "Auth update colaboradores_advbox" ON public.colaboradores_advbox;
DROP POLICY IF EXISTS "Auth delete colaboradores_advbox" ON public.colaboradores_advbox;
DROP POLICY IF EXISTS "colaboradores_advbox_select_auth" ON public.colaboradores_advbox;
DROP POLICY IF EXISTS "colaboradores_advbox_insert_auth" ON public.colaboradores_advbox;
DROP POLICY IF EXISTS "colaboradores_advbox_update_auth" ON public.colaboradores_advbox;
DROP POLICY IF EXISTS "colaboradores_advbox_delete_auth" ON public.colaboradores_advbox;

CREATE POLICY "colaboradores_advbox_select_staff" ON public.colaboradores_advbox
  FOR SELECT TO authenticated
  USING (
    public.has_role(auth.uid(), 'admin')
    OR public.has_role(auth.uid(), 'administrativo')
    OR public.has_role(auth.uid(), 'advogado')
    OR public.has_role(auth.uid(), 'assistente_juridico')
  );
CREATE POLICY "colaboradores_advbox_insert_admin" ON public.colaboradores_advbox
  FOR INSERT TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'administrativo'));
CREATE POLICY "colaboradores_advbox_update_admin" ON public.colaboradores_advbox
  FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'administrativo'));
CREATE POLICY "colaboradores_advbox_delete_admin" ON public.colaboradores_advbox
  FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "Staff/clients can view client-documents" ON storage.objects;
CREATE POLICY "Staff/clients can view client-documents"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'client-documents' AND (
      public.has_role(auth.uid(), 'admin')
      OR public.has_role(auth.uid(), 'advogado')
      OR public.has_role(auth.uid(), 'assistente_juridico')
      OR public.has_role(auth.uid(), 'administrativo')
      OR (
        public.has_role(auth.uid(), 'cliente')
        AND (storage.foldername(name))[1] = auth.uid()::text
      )
    )
  );

DROP POLICY IF EXISTS "Authenticated can use realtime" ON public.messages;
DROP POLICY IF EXISTS "Authenticated can broadcast realtime" ON public.messages;

DROP POLICY IF EXISTS "Authenticated can use realtime" ON realtime.messages;
DROP POLICY IF EXISTS "Authenticated can broadcast realtime" ON realtime.messages;

CREATE POLICY "Admins can subscribe realtime"
  ON realtime.messages FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can broadcast realtime"
  ON realtime.messages FOR INSERT TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'admin'));