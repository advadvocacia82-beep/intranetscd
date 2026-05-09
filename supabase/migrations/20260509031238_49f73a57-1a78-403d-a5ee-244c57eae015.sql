DROP POLICY IF EXISTS "Authenticated users can delete andamentos" ON public.processo_andamentos;

CREATE POLICY "Andamentos: only admin or advogado can delete"
  ON public.processo_andamentos
  FOR DELETE
  TO authenticated
  USING (
    public.has_role(auth.uid(), 'admin'::public.app_role)
    OR public.has_role(auth.uid(), 'advogado'::public.app_role)
  );

DROP POLICY IF EXISTS "Authenticated users can manage templates"
  ON public.birthday_message_templates;

CREATE POLICY "Templates aniversário: aprovados podem ler"
  ON public.birthday_message_templates
  FOR SELECT
  TO authenticated
  USING (public.is_approved(auth.uid()));

CREATE POLICY "Templates aniversário: só admin escreve"
  ON public.birthday_message_templates
  FOR INSERT
  TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));

CREATE POLICY "Templates aniversário: só admin atualiza"
  ON public.birthday_message_templates
  FOR UPDATE
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::public.app_role))
  WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));

CREATE POLICY "Templates aniversário: só admin deleta"
  ON public.birthday_message_templates
  FOR DELETE
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::public.app_role));