-- Endurece policies USING(true) trocando por is_approved(auth.uid())

-- 1) crm_leads SELECT
DROP POLICY IF EXISTS "Users can view all leads" ON public.crm_leads;
CREATE POLICY "Users can view all leads" ON public.crm_leads
  FOR SELECT TO authenticated USING (public.is_approved(auth.uid()));

-- 2) crm_lead_interacoes SELECT
DROP POLICY IF EXISTS "Users can view lead interactions" ON public.crm_lead_interacoes;
CREATE POLICY "Users can view lead interactions" ON public.crm_lead_interacoes
  FOR SELECT TO authenticated USING (public.is_approved(auth.uid()));

-- 3) inss_admin_status
DROP POLICY IF EXISTS "Authenticated can read inss_admin_status" ON public.inss_admin_status;
CREATE POLICY "Authenticated can read inss_admin_status" ON public.inss_admin_status
  FOR SELECT TO authenticated USING (public.is_approved(auth.uid()));
DROP POLICY IF EXISTS "Authenticated can update inss_admin_status" ON public.inss_admin_status;
CREATE POLICY "Authenticated can update inss_admin_status" ON public.inss_admin_status
  FOR UPDATE TO authenticated USING (public.is_approved(auth.uid())) WITH CHECK (public.is_approved(auth.uid()));
DROP POLICY IF EXISTS "Authenticated can delete inss_admin_status" ON public.inss_admin_status;
CREATE POLICY "Authenticated can delete inss_admin_status" ON public.inss_admin_status
  FOR DELETE TO authenticated USING (public.is_approved(auth.uid()));

-- 4) inss_admin_pedidos
DROP POLICY IF EXISTS "Authenticated can read inss_admin_pedidos" ON public.inss_admin_pedidos;
CREATE POLICY "Authenticated can read inss_admin_pedidos" ON public.inss_admin_pedidos
  FOR SELECT TO authenticated USING (public.is_approved(auth.uid()));
DROP POLICY IF EXISTS "Authenticated can update inss_admin_pedidos" ON public.inss_admin_pedidos;
CREATE POLICY "Authenticated can update inss_admin_pedidos" ON public.inss_admin_pedidos
  FOR UPDATE TO authenticated USING (public.is_approved(auth.uid())) WITH CHECK (public.is_approved(auth.uid()));
DROP POLICY IF EXISTS "Authenticated can delete inss_admin_pedidos" ON public.inss_admin_pedidos;
CREATE POLICY "Authenticated can delete inss_admin_pedidos" ON public.inss_admin_pedidos
  FOR DELETE TO authenticated USING (public.is_approved(auth.uid()));

-- 5) parceiros
DROP POLICY IF EXISTS "Users can view parceiros" ON public.parceiros_fornecedores;
CREATE POLICY "Users can view parceiros" ON public.parceiros_fornecedores
  FOR SELECT TO authenticated USING (public.is_approved(auth.uid()));
DROP POLICY IF EXISTS "Users can view avaliacoes" ON public.parceiros_avaliacoes;
CREATE POLICY "Users can view avaliacoes" ON public.parceiros_avaliacoes
  FOR SELECT TO authenticated USING (public.is_approved(auth.uid()));
DROP POLICY IF EXISTS "Users can view pagamentos" ON public.parceiros_pagamentos;
CREATE POLICY "Users can view pagamentos" ON public.parceiros_pagamentos
  FOR SELECT TO authenticated USING (public.is_approved(auth.uid()));

-- 6) processo_andamentos
DROP POLICY IF EXISTS "Authenticated users can view andamentos" ON public.processo_andamentos;
CREATE POLICY "Authenticated users can view andamentos" ON public.processo_andamentos
  FOR SELECT TO authenticated USING (public.is_approved(auth.uid()));
DROP POLICY IF EXISTS "Authenticated users can delete andamentos" ON public.processo_andamentos;
CREATE POLICY "Authenticated users can delete andamentos" ON public.processo_andamentos
  FOR DELETE TO authenticated USING (public.is_approved(auth.uid()));

-- 7) tarefas_whatsapp_envios
DROP POLICY IF EXISTS "Authenticated users can view envios" ON public.tarefas_whatsapp_envios;
CREATE POLICY "Authenticated users can view envios" ON public.tarefas_whatsapp_envios
  FOR SELECT TO authenticated USING (public.is_approved(auth.uid()));

