
CREATE POLICY "fin_access_select_faturas"
ON public.faturas FOR SELECT
USING (public.has_financial_access(auth.uid()));

DROP POLICY IF EXISTS "Authenticated can view advbox_lawsuits" ON public.advbox_lawsuits;
DROP POLICY IF EXISTS "Auth users can view advbox_lawsuits" ON public.advbox_lawsuits;
DROP POLICY IF EXISTS "advbox_lawsuits_select" ON public.advbox_lawsuits;
CREATE POLICY "advbox_lawsuits select approved"
ON public.advbox_lawsuits FOR SELECT TO authenticated
USING (public.is_approved(auth.uid()));

DROP POLICY IF EXISTS "Authenticated can view advbox_movements" ON public.advbox_movements;
DROP POLICY IF EXISTS "Auth users can view advbox_movements" ON public.advbox_movements;
DROP POLICY IF EXISTS "advbox_movements_select" ON public.advbox_movements;
CREATE POLICY "advbox_movements select approved"
ON public.advbox_movements FOR SELECT TO authenticated
USING (public.is_approved(auth.uid()));

DROP POLICY IF EXISTS "Authenticated can view advbox_tasks" ON public.advbox_tasks;
DROP POLICY IF EXISTS "Auth users can view advbox_tasks" ON public.advbox_tasks;
DROP POLICY IF EXISTS "advbox_tasks_select" ON public.advbox_tasks;
CREATE POLICY "advbox_tasks select approved"
ON public.advbox_tasks FOR SELECT TO authenticated
USING (public.is_approved(auth.uid()));

DO $$ DECLARE r record; BEGIN
  FOR r IN SELECT policyname FROM pg_policies WHERE schemaname='public' AND tablename='tarefas_observacoes' AND cmd IN ('UPDATE','DELETE') LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.tarefas_observacoes', r.policyname);
  END LOOP;
END $$;
CREATE POLICY "tarefas_observacoes update own/admin" ON public.tarefas_observacoes
FOR UPDATE TO authenticated
USING (usuario_id = auth.uid() OR public.has_role(auth.uid(),'admin'::app_role));
CREATE POLICY "tarefas_observacoes delete own/admin" ON public.tarefas_observacoes
FOR DELETE TO authenticated
USING (usuario_id = auth.uid() OR public.has_role(auth.uid(),'admin'::app_role));

DO $$ DECLARE r record; BEGIN
  FOR r IN SELECT policyname FROM pg_policies WHERE schemaname='public' AND tablename='implantacao_observacoes' AND cmd IN ('UPDATE','DELETE') LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.implantacao_observacoes', r.policyname);
  END LOOP;
END $$;
CREATE POLICY "implantacao_observacoes update own/admin" ON public.implantacao_observacoes
FOR UPDATE TO authenticated
USING (created_by = auth.uid() OR public.has_role(auth.uid(),'admin'::app_role));
CREATE POLICY "implantacao_observacoes delete own/admin" ON public.implantacao_observacoes
FOR DELETE TO authenticated
USING (created_by = auth.uid() OR public.has_role(auth.uid(),'admin'::app_role));

DO $$ DECLARE r record; BEGIN
  FOR r IN SELECT policyname FROM pg_policies WHERE schemaname='public' AND tablename='precatorio_observacoes' AND cmd IN ('UPDATE','DELETE') LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.precatorio_observacoes', r.policyname);
  END LOOP;
END $$;
CREATE POLICY "precatorio_observacoes update own/admin" ON public.precatorio_observacoes
FOR UPDATE TO authenticated
USING (created_by = auth.uid() OR public.has_role(auth.uid(),'admin'::app_role));
CREATE POLICY "precatorio_observacoes delete own/admin" ON public.precatorio_observacoes
FOR DELETE TO authenticated
USING (created_by = auth.uid() OR public.has_role(auth.uid(),'admin'::app_role));

DO $$ DECLARE r record; BEGIN
  FOR r IN SELECT policyname FROM pg_policies WHERE schemaname='public' AND tablename='rpv_observacoes' AND cmd IN ('UPDATE','DELETE') LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.rpv_observacoes', r.policyname);
  END LOOP;
END $$;
CREATE POLICY "rpv_observacoes update own/admin" ON public.rpv_observacoes
FOR UPDATE TO authenticated
USING (created_by = auth.uid() OR public.has_role(auth.uid(),'admin'::app_role));
CREATE POLICY "rpv_observacoes delete own/admin" ON public.rpv_observacoes
FOR DELETE TO authenticated
USING (created_by = auth.uid() OR public.has_role(auth.uid(),'admin'::app_role));
