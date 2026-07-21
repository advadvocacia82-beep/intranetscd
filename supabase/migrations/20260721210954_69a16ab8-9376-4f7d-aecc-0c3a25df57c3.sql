
-- Config global
INSERT INTO public.system_settings (key, value)
VALUES ('portal_ia_auto_reply', jsonb_build_object('enabled', true))
ON CONFLICT (key) DO NOTHING;

-- Função que chama a edge via pg_net
CREATE OR REPLACE FUNCTION public.trg_portal_client_ai_reply()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE v_url text; v_enabled boolean;
BEGIN
  IF NEW.sender_type <> 'cliente' THEN RETURN NEW; END IF;

  SELECT COALESCE((value->>'enabled')::boolean, true) INTO v_enabled
  FROM public.system_settings WHERE key = 'portal_ia_auto_reply';
  IF v_enabled IS FALSE THEN RETURN NEW; END IF;

  v_url := 'https://txopfbocqaznnirfvbvh.supabase.co/functions/v1/portal-client-ai-reply';

  PERFORM net.http_post(
    url := v_url,
    headers := jsonb_build_object('Content-Type','application/json'),
    body := jsonb_build_object('message_id', NEW.id)
  );
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_portal_client_ai_reply_ins ON public.client_messages;
CREATE TRIGGER trg_portal_client_ai_reply_ins
AFTER INSERT ON public.client_messages
FOR EACH ROW EXECUTE FUNCTION public.trg_portal_client_ai_reply();