-- 8) avaliacao_ciclos
DROP POLICY IF EXISTS "Authenticated users can view cycles" ON public.avaliacao_ciclos;
CREATE POLICY "Authenticated users can view cycles" ON public.avaliacao_ciclos
  FOR SELECT TO authenticated USING (public.is_approved(auth.uid()));

-- 9) avaliacao_participantes
DROP POLICY IF EXISTS "Authenticated can view participants" ON public.avaliacao_participantes;
CREATE POLICY "Authenticated can view participants" ON public.avaliacao_participantes
  FOR SELECT TO authenticated USING (public.is_approved(auth.uid()));

-- 10) produtividade_logs
DROP POLICY IF EXISTS "Users can view all productivity logs" ON public.produtividade_logs;
CREATE POLICY "Users can view all productivity logs" ON public.produtividade_logs
  FOR SELECT TO authenticated USING (public.is_approved(auth.uid()));

-- 11) produtividade_metas
DROP POLICY IF EXISTS "Users can view all goals" ON public.produtividade_metas;
CREATE POLICY "Users can view all goals" ON public.produtividade_metas
  FOR SELECT TO authenticated USING (public.is_approved(auth.uid()));

-- 12) birthday_greetings_log
DROP POLICY IF EXISTS "Authenticated users can read birthday logs" ON public.birthday_greetings_log;
CREATE POLICY "Authenticated users can read birthday logs" ON public.birthday_greetings_log
  FOR SELECT TO authenticated USING (public.is_approved(auth.uid()));

-- 13) birthday_message_templates: ALL com gate de admin no WITH CHECK
DROP POLICY IF EXISTS "Authenticated users can manage templates" ON public.birthday_message_templates;
CREATE POLICY "Authenticated users can manage templates" ON public.birthday_message_templates
  FOR ALL TO authenticated
  USING (public.is_approved(auth.uid()))
  WITH CHECK (public.has_role(auth.uid(), 'admin'::app_role));

-- 14) collection_logs
DROP POLICY IF EXISTS "Authenticated users can view collection logs" ON public.collection_logs;
CREATE POLICY "Authenticated users can view collection logs" ON public.collection_logs
  FOR SELECT TO authenticated USING (public.is_approved(auth.uid()));

-- 15) copa_insumos
DROP POLICY IF EXISTS "Authenticated users can view copa_insumos" ON public.copa_insumos;
CREATE POLICY "Authenticated users can view copa_insumos" ON public.copa_insumos
  FOR SELECT TO authenticated USING (public.is_approved(auth.uid()));
-- copa_solicitacoes_reposicao
DROP POLICY IF EXISTS "Users can view all reposicoes" ON public.copa_solicitacoes_reposicao;
CREATE POLICY "Users can view all reposicoes" ON public.copa_solicitacoes_reposicao
  FOR SELECT TO authenticated USING (public.is_approved(auth.uid()));
-- copa_escala_limpeza
DROP POLICY IF EXISTS "Users can view escala" ON public.copa_escala_limpeza;
CREATE POLICY "Users can view escala" ON public.copa_escala_limpeza
  FOR SELECT TO authenticated USING (public.is_approved(auth.uid()));

-- 16) doc_pastas / doc_arquivos / doc_versoes
DROP POLICY IF EXISTS "Auth users can select pastas" ON public.doc_pastas;
CREATE POLICY "Auth users can select pastas" ON public.doc_pastas
  FOR SELECT TO authenticated USING (public.is_approved(auth.uid()));
DROP POLICY IF EXISTS "Auth users can select arquivos" ON public.doc_arquivos;
CREATE POLICY "Auth users can select arquivos" ON public.doc_arquivos
  FOR SELECT TO authenticated USING (public.is_approved(auth.uid()));
DROP POLICY IF EXISTS "Auth users can select versoes" ON public.doc_versoes;
CREATE POLICY "Auth users can select versoes" ON public.doc_versoes
  FOR SELECT TO authenticated USING (public.is_approved(auth.uid()));

-- 17) system_modules
DROP POLICY IF EXISTS "Authenticated can read modules" ON public.system_modules;
CREATE POLICY "Authenticated can read modules" ON public.system_modules
  FOR SELECT TO authenticated USING (public.is_approved(auth.uid()));