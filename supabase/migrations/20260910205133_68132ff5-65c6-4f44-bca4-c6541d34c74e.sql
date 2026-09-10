-- Documentos dos formulários: bucket privado, somente usuários aprovados.
CREATE POLICY "form_captacao_ler" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'formularios-captacao' AND public.is_approved(auth.uid()));

CREATE POLICY "form_captacao_apagar" ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'formularios-captacao' AND public.is_approved(auth.uid()));