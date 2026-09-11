SET LOCAL lock_timeout = '15s';

ALTER TABLE public.whatsapp_conversations
  ADD COLUMN IF NOT EXISTS zapi_instance_id text,
  ADD COLUMN IF NOT EXISTS group_id text,
  ADD COLUMN IF NOT EXISTS group_participants jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS group_metadata_updated_at timestamptz;

ALTER TABLE public.whatsapp_messages
  ADD COLUMN IF NOT EXISTS sector text,
  ADD COLUMN IF NOT EXISTS zapi_instance_id text,
  ADD COLUMN IF NOT EXISTS webhook_received_at timestamptz,
  ADD COLUMN IF NOT EXISTS provider_timestamp timestamptz,
  ADD COLUMN IF NOT EXISTS persisted_at timestamptz NOT NULL DEFAULT now();

ALTER TABLE public.whatsapp_webhook_logs
  ADD COLUMN IF NOT EXISTS zapi_instance_id text,
  ADD COLUMN IF NOT EXISTS sector text,
  ADD COLUMN IF NOT EXISTS zapi_message_id text,
  ADD COLUMN IF NOT EXISTS processed_at timestamptz,
  ADD COLUMN IF NOT EXISTS processing_ms integer,
  ADD COLUMN IF NOT EXISTS processing_status text;

ALTER TABLE public.whatsapp_agents
  ADD COLUMN IF NOT EXISTS connection_status text,
  ADD COLUMN IF NOT EXISTS connection_changed_at timestamptz,
  ADD COLUMN IF NOT EXISTS last_webhook_at timestamptz;

UPDATE public.whatsapp_messages m
SET sector = c.sector,
    zapi_instance_id = c.zapi_instance_id
FROM public.whatsapp_conversations c
WHERE c.id = m.conversation_id
  AND (m.sector IS NULL OR m.zapi_instance_id IS NULL);

DROP INDEX IF EXISTS public.uq_wa_conversations_user_phone;
CREATE UNIQUE INDEX IF NOT EXISTS uq_wa_conversations_instance_phone_sector
  ON public.whatsapp_conversations (user_id, COALESCE(zapi_instance_id, ''), contact_phone, sector)
  WHERE contact_phone IS NOT NULL AND contact_phone <> '';
CREATE UNIQUE INDEX IF NOT EXISTS uq_wa_conversations_instance_group
  ON public.whatsapp_conversations (COALESCE(zapi_instance_id, ''), group_id, sector)
  WHERE group_id IS NOT NULL AND group_id <> '';
CREATE UNIQUE INDEX IF NOT EXISTS uq_wa_agents_instance_active
  ON public.whatsapp_agents (zapi_instance_id)
  WHERE is_active = true AND zapi_instance_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_wa_webhook_logs_instance_received
  ON public.whatsapp_webhook_logs (zapi_instance_id, received_at DESC);
CREATE INDEX IF NOT EXISTS idx_wa_messages_instance_created
  ON public.whatsapp_messages (zapi_instance_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_wa_conversations_instance_last
  ON public.whatsapp_conversations (zapi_instance_id, sector, last_message_at DESC);

CREATE OR REPLACE FUNCTION public.wa_set_message_scope()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.sector IS NULL OR NEW.zapi_instance_id IS NULL THEN
    SELECT COALESCE(NEW.sector, c.sector), COALESCE(NEW.zapi_instance_id, c.zapi_instance_id)
      INTO NEW.sector, NEW.zapi_instance_id
    FROM public.whatsapp_conversations c
    WHERE c.id = NEW.conversation_id;
  END IF;
  NEW.persisted_at = COALESCE(NEW.persisted_at, now());
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_wa_messages_scope ON public.whatsapp_messages;
CREATE TRIGGER trg_wa_messages_scope
BEFORE INSERT ON public.whatsapp_messages
FOR EACH ROW EXECUTE FUNCTION public.wa_set_message_scope();

ALTER TABLE public.whatsapp_conversations REPLICA IDENTITY FULL;
ALTER TABLE public.whatsapp_messages REPLICA IDENTITY FULL;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.whatsapp_conversations TO authenticated;
GRANT ALL ON public.whatsapp_conversations TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.whatsapp_messages TO authenticated;
GRANT ALL ON public.whatsapp_messages TO service_role;
GRANT SELECT ON public.whatsapp_webhook_logs TO authenticated;
GRANT ALL ON public.whatsapp_webhook_logs TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.whatsapp_agents TO authenticated;
GRANT ALL ON public.whatsapp_agents TO service_role;