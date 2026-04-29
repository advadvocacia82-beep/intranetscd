CREATE TABLE IF NOT EXISTS public.dje_sync_historico (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  origem TEXT NOT NULL,
  trigger_type TEXT NOT NULL DEFAULT 'cron',
  status TEXT NOT NULL,
  tribunais_resumo JSONB NOT NULL DEFAULT '[]'::jsonb,
  total_inserts INTEGER NOT NULL DEFAULT 0,
  total_novas INTEGER NOT NULL DEFAULT 0,
  total_erros INTEGER NOT NULL DEFAULT 0,
  duracao_ms INTEGER,
  detalhes JSONB,
  erro_mensagem TEXT,
  executado_em TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_dje_sync_historico_executado_em ON public.dje_sync_historico (executado_em DESC);

ALTER TABLE public.dje_sync_historico ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can view sync history"
  ON public.dje_sync_historico
  FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "Service role can insert sync history"
  ON public.dje_sync_historico
  FOR INSERT
  TO service_role
  WITH CHECK (true);