-- Tabela para log de eventos do webhook Z-API
CREATE TABLE IF NOT EXISTS public.whatsapp_webhook_logs (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  event_type TEXT NOT NULL,
  payload JSONB,
  received_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.whatsapp_webhook_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can view webhook logs"
  ON public.whatsapp_webhook_logs
  FOR SELECT
  USING (auth.uid() = user_id);

-- Índice para consulta rápida do último evento
CREATE INDEX idx_whatsapp_webhook_logs_user_received 
  ON public.whatsapp_webhook_logs(user_id, received_at DESC);