ALTER TABLE public.whatsapp_conversations
  ADD COLUMN IF NOT EXISTS canonical_chat_id text,
  ADD COLUMN IF NOT EXISTS merged_into_id uuid REFERENCES public.whatsapp_conversations(id),
  ADD COLUMN IF NOT EXISTS hidden_due_to_merge boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS merge_reason text,
  ADD COLUMN IF NOT EXISTS merged_at timestamptz;

CREATE INDEX IF NOT EXISTS idx_wa_conversations_canonical_scope
  ON public.whatsapp_conversations (zapi_instance_id, sector, canonical_chat_id)
  WHERE canonical_chat_id IS NOT NULL AND canonical_chat_id <> '';

CREATE INDEX IF NOT EXISTS idx_wa_conversations_lid_scope
  ON public.whatsapp_conversations (zapi_instance_id, sector, contact_lid)
  WHERE contact_lid IS NOT NULL AND contact_lid <> '';

CREATE INDEX IF NOT EXISTS idx_wa_messages_conversation_created_id
  ON public.whatsapp_messages (conversation_id, created_at DESC, id DESC);

CREATE OR REPLACE FUNCTION public.wa_repair_dry_run(p_sector text DEFAULT NULL)
RETURNS TABLE(
  candidate_type text,
  source_conversation_id uuid,
  target_conversation_id uuid,
  sector text,
  technical_key text,
  source_messages bigint,
  target_messages bigint
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH scoped AS (
    SELECT c.*
    FROM public.whatsapp_conversations c
    WHERE c.channel = 'whatsapp'
      AND (p_sector IS NULL OR c.sector = p_sector)
      AND COALESCE(c.hidden_due_to_merge, false) = false
  ), exact_lid AS (
    SELECT
      'exact_instance_sector_lid'::text AS candidate_type,
      newer.id AS source_conversation_id,
      older.id AS target_conversation_id,
      newer.sector,
      newer.contact_lid AS technical_key
    FROM scoped newer
    JOIN scoped older
      ON older.id <> newer.id
     AND older.sector = newer.sector
     AND older.zapi_instance_id IS NOT DISTINCT FROM newer.zapi_instance_id
     AND older.contact_lid = newer.contact_lid
     AND newer.contact_lid IS NOT NULL
     AND newer.contact_lid <> ''
     AND (older.created_at, older.id) < (newer.created_at, newer.id)
  ), exact_chat AS (
    SELECT
      'exact_instance_sector_chat_id'::text,
      newer.id,
      older.id,
      newer.sector,
      newer.canonical_chat_id
    FROM scoped newer
    JOIN scoped older
      ON older.id <> newer.id
     AND older.sector = newer.sector
     AND older.zapi_instance_id IS NOT DISTINCT FROM newer.zapi_instance_id
     AND older.canonical_chat_id = newer.canonical_chat_id
     AND newer.canonical_chat_id IS NOT NULL
     AND newer.canonical_chat_id <> ''
     AND (older.created_at, older.id) < (newer.created_at, newer.id)
  ), candidates AS (
    SELECT * FROM exact_lid
    UNION
    SELECT * FROM exact_chat
  )
  SELECT c.candidate_type,
         c.source_conversation_id,
         c.target_conversation_id,
         c.sector,
         c.technical_key,
         (SELECT count(*) FROM public.whatsapp_messages m WHERE m.conversation_id = c.source_conversation_id),
         (SELECT count(*) FROM public.whatsapp_messages m WHERE m.conversation_id = c.target_conversation_id)
  FROM candidates c
  WHERE public.has_role(auth.uid(), 'admin');
$$;

REVOKE ALL ON FUNCTION public.wa_repair_dry_run(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.wa_repair_dry_run(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.wa_repair_dry_run(text) TO service_role;