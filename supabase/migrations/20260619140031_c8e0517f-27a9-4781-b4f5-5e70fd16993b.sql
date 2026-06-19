-- Reforçar GRANTs explícitos
GRANT SELECT, INSERT, UPDATE, DELETE ON public.intranet_agents TO authenticated;
GRANT ALL ON public.intranet_agents TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.ai_training_documents TO authenticated;
GRANT ALL ON public.ai_training_documents TO service_role;

-- Ampliar leitura de docs para agentes públicos / próprios
DROP POLICY IF EXISTS "Users can view own training docs" ON public.ai_training_documents;
CREATE POLICY "Users can view own or shared agent training docs"
ON public.ai_training_documents
FOR SELECT
TO authenticated
USING (
  auth.uid() = user_id
  OR public.has_role(auth.uid(), 'admin')
  OR EXISTS (
    SELECT 1 FROM public.intranet_agents a
    WHERE a.id = ai_training_documents.agent_id
      AND (
        (a.is_public = true AND a.is_active = true)
        OR a.owner_id = auth.uid()
      )
  )
);