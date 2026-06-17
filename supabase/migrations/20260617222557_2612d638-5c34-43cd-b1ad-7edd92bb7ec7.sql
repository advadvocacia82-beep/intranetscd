
DROP POLICY IF EXISTS "advbox_lawsuits_select_auth" ON public.advbox_lawsuits;
DROP POLICY IF EXISTS "advbox_movements_select_auth" ON public.advbox_movements;
DROP POLICY IF EXISTS "advbox_tasks_select_auth" ON public.advbox_tasks;

DROP POLICY IF EXISTS "Auth select implantacao_observacoes" ON public.implantacao_observacoes;
CREATE POLICY "implantacao_observacoes select approved" ON public.implantacao_observacoes
FOR SELECT TO authenticated USING (public.is_approved(auth.uid()));

DROP POLICY IF EXISTS "Authenticated users can select precatorio_observacoes" ON public.precatorio_observacoes;
CREATE POLICY "precatorio_observacoes select approved" ON public.precatorio_observacoes
FOR SELECT TO authenticated USING (public.is_approved(auth.uid()));

DROP POLICY IF EXISTS "Authenticated users can select rpv_observacoes" ON public.rpv_observacoes;
CREATE POLICY "rpv_observacoes select approved" ON public.rpv_observacoes
FOR SELECT TO authenticated USING (public.is_approved(auth.uid()));

DROP POLICY IF EXISTS "Authenticated users can view historico" ON public.tarefas_historico;
CREATE POLICY "tarefas_historico select approved" ON public.tarefas_historico
FOR SELECT TO authenticated USING (public.is_approved(auth.uid()));

DROP POLICY IF EXISTS "Authenticated users can view observacoes" ON public.tarefas_observacoes;
CREATE POLICY "tarefas_observacoes select approved" ON public.tarefas_observacoes
FOR SELECT TO authenticated USING (public.is_approved(auth.uid()));
