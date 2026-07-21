DROP POLICY IF EXISTS "Authenticated users can view processes" ON public.processos;
CREATE POLICY "Approved users can view processes" ON public.processos
FOR SELECT TO authenticated USING (public.is_approved(auth.uid()));