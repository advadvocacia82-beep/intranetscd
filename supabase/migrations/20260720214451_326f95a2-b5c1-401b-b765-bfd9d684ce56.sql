
DROP POLICY IF EXISTS "Admins delete messages" ON public.whatsapp_messages;
CREATE POLICY "Approved users delete messages"
  ON public.whatsapp_messages FOR DELETE TO authenticated
  USING (public.is_approved(auth.uid()));
