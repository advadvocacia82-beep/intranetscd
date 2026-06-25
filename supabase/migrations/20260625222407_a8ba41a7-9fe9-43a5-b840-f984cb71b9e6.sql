DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'whatsapp_webhook_logs'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.whatsapp_webhook_logs;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'whatsapp_ai_audit_log'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.whatsapp_ai_audit_log;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'whatsapp_ai_agents_pack'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.whatsapp_ai_agents_pack;
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.trg_comercial_auto_agent()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- A resposta 24/7 do WhatsApp Comercial agora é disparada diretamente pela edge
  -- zapi-multi-webhook, que registra logs visíveis e evita timeout silencioso do pg_net.
  -- Mantemos o trigger existente como no-op para preservar compatibilidade e evitar duplicidade.
  RETURN NEW;
END $$;