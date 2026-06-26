UPDATE system_settings SET value='{"enabled":true}'::jsonb WHERE key='comercial_auto_agent';
DELETE FROM whatsapp_messages WHERE conversation_id IN (SELECT id FROM whatsapp_conversations WHERE contact_lid ILIKE '%9884641079%' OR contact_name ILIKE '%Leonardo%');
DELETE FROM whatsapp_conversations WHERE contact_lid ILIKE '%9884641079%' OR contact_name ILIKE '%Leonardo%';
UPDATE whatsapp_contacts SET bot_disabled=false WHERE phone LIKE '%9884641079%' OR name ILIKE '%Leonardo%';