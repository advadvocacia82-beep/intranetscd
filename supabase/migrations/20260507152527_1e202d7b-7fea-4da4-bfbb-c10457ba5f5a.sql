ALTER TABLE public.ai_training_documents
  ADD COLUMN IF NOT EXISTS is_primary boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS file_size_bytes integer;

CREATE UNIQUE INDEX IF NOT EXISTS ai_training_one_primary_per_agent
  ON public.ai_training_documents(agent_id) WHERE is_primary;

CREATE INDEX IF NOT EXISTS idx_ai_training_agent_status
  ON public.ai_training_documents(agent_id, status);