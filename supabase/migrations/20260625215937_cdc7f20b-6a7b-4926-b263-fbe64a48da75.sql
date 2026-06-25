UPDATE public.whatsapp_conversations c
SET agent_id = NULL
WHERE agent_id IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM public.whatsapp_ai_agents_pack a WHERE a.id = c.agent_id
  );

ALTER TABLE public.whatsapp_conversations
  DROP CONSTRAINT IF EXISTS whatsapp_conversations_agent_id_fkey;

ALTER TABLE public.whatsapp_conversations
  ADD CONSTRAINT whatsapp_conversations_agent_id_fkey
  FOREIGN KEY (agent_id) REFERENCES public.whatsapp_ai_agents_pack(id) ON DELETE SET NULL;