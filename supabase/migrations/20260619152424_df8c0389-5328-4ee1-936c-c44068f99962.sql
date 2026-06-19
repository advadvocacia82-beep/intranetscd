-- B.3 FIX: permitir que usuários financeiros (operator) editem lançamentos.
-- Antes: apenas admin/manager podiam UPDATE/INSERT/DELETE.
-- Agora: qualquer usuário com acesso financeiro pode INSERIR e ATUALIZAR;
-- DELETE continua restrito a admin/manager.

DROP POLICY IF EXISTS "Managers can manage lancamentos" ON public.fin_lancamentos;

-- Leitura: já existe policy de SELECT com sigilo. Mantém.

-- INSERT: qualquer usuário com acesso financeiro
CREATE POLICY "Financial users can insert lancamentos"
ON public.fin_lancamentos
FOR INSERT
TO authenticated
WITH CHECK (public.has_financial_access(auth.uid()));

-- UPDATE: qualquer usuário com acesso financeiro pode editar (registra audit_log)
CREATE POLICY "Financial users can update lancamentos"
ON public.fin_lancamentos
FOR UPDATE
TO authenticated
USING (public.has_financial_access(auth.uid()))
WITH CHECK (public.has_financial_access(auth.uid()));

-- DELETE: somente admin ou manager
CREATE POLICY "Managers can delete lancamentos"
ON public.fin_lancamentos
FOR DELETE
TO authenticated
USING (
  public.has_role(auth.uid(), 'admin'::app_role)
  OR public.get_financial_role(auth.uid()) = 'manager'
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.fin_lancamentos TO authenticated;
GRANT ALL ON public.fin_lancamentos TO service_role;