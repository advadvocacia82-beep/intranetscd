-- ============================================================================
-- Endurece RLS em duas tabelas onde a versão anterior (USING(public.is_approved))
-- ainda deixava qualquer aprovado executar operações destrutivas.
--
-- Origem: skill auditoria-seguranca-lovable + ata 28/04/2026 com a Sueli, que
-- pediu explicitamente "apenas administradores poderão apagar mensagens" — o
-- mesmo princípio se aplica a andamentos processuais e templates de mensagem
-- de aniversariante (canais de comunicação com clientes).
--
-- Mudança:
--   processo_andamentos.DELETE  → admin OR advogado (era: qualquer aprovado)
--   birthday_message_templates  → admin only para TODAS as ops destrutivas
--                                 (INSERT/UPDATE/DELETE); SELECT continua aberto
--                                 para a equipe ler os templates.
-- ============================================================================

-- 1) processo_andamentos: DELETE só por admin OU advogado --------------------
DROP POLICY IF EXISTS "Authenticated users can delete andamentos" ON public.processo_andamentos;

CREATE POLICY "Andamentos: only admin or advogado can delete"
  ON public.processo_andamentos
  FOR DELETE
  TO authenticated
  USING (
    public.has_role(auth.uid(), 'admin'::public.app_role)
    OR public.has_role(auth.uid(), 'advogado'::public.app_role)
  );

-- 2) birthday_message_templates: separar SELECT de mutações ------------------
-- Remove a policy ALL antiga (USING is_approved) que ainda permitia INSERT/
-- UPDATE/DELETE para qualquer aprovado.
DROP POLICY IF EXISTS "Authenticated users can manage templates"
  ON public.birthday_message_templates;

-- SELECT permanece liberado para qualquer aprovado (ler templates é seguro).
CREATE POLICY "Templates aniversário: aprovados podem ler"
  ON public.birthday_message_templates
  FOR SELECT
  TO authenticated
  USING (public.is_approved(auth.uid()));

-- INSERT/UPDATE/DELETE só para admin.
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
