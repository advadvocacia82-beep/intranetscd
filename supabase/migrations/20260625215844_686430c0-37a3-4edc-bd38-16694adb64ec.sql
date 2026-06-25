CREATE UNIQUE INDEX IF NOT EXISTS whatsapp_messages_zapi_message_id_unique
  ON public.whatsapp_messages (zapi_message_id)
  WHERE zapi_message_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS whatsapp_messages_conversation_created_idx
  ON public.whatsapp_messages (conversation_id, created_at DESC);

CREATE INDEX IF NOT EXISTS whatsapp_messages_conversation_inbound_read_idx
  ON public.whatsapp_messages (conversation_id, is_from_contact, read_at)
  WHERE is_from_contact = true;

CREATE INDEX IF NOT EXISTS whatsapp_conversations_sector_last_idx
  ON public.whatsapp_conversations (sector, last_message_at DESC);

CREATE INDEX IF NOT EXISTS whatsapp_conversations_lead_id_idx
  ON public.whatsapp_conversations (lead_id);

CREATE INDEX IF NOT EXISTS whatsapp_contacts_user_phone_idx
  ON public.whatsapp_contacts (user_id, phone);

CREATE OR REPLACE VIEW public.commercial_wa_conversations AS
SELECT
  id AS lead_id,
  contact_phone AS phone,
  contact_name AS lead_name,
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

CREATE OR REPLACE VIEW public.commercial_wa_messages AS
SELECT
  m.id,
  c.id AS lead_id,
  c.contact_phone AS phone,
  m.content AS message,
  CASE WHEN m.is_from_contact THEN 'inbound' ELSE 'outbound' END AS direction,
  m.created_at AS "timestamp",
  COALESCE(m.status, CASE WHEN m.is_from_contact THEN 'received' ELSE 'sent' END) AS status,
  m.zapi_message_id AS message_id,
  m.conversation_id,
  m.user_id,
  m.read_at
FROM public.whatsapp_messages m
JOIN public.whatsapp_conversations c ON c.id = m.conversation_id
WHERE c.sector = 'comercial';

GRANT SELECT ON public.commercial_wa_conversations TO authenticated;
GRANT SELECT ON public.commercial_wa_messages TO authenticated;
GRANT SELECT ON public.commercial_wa_conversations TO service_role;
GRANT SELECT ON public.commercial_wa_messages TO service_role;

DROP TRIGGER IF EXISTS trg_comercial_auto_agent_ins ON public.whatsapp_messages;
CREATE TRIGGER trg_comercial_auto_agent_ins
AFTER INSERT ON public.whatsapp_messages
FOR EACH ROW
EXECUTE FUNCTION public.trg_comercial_auto_agent();