
WITH convs AS (
  SELECT id FROM public.whatsapp_conversations
  WHERE sector='comercial' AND (contact_name ILIKE '%leonardo%' OR contact_phone LIKE '%9884641079%')
)
DELETE FROM public.whatsapp_messages WHERE conversation_id IN (SELECT id FROM convs);

DELETE FROM public.crm_pipeline_events
WHERE lead_id IN (SELECT id FROM public.crm_leads WHERE nome ILIKE '%leonardo%' OR telefone LIKE '%9884641079%');

DELETE FROM public.crm_leads WHERE nome ILIKE '%leonardo%' OR telefone LIKE '%9884641079%';

DELETE FROM public.whatsapp_conversations
WHERE sector='comercial' AND (contact_name ILIKE '%leonardo%' OR contact_phone LIKE '%9884641079%');
