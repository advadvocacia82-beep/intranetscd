-- 1. Exigir conta aprovada nas políticas que hoje aceitam qualquer usuário autenticado
DO $$
DECLARE
  p record;
  new_qual text;
  new_check text;
  roles_txt text;
  sql text;
BEGIN
  FOR p IN
    SELECT schemaname, tablename, policyname, cmd, permissive, roles, qual, with_check
      FROM pg_policies
     WHERE schemaname = 'public'
       AND (qual LIKE '%auth.uid() IS NOT NULL%' OR with_check LIKE '%auth.uid() IS NOT NULL%')
       -- o log de acesso precisa aceitar inserção de contas ainda não aprovadas (registro de login)
       AND NOT (tablename = 'access_logs' AND cmd = 'INSERT')
  LOOP
    new_qual := replace(coalesce(p.qual, ''), 'auth.uid() IS NOT NULL', 'public.is_approved(auth.uid())');
    new_check := replace(coalesce(p.with_check, ''), 'auth.uid() IS NOT NULL', 'public.is_approved(auth.uid())');
    roles_txt := array_to_string(p.roles, ', ');

    EXECUTE format('DROP POLICY %I ON public.%I', p.policyname, p.tablename);

    sql := format('CREATE POLICY %I ON public.%I AS %s FOR %s TO %s',
                  p.policyname, p.tablename,
                  CASE WHEN p.permissive = 'PERMISSIVE' THEN 'PERMISSIVE' ELSE 'RESTRICTIVE' END,
                  p.cmd, roles_txt);
    IF p.qual IS NOT NULL THEN
      sql := sql || format(' USING (%s)', new_qual);
    END IF;
    IF p.with_check IS NOT NULL THEN
      sql := sql || format(' WITH CHECK (%s)', new_check);
    END IF;
    EXECUTE sql;
  END LOOP;
END;
$$;

-- 2. Cache ADVBox: escrita restrita a admin / gestor financeiro
DROP POLICY IF EXISTS "advbox_categories_cache write" ON public.advbox_categories_cache;
CREATE POLICY "advbox_categories_cache write"
  ON public.advbox_categories_cache FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin') OR public.get_financial_role(auth.uid()) = 'manager')
  WITH CHECK (public.has_role(auth.uid(), 'admin') OR public.get_financial_role(auth.uid()) = 'manager');

DROP POLICY IF EXISTS "advbox_cost_centers_cache write" ON public.advbox_cost_centers_cache;
CREATE POLICY "advbox_cost_centers_cache write"
  ON public.advbox_cost_centers_cache FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin') OR public.get_financial_role(auth.uid()) = 'manager')
  WITH CHECK (public.has_role(auth.uid(), 'admin') OR public.get_financial_role(auth.uid()) = 'manager');

-- Leitura do cache permanece para contas aprovadas
DROP POLICY IF EXISTS "advbox_categories_cache read" ON public.advbox_categories_cache;
CREATE POLICY "advbox_categories_cache read"
  ON public.advbox_categories_cache FOR SELECT TO authenticated
  USING (public.is_approved(auth.uid()));

DROP POLICY IF EXISTS "advbox_cost_centers_cache read" ON public.advbox_cost_centers_cache;
CREATE POLICY "advbox_cost_centers_cache read"
  ON public.advbox_cost_centers_cache FOR SELECT TO authenticated
  USING (public.is_approved(auth.uid()));

-- 3. Lista de advogados monitorados no DJE: apenas contas aprovadas
DROP POLICY IF EXISTS "Authenticated can read DJE advogados" ON public.dje_advogados_monitorados;
CREATE POLICY "Authenticated can read DJE advogados"
  ON public.dje_advogados_monitorados FOR SELECT TO authenticated
  USING (public.is_approved(auth.uid()));