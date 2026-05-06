DROP POLICY IF EXISTS "Authenticated users can update copa_insumos" ON public.copa_insumos;
CREATE POLICY "Authenticated users can update copa_insumos"
  ON public.copa_insumos FOR UPDATE TO authenticated
  USING (public.is_approved(auth.uid()))
  WITH CHECK (public.is_approved(auth.uid()));

DROP POLICY IF EXISTS "Admins can update reposicoes" ON public.copa_solicitacoes_reposicao;
CREATE POLICY "Admins can update reposicoes"
  ON public.copa_solicitacoes_reposicao FOR UPDATE TO authenticated
  USING (public.is_approved(auth.uid()))
  WITH CHECK (public.is_approved(auth.uid()));

DROP POLICY IF EXISTS "Users can update escala" ON public.copa_escala_limpeza;
CREATE POLICY "Users can update escala"
  ON public.copa_escala_limpeza FOR UPDATE TO authenticated
  USING (public.is_approved(auth.uid()))
  WITH CHECK (public.is_approved(auth.uid()));