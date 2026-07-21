
ALTER TABLE public.client_messages ADD COLUMN IF NOT EXISTS recipient_id uuid;

DROP POLICY IF EXISTS "Clients can view their own messages" ON public.client_messages;

CREATE POLICY "Clients can view their own messages"
ON public.client_messages
FOR SELECT
USING (
  has_role(auth.uid(), 'cliente'::app_role) AND (
    sender_id = auth.uid()
    OR recipient_id = auth.uid()
    OR (processo_id IS NOT NULL AND processo_id IN (
      SELECT id FROM public.processos WHERE cliente_user_id = auth.uid()
    ))
  )
);
