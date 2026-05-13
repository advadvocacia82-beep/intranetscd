CREATE TABLE IF NOT EXISTS public.whatsapp_ai_usage_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  agent_id uuid REFERENCES public.whatsapp_agents(id) ON DELETE SET NULL,
  conversation_id uuid REFERENCES public.whatsapp_conversations(id) ON DELETE SET NULL,
  model text,
  prompt_tokens integer DEFAULT 0,
  completion_tokens integer DEFAULT 0,
  total_tokens integer DEFAULT 0,
  cost_brl numeric(12,6) DEFAULT 0,
  metadata jsonb DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_wa_ai_usage_user ON public.whatsapp_ai_usage_logs(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_wa_ai_usage_conv ON public.whatsapp_ai_usage_logs(conversation_id);
ALTER TABLE public.whatsapp_ai_usage_logs ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  CREATE POLICY "users view own usage" ON public.whatsapp_ai_usage_logs FOR SELECT USING (auth.uid() = user_id);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  CREATE POLICY "service inserts usage" ON public.whatsapp_ai_usage_logs FOR INSERT WITH CHECK (true);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;