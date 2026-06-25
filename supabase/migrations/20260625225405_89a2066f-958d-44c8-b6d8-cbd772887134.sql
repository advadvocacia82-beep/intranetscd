
CREATE OR REPLACE FUNCTION public.pause_ai_on_human_reply()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Mensagem outbound de humano (não-IA): pausa o agente automaticamente
  IF NEW.is_from_contact = false AND COALESCE(NEW.is_ai_response, false) = false THEN
    UPDATE public.whatsapp_conversations
       SET ai_disabled = true,
           conversation_state = COALESCE(conversation_state, '{}'::jsonb)
             || jsonb_build_object(
                  'ai_paused_by_human', true,
                  'ai_paused_at', to_jsonb(now()),
                  'ai_paused_by', to_jsonb(NEW.user_id)
                ),
           updated_at = now()
     WHERE id = NEW.conversation_id
       AND sector = 'comercial'
       AND COALESCE(ai_disabled, false) = false;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_pause_ai_on_human_reply ON public.whatsapp_messages;
CREATE TRIGGER trg_pause_ai_on_human_reply
AFTER INSERT ON public.whatsapp_messages
FOR EACH ROW EXECUTE FUNCTION public.pause_ai_on_human_reply();
