-- Correção E: Remover conversas duplicadas/inválidas do WhatsApp
-- 1. Deletar conversas com phone "0" ou vazio (criadas incorretamente pelo webhook fromMe)
DELETE FROM whatsapp_messages
WHERE conversation_id IN (
  SELECT id FROM whatsapp_conversations
  WHERE contact_phone = '0' OR contact_phone = '' OR contact_phone IS NULL
);

DELETE FROM whatsapp_conversations
WHERE contact_phone = '0' OR contact_phone = '' OR contact_phone IS NULL;

-- 2. Para cada número duplicado, manter apenas a conversa mais recente (maior last_message_at ou created_at)
-- Primeiro, redirecionar mensagens das conversas duplicadas para a mais recente
WITH ranked AS (
  SELECT id, contact_phone, user_id,
    ROW_NUMBER() OVER (PARTITION BY user_id, contact_phone ORDER BY COALESCE(last_message_at, created_at) DESC) as rn
  FROM whatsapp_conversations
  WHERE contact_phone IS NOT NULL AND contact_phone != '0' AND contact_phone != ''
),
to_keep AS (SELECT id, contact_phone, user_id FROM ranked WHERE rn = 1),
to_delete AS (SELECT id, contact_phone, user_id FROM ranked WHERE rn > 1)
UPDATE whatsapp_messages m
SET conversation_id = (
  SELECT k.id FROM to_keep k
  INNER JOIN to_delete d ON k.contact_phone = d.contact_phone AND k.user_id = d.user_id
  WHERE d.id = m.conversation_id
  LIMIT 1
)
WHERE conversation_id IN (SELECT id FROM to_delete);

-- 3. Agora deletar as conversas duplicadas (que ficaram sem mensagens)
WITH ranked AS (
  SELECT id,
    ROW_NUMBER() OVER (PARTITION BY user_id, contact_phone ORDER BY COALESCE(last_message_at, created_at) DESC) as rn
  FROM whatsapp_conversations
  WHERE contact_phone IS NOT NULL AND contact_phone != '0' AND contact_phone != ''
)
DELETE FROM whatsapp_conversations WHERE id IN (SELECT id FROM ranked WHERE rn > 1);