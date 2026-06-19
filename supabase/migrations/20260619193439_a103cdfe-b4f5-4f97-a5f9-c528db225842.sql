
-- Adicionar coluna archived em conversas e bump default de max_tokens
ALTER TABLE public.intranet_agent_conversations
  ADD COLUMN IF NOT EXISTS archived BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS intranet_agent_conversations_archived_idx
  ON public.intranet_agent_conversations (user_id, agent_id, archived);

-- Aumentar capacidade padrão para petições completas
ALTER TABLE public.intranet_agents
  ALTER COLUMN max_tokens SET DEFAULT 8192;

UPDATE public.intranet_agents
   SET max_tokens = 8192
 WHERE max_tokens IS NULL OR max_tokens <= 4096;
