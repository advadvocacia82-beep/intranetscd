-- Tables for AI Assistant (chat with Lovable AI)
CREATE TABLE IF NOT EXISTS public.ai_assistant_conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  title text NOT NULL DEFAULT 'Nova conversa',
  model text NOT NULL DEFAULT 'google/gemini-2.5-flash',
  pinned boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ai_assistant_conv_user ON public.ai_assistant_conversations(user_id, updated_at DESC);

ALTER TABLE public.ai_assistant_conversations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Own conversations select"
  ON public.ai_assistant_conversations FOR SELECT
  USING (auth.uid() = user_id);
CREATE POLICY "Own conversations insert"
  ON public.ai_assistant_conversations FOR INSERT
  WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Own conversations update"
  ON public.ai_assistant_conversations FOR UPDATE
  USING (auth.uid() = user_id);
CREATE POLICY "Own conversations delete"
  ON public.ai_assistant_conversations FOR DELETE
  USING (auth.uid() = user_id);

CREATE TRIGGER trg_ai_assistant_conv_updated
  BEFORE UPDATE ON public.ai_assistant_conversations
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TABLE IF NOT EXISTS public.ai_assistant_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES public.ai_assistant_conversations(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('user','assistant','system')),
  content text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ai_assistant_msgs_conv ON public.ai_assistant_messages(conversation_id, created_at);

ALTER TABLE public.ai_assistant_messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Own messages select"
  ON public.ai_assistant_messages FOR SELECT
  USING (EXISTS (SELECT 1 FROM public.ai_assistant_conversations c WHERE c.id = conversation_id AND c.user_id = auth.uid()));
CREATE POLICY "Own messages insert"
  ON public.ai_assistant_messages FOR INSERT
  WITH CHECK (EXISTS (SELECT 1 FROM public.ai_assistant_conversations c WHERE c.id = conversation_id AND c.user_id = auth.uid()));
CREATE POLICY "Own messages delete"
  ON public.ai_assistant_messages FOR DELETE
  USING (EXISTS (SELECT 1 FROM public.ai_assistant_conversations c WHERE c.id = conversation_id AND c.user_id = auth.uid()));