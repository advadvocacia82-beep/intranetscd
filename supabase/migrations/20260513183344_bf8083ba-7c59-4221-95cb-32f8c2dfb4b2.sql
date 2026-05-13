DROP TRIGGER IF EXISTS trg_clear_handoff_on_human_reply ON public.whatsapp_messages;
CREATE TRIGGER trg_clear_handoff_on_human_reply
AFTER INSERT ON public.whatsapp_messages
FOR EACH ROW
EXECUTE FUNCTION public.clear_handoff_on_human_reply();