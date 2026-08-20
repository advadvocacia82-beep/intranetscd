ALTER TABLE public.intranet_agents ADD COLUMN IF NOT EXISTS peticao_timbre_path text;
ALTER TABLE public.escritorio_identidade_visual ADD COLUMN IF NOT EXISTS timbre_docx_path text;

DROP POLICY IF EXISTS "report_templates_select_approved" ON storage.objects;
DROP POLICY IF EXISTS "report_templates_insert_approved" ON storage.objects;
DROP POLICY IF EXISTS "report_templates_update_approved" ON storage.objects;
DROP POLICY IF EXISTS "report_templates_delete_approved" ON storage.objects;

CREATE POLICY "report_templates_select_approved" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'report-templates' AND public.is_approved(auth.uid()));

CREATE POLICY "report_templates_insert_approved" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'report-templates' AND public.is_approved(auth.uid()));

CREATE POLICY "report_templates_update_approved" ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id = 'report-templates' AND public.is_approved(auth.uid()))
  WITH CHECK (bucket_id = 'report-templates' AND public.is_approved(auth.uid()));

CREATE POLICY "report_templates_delete_approved" ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'report-templates' AND public.is_approved(auth.uid()));