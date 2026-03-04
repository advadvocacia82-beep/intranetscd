
-- Create agent_config table for scheduling preferences per agent
CREATE TABLE IF NOT EXISTS public.agent_config (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  agente_id uuid NOT NULL UNIQUE,
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  horario_inicio time DEFAULT '08:00',
  horario_fim time DEFAULT '18:00',
  dias_atendimento text[] DEFAULT ARRAY['seg','ter','qua','qui','sex'],
  duracao_consulta integer DEFAULT 60,
  endereco_escritorio text,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE public.agent_config ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage their own agent configs"
  ON public.agent_config
  FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Trigger for updated_at
CREATE TRIGGER update_agent_config_updated_at
  BEFORE UPDATE ON public.agent_config
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();
