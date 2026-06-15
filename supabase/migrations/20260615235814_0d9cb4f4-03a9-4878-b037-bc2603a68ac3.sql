ALTER TABLE public.intranet_agents
  ADD COLUMN IF NOT EXISTS provider   TEXT,
  ADD COLUMN IF NOT EXISTS avatar_url TEXT,
  ADD COLUMN IF NOT EXISTS tags       TEXT[] NOT NULL DEFAULT '{}'::text[];

-- Backfill provider derivando do model (idempotente)
UPDATE public.intranet_agents
SET provider = CASE
  WHEN provider IS NOT NULL AND provider <> '' THEN provider
  WHEN model LIKE 'claude-%'      THEN 'anthropic'
  WHEN model LIKE 'google/%'      THEN 'google'
  WHEN model LIKE 'gemini-%'      THEN 'google'
  WHEN model LIKE 'openai/%'      THEN 'openai'
  WHEN model LIKE 'gpt-%'         THEN 'openai'
  WHEN model LIKE 'perplexity/%'  THEN 'perplexity'
  WHEN model LIKE 'sonar%'        THEN 'perplexity'
  ELSE NULL
END
WHERE provider IS NULL;

CREATE INDEX IF NOT EXISTS idx_intranet_agents_provider ON public.intranet_agents(provider);
CREATE INDEX IF NOT EXISTS idx_intranet_agents_tags     ON public.intranet_agents USING GIN(tags);