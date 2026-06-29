ALTER TABLE public.whatsapp_messages ADD COLUMN IF NOT EXISTS transcription TEXT;
ALTER TABLE public.whatsapp_messages ADD COLUMN IF NOT EXISTS media_processed_at TIMESTAMPTZ;
CREATE INDEX IF NOT EXISTS idx_whatsapp_messages_media_pending ON public.whatsapp_messages (created_at) WHERE message_type IN ('audio','image') AND transcription IS NULL AND media_url IS NOT NULL;