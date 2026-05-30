ALTER TABLE public.whatsapp_send_queue ADD COLUMN IF NOT EXISTS sector text NOT NULL DEFAULT 'atendimento' CHECK (sector IN ('atendimento','comercial'));
CREATE INDEX IF NOT EXISTS idx_wa_queue_sector_status ON public.whatsapp_send_queue(sector, status);

ALTER TABLE public.whatsapp_conversations ADD COLUMN IF NOT EXISTS sector text NOT NULL DEFAULT 'atendimento' CHECK (sector IN ('atendimento','comercial'));
CREATE INDEX IF NOT EXISTS idx_wa_conv_sector ON public.whatsapp_conversations(sector);