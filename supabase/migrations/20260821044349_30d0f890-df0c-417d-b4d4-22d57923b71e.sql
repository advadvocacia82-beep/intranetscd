ALTER TABLE public.intranet_agents
  ADD COLUMN IF NOT EXISTS web_search_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS web_search_max_uses integer NOT NULL DEFAULT 5;

ALTER TABLE public.intranet_agent_messages
  ADD COLUMN IF NOT EXISTS sources jsonb;

UPDATE public.intranet_agents
SET web_search_enabled = true, web_search_max_uses = 5;