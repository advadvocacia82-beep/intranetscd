
-- 1. Adicionar colunas à tabela whatsapp_agents para multi-instância
ALTER TABLE public.whatsapp_agents ADD COLUMN IF NOT EXISTS zapi_client_token text;
ALTER TABLE public.whatsapp_agents ADD COLUMN IF NOT EXISTS webhook_configured boolean DEFAULT false;
ALTER TABLE public.whatsapp_agents ADD COLUMN IF NOT EXISTS is_active boolean DEFAULT true;

-- 2. Limpar conversas e mensagens do user_id errado (1d96955d) que não têm mensagens reais
-- Primeiro apagar mensagens das conversas do user_id errado
DELETE FROM public.whatsapp_messages 
WHERE conversation_id IN (
  SELECT id FROM public.whatsapp_conversations 
  WHERE user_id = '1d96955d-58cf-4060-8e7f-0803e2399bcd'
);

-- Depois apagar as conversas do user_id errado
DELETE FROM public.whatsapp_conversations 
WHERE user_id = '1d96955d-58cf-4060-8e7f-0803e2399bcd';

-- 3. Remover conversas duplicadas do user correto (mesmo contact_phone, manter apenas o mais recente)
DELETE FROM public.whatsapp_conversations
WHERE id IN (
  SELECT id FROM (
    SELECT id, 
           ROW_NUMBER() OVER (PARTITION BY user_id, contact_phone ORDER BY last_message_at DESC NULLS LAST, created_at DESC) as rn
    FROM public.whatsapp_conversations
    WHERE user_id = '39b3c288-87df-46f1-acbb-c833c92b56f2'
  ) sub
  WHERE rn > 1
);
