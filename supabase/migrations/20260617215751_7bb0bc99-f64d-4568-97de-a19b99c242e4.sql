
-- Restringir SELECT em tabelas com PII para roles de staff específicos

-- contratos_honorarios: admin, advogado, administrativo ou criador
DROP POLICY IF EXISTS "Auth users can view contratos" ON public.contratos_honorarios;
CREATE POLICY "Staff can view contratos"
ON public.contratos_honorarios FOR SELECT TO authenticated
USING (
  has_role(auth.uid(),'admin'::app_role)
  OR has_role(auth.uid(),'advogado'::app_role)
  OR has_role(auth.uid(),'administrativo'::app_role)
  OR created_by = auth.uid()
);

-- crm_clientes: staff jurídico/administrativo
DROP POLICY IF EXISTS "Authenticated users can view clients" ON public.crm_clientes;
CREATE POLICY "Staff can view clients"
ON public.crm_clientes FOR SELECT TO authenticated
USING (
  has_role(auth.uid(),'admin'::app_role)
  OR has_role(auth.uid(),'advogado'::app_role)
  OR has_role(auth.uid(),'assistente_juridico'::app_role)
  OR has_role(auth.uid(),'administrativo'::app_role)
);

-- declaracoes_justica_gratuita: admin/advogado ou criador
DROP POLICY IF EXISTS "Auth users can view declaracoes" ON public.declaracoes_justica_gratuita;
CREATE POLICY "Staff can view declaracoes"
ON public.declaracoes_justica_gratuita FOR SELECT TO authenticated
USING (
  has_role(auth.uid(),'admin'::app_role)
  OR has_role(auth.uid(),'advogado'::app_role)
  OR has_role(auth.uid(),'administrativo'::app_role)
  OR created_by = auth.uid()
);

-- procuracoes: admin/advogado ou criador
DROP POLICY IF EXISTS "Auth users can view procuracoes" ON public.procuracoes;
CREATE POLICY "Staff can view procuracoes"
ON public.procuracoes FOR SELECT TO authenticated
USING (
  has_role(auth.uid(),'admin'::app_role)
  OR has_role(auth.uid(),'advogado'::app_role)
  OR has_role(auth.uid(),'administrativo'::app_role)
  OR created_by = auth.uid()
);

-- recibos_notas: admin/financeiro/administrativo ou criador
DROP POLICY IF EXISTS "Auth users can view recibos_notas" ON public.recibos_notas;
CREATE POLICY "Staff can view recibos_notas"
ON public.recibos_notas FOR SELECT TO authenticated
USING (
  has_role(auth.uid(),'admin'::app_role)
  OR has_role(auth.uid(),'administrativo'::app_role)
  OR has_financial_access(auth.uid())
  OR created_by = auth.uid()
);

-- rh_candidatos: somente RH/admin
DROP POLICY IF EXISTS "Auth users can view candidatos" ON public.rh_candidatos;
CREATE POLICY "HR can view candidatos"
ON public.rh_candidatos FOR SELECT TO authenticated
USING (
  has_role(auth.uid(),'admin'::app_role)
  OR has_role(auth.uid(),'administrativo'::app_role)
);
