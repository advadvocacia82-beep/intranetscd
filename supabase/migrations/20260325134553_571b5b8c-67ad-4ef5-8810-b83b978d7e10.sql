-- Change default so new conversations have AI disabled (manual activation only)
ALTER TABLE public.whatsapp_conversations ALTER COLUMN ai_disabled SET DEFAULT true;

-- Set all existing conversations to ai_disabled = true
UPDATE public.whatsapp_conversations SET ai_disabled = true WHERE ai_disabled = false;