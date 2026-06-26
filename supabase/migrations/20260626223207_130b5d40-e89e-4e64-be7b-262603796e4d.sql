ALTER TABLE public.whatsapp_conversations
  ADD COLUMN IF NOT EXISTS is_group BOOLEAN NOT NULL DEFAULT false;

-- Backfill: IDs de grupo do WhatsApp têm 15+ dígitos (ex: 120363421896947569)
UPDATE public.whatsapp_conversations
SET is_group = true
WHERE length(contact_phone) >= 15 AND is_group = false;