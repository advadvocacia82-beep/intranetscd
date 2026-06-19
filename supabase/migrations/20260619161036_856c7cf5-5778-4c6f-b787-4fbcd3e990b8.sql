
-- crm_leads: restringir UPDATE/DELETE
DROP POLICY IF EXISTS "Authenticated can update leads" ON public.crm_leads;
DROP POLICY IF EXISTS "Authenticated can delete leads" ON public.crm_leads;
DROP POLICY IF EXISTS "Usuarios autenticados podem atualizar leads" ON public.crm_leads;
DROP POLICY IF EXISTS "Usuarios autenticados podem deletar leads" ON public.crm_leads;

CREATE POLICY "Owners or admin can update leads" ON public.crm_leads
FOR UPDATE TO authenticated
USING (auth.uid() = created_by OR auth.uid() = responsavel_id OR has_role(auth.uid(),'admin'))
WITH CHECK (auth.uid() = created_by OR auth.uid() = responsavel_id OR has_role(auth.uid(),'admin'));

CREATE POLICY "Owners or admin can delete leads" ON public.crm_leads
FOR DELETE TO authenticated
USING (auth.uid() = created_by OR auth.uid() = responsavel_id OR has_role(auth.uid(),'admin'));

-- okr_key_results: restringir INSERT/UPDATE/DELETE via parent okrs
DROP POLICY IF EXISTS "Authenticated can insert key results" ON public.okr_key_results;
DROP POLICY IF EXISTS "Authenticated can update key results" ON public.okr_key_results;
DROP POLICY IF EXISTS "Authenticated can delete key results" ON public.okr_key_results;
DROP POLICY IF EXISTS "Usuarios autenticados podem inserir key results" ON public.okr_key_results;
DROP POLICY IF EXISTS "Usuarios autenticados podem atualizar key results" ON public.okr_key_results;
DROP POLICY IF EXISTS "Usuarios autenticados podem deletar key results" ON public.okr_key_results;

CREATE POLICY "Owners or admin can insert key results" ON public.okr_key_results
FOR INSERT TO authenticated
WITH CHECK (
  EXISTS (SELECT 1 FROM public.okrs o WHERE o.id = okr_key_results.okr_id
          AND (o.created_by = auth.uid() OR o.responsavel_id = auth.uid()))
  OR has_role(auth.uid(),'admin')
);

CREATE POLICY "Owners or admin can update key results" ON public.okr_key_results
FOR UPDATE TO authenticated
USING (
  EXISTS (SELECT 1 FROM public.okrs o WHERE o.id = okr_key_results.okr_id
          AND (o.created_by = auth.uid() OR o.responsavel_id = auth.uid()))
  OR has_role(auth.uid(),'admin')
)
WITH CHECK (
  EXISTS (SELECT 1 FROM public.okrs o WHERE o.id = okr_key_results.okr_id
          AND (o.created_by = auth.uid() OR o.responsavel_id = auth.uid()))
  OR has_role(auth.uid(),'admin')
);

CREATE POLICY "Owners or admin can delete key results" ON public.okr_key_results
FOR DELETE TO authenticated
USING (
  EXISTS (SELECT 1 FROM public.okrs o WHERE o.id = okr_key_results.okr_id
          AND (o.created_by = auth.uid() OR o.responsavel_id = auth.uid()))
  OR has_role(auth.uid(),'admin')
);
