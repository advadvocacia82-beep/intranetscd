ALTER TABLE public.client_messages
ADD COLUMN IF NOT EXISTS reply_to_message_id uuid REFERENCES public.client_messages(id) ON DELETE SET NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_client_messages_one_ai_reply_per_message
ON public.client_messages(reply_to_message_id)
WHERE sender_type = 'ia' AND reply_to_message_id IS NOT NULL;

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
    body := jsonb_build_object('message_id', NEW.id),
    timeout_milliseconds := 30000
  );
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RETURN NEW;
END $$;