ALTER TABLE public.whatsapp_conversations
  ADD COLUMN IF NOT EXISTS last_message text;

UPDATE public.whatsapp_conversations c
SET last_message = sub.content
FROM (
  SELECT DISTINCT ON (conversation_id) conversation_id, content
  FROM public.whatsapp_messages
  ORDER BY conversation_id, created_at DESC
) sub
WHERE sub.conversation_id = c.id
  AND c.last_message IS NULL;

DROP VIEW IF EXISTS public.commercial_wa_conversations;
CREATE VIEW public.commercial_wa_conversations
WITH (security_invoker = true) AS
SELECT
  id AS lead_id,
  contact_phone AS phone,
  contact_name AS lead_name,
  last_message,
  last_message_at AS last_update,
  lead_status AS qualification_status,
  unread_count,
  profile_picture_url AS photo_url,
  lead_id AS crm_lead_id,
  conversation_state,
  user_id,
  created_at,
  updated_at
FROM public.whatsapp_conversations
WHERE sector = 'comercial';

GRANT SELECT ON public.commercial_wa_conversations TO authenticated;
GRANT SELECT ON public.commercial_wa_conversations TO service_role;