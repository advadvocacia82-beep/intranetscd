
-- Trigger que invoca o agente automático comercial em INSERT de mensagens inbound
CREATE OR REPLACE FUNCTION public.trg_comercial_auto_agent()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sector text;
  v_ai_disabled boolean;
  v_enabled boolean;
  v_url text;
BEGIN
  IF NEW.is_from_contact IS NOT TRUE THEN
    RETURN NEW;
  END IF;

  SELECT sector, ai_disabled INTO v_sector, v_ai_disabled
  FROM public.whatsapp_conversations WHERE id = NEW.conversation_id;

  IF v_sector IS DISTINCT FROM 'comercial' THEN RETURN NEW; END IF;
  IF v_ai_disabled IS TRUE THEN RETURN NEW; END IF;

  SELECT COALESCE((value->>'enabled')::boolean, true) INTO v_enabled
  FROM public.system_settings WHERE key = 'comercial_auto_agent';
  IF v_enabled IS FALSE THEN RETURN NEW; END IF;

  v_url := current_setting('app.supabase_url', true);
  IF v_url IS NULL OR v_url = '' THEN
    v_url := 'https://txopfbocqaznnirfvbvh.supabase.co';
  END IF;

  PERFORM net.http_post(
    url := v_url || '/functions/v1/comercial-auto-agent',
    headers := jsonb_build_object('Content-Type','application/json'),
    body := jsonb_build_object('conversation_id', NEW.conversation_id, 'message_id', NEW.id)
  );
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_comercial_auto_agent_ins ON public.whatsapp_messages;
CREATE TRIGGER trg_comercial_auto_agent_ins
AFTER INSERT ON public.whatsapp_messages
FOR EACH ROW EXECUTE FUNCTION public.trg_comercial_auto_agent();

-- Configuração default: agente ligado
INSERT INTO public.system_settings (key, value)
VALUES ('comercial_auto_agent', jsonb_build_object('enabled', true))
ON CONFLICT (key) DO NOTHING;
