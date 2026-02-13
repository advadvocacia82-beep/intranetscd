
-- Tabela para tokens de API
CREATE TABLE public.api_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  nome text NOT NULL,
  token text NOT NULL DEFAULT encode(gen_random_bytes(32), 'hex'),
  permissoes text[] NOT NULL DEFAULT '{}',
  ativo boolean NOT NULL DEFAULT true,
  ultimo_uso timestamp with time zone,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  expires_at timestamp with time zone
);

ALTER TABLE public.api_tokens ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own tokens" ON public.api_tokens FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own tokens" ON public.api_tokens FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own tokens" ON public.api_tokens FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users can delete own tokens" ON public.api_tokens FOR DELETE USING (auth.uid() = user_id);
CREATE POLICY "Admins can view all tokens" ON public.api_tokens FOR SELECT USING (has_role(auth.uid(), 'admin'::app_role));

-- Tabela para processos monitorados em tribunais
CREATE TABLE public.tribunal_processos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  numero_processo text NOT NULL,
  tribunal text NOT NULL DEFAULT 'PJe',
  vara text,
  comarca text,
  ultimo_andamento text,
  data_ultimo_andamento timestamp with time zone,
  status text NOT NULL DEFAULT 'monitorando',
  created_by uuid NOT NULL,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

ALTER TABLE public.tribunal_processos ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Auth users can view tribunal_processos" ON public.tribunal_processos FOR SELECT USING (auth.uid() IS NOT NULL);
CREATE POLICY "Staff can insert tribunal_processos" ON public.tribunal_processos FOR INSERT WITH CHECK (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'advogado'::app_role));
CREATE POLICY "Staff can update tribunal_processos" ON public.tribunal_processos FOR UPDATE USING (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'advogado'::app_role));
CREATE POLICY "Admins can delete tribunal_processos" ON public.tribunal_processos FOR DELETE USING (has_role(auth.uid(), 'admin'::app_role));

-- Tabela para exportações contábeis
CREATE TABLE public.exportacoes_contabeis (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  periodo_inicio date NOT NULL,
  periodo_fim date NOT NULL,
  tipos_dados text[] NOT NULL DEFAULT '{}',
  formato text NOT NULL DEFAULT 'csv',
  status text NOT NULL DEFAULT 'concluido',
  arquivo_url text,
  created_by uuid NOT NULL,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

ALTER TABLE public.exportacoes_contabeis ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Auth users can view exportacoes" ON public.exportacoes_contabeis FOR SELECT USING (auth.uid() IS NOT NULL);
CREATE POLICY "Staff can insert exportacoes" ON public.exportacoes_contabeis FOR INSERT WITH CHECK (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'administrativo'::app_role));

CREATE TRIGGER update_tribunal_processos_updated_at BEFORE UPDATE ON public.tribunal_processos FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
