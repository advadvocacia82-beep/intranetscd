
-- 1) max_tokens column on intranet_agents
ALTER TABLE public.intranet_agents
  ADD COLUMN IF NOT EXISTS max_tokens integer NOT NULL DEFAULT 4096;

UPDATE public.intranet_agents SET max_tokens = 4096 WHERE max_tokens IS NULL;

-- 2) agent_usage_history
CREATE TABLE IF NOT EXISTS public.agent_usage_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_id uuid REFERENCES public.intranet_agents(id) ON DELETE SET NULL,
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  conversation_id uuid,
  message_id uuid,
  model text,
  provider text,
  tokens_in integer NOT NULL DEFAULT 0,
  tokens_out integer NOT NULL DEFAULT 0,
  cost_usd numeric(12,6) NOT NULL DEFAULT 0,
  cost_brl numeric(12,6) NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT ON public.agent_usage_history TO authenticated;
GRANT ALL ON public.agent_usage_history TO service_role;

ALTER TABLE public.agent_usage_history ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "agent_usage_select_own_or_admin" ON public.agent_usage_history;
CREATE POLICY "agent_usage_select_own_or_admin"
  ON public.agent_usage_history FOR SELECT
  TO authenticated
  USING (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "agent_usage_insert_own" ON public.agent_usage_history;
CREATE POLICY "agent_usage_insert_own"
  ON public.agent_usage_history FOR INSERT
  TO authenticated
  WITH CHECK (user_id = auth.uid());

CREATE INDEX IF NOT EXISTS idx_agent_usage_user_created ON public.agent_usage_history(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_agent_usage_agent_created ON public.agent_usage_history(agent_id, created_at DESC);
