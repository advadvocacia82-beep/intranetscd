
-- Torna o WhatsApp (todas as conversas, mensagens e contatos) visível
-- e gerenciável globalmente por qualquer usuário aprovado da intranet.
-- Antes: apenas o dono (user_id) ou admin viam/atualizavam; leads
-- Comerciais recebidos por outros números ficavam invisíveis.

-- === whatsapp_conversations ===
DROP POLICY IF EXISTS "Users can view own conversations" ON public.whatsapp_conversations;
DROP POLICY IF EXISTS "Users can update own conversations" ON public.whatsapp_conversations;
DROP POLICY IF EXISTS "Users can delete own conversations" ON public.whatsapp_conversations;
DROP POLICY IF EXISTS "Users can insert own conversations" ON public.whatsapp_conversations;

CREATE POLICY "Approved users view all conversations"
  ON public.whatsapp_conversations FOR SELECT TO authenticated
  USING (public.is_approved(auth.uid()));

CREATE POLICY "Approved users insert conversations"
  ON public.whatsapp_conversations FOR INSERT TO authenticated
  WITH CHECK (public.is_approved(auth.uid()));

CREATE POLICY "Approved users update conversations"
  ON public.whatsapp_conversations FOR UPDATE TO authenticated
  USING (public.is_approved(auth.uid()))
  WITH CHECK (public.is_approved(auth.uid()));

CREATE POLICY "Admins delete conversations"
  ON public.whatsapp_conversations FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

-- === whatsapp_messages ===
DROP POLICY IF EXISTS "Users can view messages from own conversations" ON public.whatsapp_messages;
DROP POLICY IF EXISTS "Users can update own messages" ON public.whatsapp_messages;
DROP POLICY IF EXISTS "Users can delete own messages" ON public.whatsapp_messages;
DROP POLICY IF EXISTS "Users can insert messages" ON public.whatsapp_messages;

CREATE POLICY "Approved users view all messages"
  ON public.whatsapp_messages FOR SELECT TO authenticated
  USING (public.is_approved(auth.uid()));

CREATE POLICY "Approved users insert messages"
  ON public.whatsapp_messages FOR INSERT TO authenticated
  WITH CHECK (public.is_approved(auth.uid()));

CREATE POLICY "Approved users update messages"
  ON public.whatsapp_messages FOR UPDATE TO authenticated
  USING (public.is_approved(auth.uid()))
  WITH CHECK (public.is_approved(auth.uid()));

CREATE POLICY "Admins delete messages"
  ON public.whatsapp_messages FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

-- === whatsapp_contacts ===
DROP POLICY IF EXISTS "Users can view own contacts" ON public.whatsapp_contacts;
DROP POLICY IF EXISTS "Users can update own contacts" ON public.whatsapp_contacts;
DROP POLICY IF EXISTS "Users can delete own contacts" ON public.whatsapp_contacts;
DROP POLICY IF EXISTS "Users can insert own contacts" ON public.whatsapp_contacts;

CREATE POLICY "Approved users view all contacts"
  ON public.whatsapp_contacts FOR SELECT TO authenticated
  USING (public.is_approved(auth.uid()));

CREATE POLICY "Approved users insert contacts"
  ON public.whatsapp_contacts FOR INSERT TO authenticated
  WITH CHECK (public.is_approved(auth.uid()));

CREATE POLICY "Approved users update contacts"
  ON public.whatsapp_contacts FOR UPDATE TO authenticated
  USING (public.is_approved(auth.uid()))
  WITH CHECK (public.is_approved(auth.uid()));

CREATE POLICY "Admins delete contacts"
  ON public.whatsapp_contacts FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));
