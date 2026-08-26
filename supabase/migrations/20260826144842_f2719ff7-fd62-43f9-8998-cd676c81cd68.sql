-- 1) Atas: leitura só para usuários aprovados
DROP POLICY IF EXISTS atas_select ON public.atas_reuniao;
CREATE POLICY atas_select ON public.atas_reuniao FOR SELECT TO authenticated USING (is_approved(auth.uid()));

-- 2) Bucket identidade-visual: escrita só admin
DROP POLICY IF EXISTS identidade_visual_insert ON storage.objects;
CREATE POLICY identidade_visual_insert ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'identidade-visual' AND has_role(auth.uid(), 'admin'::app_role));
DROP POLICY IF EXISTS identidade_visual_update ON storage.objects;
CREATE POLICY identidade_visual_update ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'identidade-visual' AND has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (bucket_id = 'identidade-visual' AND has_role(auth.uid(), 'admin'::app_role));
DROP POLICY IF EXISTS identidade_visual_delete ON storage.objects;
CREATE POLICY identidade_visual_delete ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'identidade-visual' AND has_role(auth.uid(), 'admin'::app_role));

-- 3) Módulo Modelos: exigir usuário aprovado em leitura e escrita
DROP POLICY IF EXISTS doc_templates_select ON public.doc_templates;
DROP POLICY IF EXISTS doc_templates_write ON public.doc_templates;
CREATE POLICY doc_templates_select ON public.doc_templates FOR SELECT TO authenticated USING (is_approved(auth.uid()));
CREATE POLICY doc_templates_write ON public.doc_templates FOR ALL TO authenticated
  USING (is_approved(auth.uid())) WITH CHECK (is_approved(auth.uid()));

DROP POLICY IF EXISTS doc_template_versoes_select ON public.doc_template_versoes;
DROP POLICY IF EXISTS doc_template_versoes_insert ON public.doc_template_versoes;
CREATE POLICY doc_template_versoes_select ON public.doc_template_versoes FOR SELECT TO authenticated USING (is_approved(auth.uid()));
CREATE POLICY doc_template_versoes_insert ON public.doc_template_versoes FOR INSERT TO authenticated WITH CHECK (is_approved(auth.uid()));

DROP POLICY IF EXISTS doc_documentos_select ON public.doc_documentos;
CREATE POLICY doc_documentos_select ON public.doc_documentos FOR SELECT TO authenticated USING (is_approved(auth.uid()));

DROP POLICY IF EXISTS "Autenticados gerenciam complemento de cliente" ON public.doc_cliente_complemento;
CREATE POLICY doc_cliente_complemento_all ON public.doc_cliente_complemento FOR ALL TO authenticated
  USING (is_approved(auth.uid())) WITH CHECK (is_approved(auth.uid()));

DROP POLICY IF EXISTS "Autenticados gerenciam complemento de processo" ON public.doc_processo_complemento;
CREATE POLICY doc_processo_complemento_all ON public.doc_processo_complemento FOR ALL TO authenticated
  USING (is_approved(auth.uid())) WITH CHECK (is_approved(auth.uid()));

DROP POLICY IF EXISTS doc_variaveis_select ON public.doc_variaveis;
DROP POLICY IF EXISTS doc_variaveis_write ON public.doc_variaveis;
CREATE POLICY doc_variaveis_select ON public.doc_variaveis FOR SELECT TO authenticated USING (is_approved(auth.uid()));
CREATE POLICY doc_variaveis_write ON public.doc_variaveis FOR ALL TO authenticated
  USING (is_approved(auth.uid())) WITH CHECK (is_approved(auth.uid()));

DROP POLICY IF EXISTS doc_variavel_aliases_select ON public.doc_variavel_aliases;
DROP POLICY IF EXISTS doc_variavel_aliases_write ON public.doc_variavel_aliases;
CREATE POLICY doc_variavel_aliases_select ON public.doc_variavel_aliases FOR SELECT TO authenticated USING (is_approved(auth.uid()));
CREATE POLICY doc_variavel_aliases_write ON public.doc_variavel_aliases FOR ALL TO authenticated
  USING (is_approved(auth.uid())) WITH CHECK (is_approved(auth.uid()));