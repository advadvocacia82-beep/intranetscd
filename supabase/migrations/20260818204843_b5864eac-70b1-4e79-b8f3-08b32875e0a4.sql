DROP POLICY IF EXISTS "Owners or admin can update leads" ON public.crm_leads;
DROP POLICY IF EXISTS "Owners or admin can delete leads" ON public.crm_leads;

CREATE POLICY "Approved users can update leads"
ON public.crm_leads FOR UPDATE TO authenticated
USING (public.is_approved(auth.uid()))
WITH CHECK (public.is_approved(auth.uid()));

CREATE POLICY "Approved users can delete leads"
ON public.crm_leads FOR DELETE TO authenticated
USING (public.is_approved(auth.uid()));