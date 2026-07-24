DROP POLICY IF EXISTS "Users can delete leads" ON public.crm_leads;
DROP POLICY IF EXISTS "Users can update leads" ON public.crm_leads;
DROP POLICY IF EXISTS "Users can create leads" ON public.crm_leads;
CREATE POLICY "Approved users can create leads" ON public.crm_leads
  FOR INSERT TO authenticated
  WITH CHECK (public.is_approved(auth.uid()) AND auth.uid() = created_by);