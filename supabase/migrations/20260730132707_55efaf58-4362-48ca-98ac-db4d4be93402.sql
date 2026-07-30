CREATE TABLE public.transcricoes_historico (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users ON DELETE CASCADE,
  arquivo_nome TEXT NOT NULL,
  arquivo_tamanho BIGINT,
  duracao_segundos NUMERIC,
  tempo_processamento_segundos NUMERIC,
  palavras INTEGER,
  modelo TEXT,
  status TEXT NOT NULL DEFAULT 'concluida',
  instrucoes TEXT,
  timestamps_modo TEXT,
  transcricao TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.transcricoes_historico TO authenticated;
GRANT ALL ON public.transcricoes_historico TO service_role;

ALTER TABLE public.transcricoes_historico ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own transcricoes"
ON public.transcricoes_historico FOR ALL TO authenticated
USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE INDEX idx_transcricoes_hist_user_date ON public.transcricoes_historico (user_id, created_at DESC);

CREATE TRIGGER update_transcricoes_historico_updated_at
BEFORE UPDATE ON public.transcricoes_historico
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();