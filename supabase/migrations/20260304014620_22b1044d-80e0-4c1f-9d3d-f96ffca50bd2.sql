
-- Create agent_logs table for tracking agent actions and API calls
CREATE TABLE public.agent_logs (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  conversation_id UUID REFERENCES public.whatsapp_conversations(id) ON DELETE CASCADE,
  agent_id UUID REFERENCES public.whatsapp_agents(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'info',
  details TEXT,
  api_name TEXT,
  api_status_code INT,
  api_response TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.agent_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own agent logs"
ON public.agent_logs FOR SELECT
USING (auth.uid() = user_id);

CREATE INDEX idx_agent_logs_user_created ON public.agent_logs(user_id, created_at DESC);
CREATE INDEX idx_agent_logs_conversation ON public.agent_logs(conversation_id, created_at DESC);

-- Enable realtime for logs
ALTER PUBLICATION supabase_realtime ADD TABLE public.agent_logs;
