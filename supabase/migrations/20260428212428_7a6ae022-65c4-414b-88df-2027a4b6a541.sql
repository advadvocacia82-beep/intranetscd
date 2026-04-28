-- Add category and visibility to intranet_agents
ALTER TABLE public.intranet_agents
  ADD COLUMN IF NOT EXISTS category TEXT NOT NULL DEFAULT 'geral',
  ADD COLUMN IF NOT EXISTS visibility TEXT NOT NULL DEFAULT 'public';

-- Create favorites table
CREATE TABLE IF NOT EXISTS public.agent_message_favorites (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  agent_id UUID NOT NULL,
  message_content TEXT NOT NULL,
  message_role TEXT NOT NULL DEFAULT 'assistant',
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.agent_message_favorites ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users view own favorites"
  ON public.agent_message_favorites FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users create own favorites"
  ON public.agent_message_favorites FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users delete own favorites"
  ON public.agent_message_favorites FOR DELETE
  USING (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_agent_favorites_user ON public.agent_message_favorites(user_id, created_at DESC);

-- Enable realtime for agents
ALTER TABLE public.intranet_agents REPLICA IDENTITY FULL;
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND tablename = 'intranet_agents'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.intranet_agents;
  END IF;
END $$;