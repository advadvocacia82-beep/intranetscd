
-- Criar tabela whatsapp_agents
CREATE TABLE public.whatsapp_agents (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid NOT NULL,
  name text NOT NULL DEFAULT 'Agente Padrão',
  description text,
  zapi_instance_id text,
  zapi_token text,
  phone_number text,
  is_default boolean DEFAULT false,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE public.whatsapp_agents ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage their own agents"
  ON public.whatsapp_agents
  FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Trigger de updated_at
CREATE TRIGGER update_whatsapp_agents_updated_at
  BEFORE UPDATE ON public.whatsapp_agents
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Adicionar agent_id nas tabelas relacionadas
ALTER TABLE public.whatsapp_conversations 
  ADD COLUMN IF NOT EXISTS agent_id uuid REFERENCES public.whatsapp_agents(id) ON DELETE SET NULL;

ALTER TABLE public.ai_assistant_config 
  ADD COLUMN IF NOT EXISTS agent_id uuid REFERENCES public.whatsapp_agents(id) ON DELETE SET NULL;

ALTER TABLE public.ai_training_documents 
  ADD COLUMN IF NOT EXISTS agent_id uuid REFERENCES public.whatsapp_agents(id) ON DELETE SET NULL;

ALTER TABLE public.ai_intents 
  ADD COLUMN IF NOT EXISTS agent_id uuid REFERENCES public.whatsapp_agents(id) ON DELETE SET NULL;

-- Bucket para arquivos de treinamento
INSERT INTO storage.buckets (id, name, public) 
VALUES ('ai-training-files', 'ai-training-files', true)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Authenticated users can upload training files"
  ON storage.objects FOR INSERT
  WITH CHECK (bucket_id = 'ai-training-files' AND auth.role() = 'authenticated');

CREATE POLICY "Training files are publicly accessible"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'ai-training-files');

CREATE POLICY "Users can delete their training files"
  ON storage.objects FOR DELETE
  USING (bucket_id = 'ai-training-files' AND auth.role() = 'authenticated');
