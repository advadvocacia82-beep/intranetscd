ALTER TABLE public.whatsapp_messages
  ADD COLUMN IF NOT EXISTS group_sender_name text,
  ADD COLUMN IF NOT EXISTS group_sender_phone text;

CREATE INDEX IF NOT EXISTS idx_wa_messages_group_sender
  ON public.whatsapp_messages (conversation_id, group_sender_phone)
  WHERE group_sender_phone IS NOT NULL;