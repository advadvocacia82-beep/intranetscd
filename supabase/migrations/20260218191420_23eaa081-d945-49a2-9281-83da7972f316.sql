
-- Fix overly permissive RLS policies for doc tables
-- Drop old policies and replace with proper ones

DROP POLICY IF EXISTS "Authenticated users can manage pastas" ON public.doc_pastas;
CREATE POLICY "Auth users can insert pastas" ON public.doc_pastas FOR INSERT TO authenticated WITH CHECK (auth.uid() = created_by);
CREATE POLICY "Auth users can select pastas" ON public.doc_pastas FOR SELECT TO authenticated USING (true);
CREATE POLICY "Auth users can update pastas" ON public.doc_pastas FOR UPDATE TO authenticated USING (auth.uid() = created_by OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Auth users can delete pastas" ON public.doc_pastas FOR DELETE TO authenticated USING (auth.uid() = created_by OR public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "Authenticated users can manage arquivos" ON public.doc_arquivos;
CREATE POLICY "Auth users can insert arquivos" ON public.doc_arquivos FOR INSERT TO authenticated WITH CHECK (auth.uid() = created_by);
CREATE POLICY "Auth users can select arquivos" ON public.doc_arquivos FOR SELECT TO authenticated USING (true);
CREATE POLICY "Auth users can update arquivos" ON public.doc_arquivos FOR UPDATE TO authenticated USING (auth.uid() = created_by OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Auth users can delete arquivos" ON public.doc_arquivos FOR DELETE TO authenticated USING (auth.uid() = created_by OR public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "Authenticated users can manage versoes" ON public.doc_versoes;
CREATE POLICY "Auth users can insert versoes" ON public.doc_versoes FOR INSERT TO authenticated WITH CHECK (auth.uid() = created_by);
CREATE POLICY "Auth users can select versoes" ON public.doc_versoes FOR SELECT TO authenticated USING (true);
CREATE POLICY "Auth users can delete versoes" ON public.doc_versoes FOR DELETE TO authenticated USING (auth.uid() = created_by OR public.has_role(auth.uid(), 'admin'));
