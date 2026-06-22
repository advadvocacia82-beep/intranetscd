-- Fase 1 — Cache de arquivos de agentes + logs de processamento

-- 1) Cache de extração de arquivos por MD5 (30 dias)
CREATE TABLE IF NOT EXISTS public.ai_agent_file_cache (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  md5 TEXT NOT NULL UNIQUE,
  file_name TEXT,
  mime_type TEXT,
  byte_size BIGINT,
  content_text TEXT,
  pages INTEGER,
  extractor TEXT,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '30 days')
);

CREATE INDEX IF NOT EXISTS ai_agent_file_cache_md5_idx ON public.ai_agent_file_cache (md5);
CREATE INDEX IF NOT EXISTS ai_agent_file_cache_expires_idx ON public.ai_agent_file_cache (expires_at);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.ai_agent_file_cache TO authenticated;
GRANT ALL ON public.ai_agent_file_cache TO service_role;

ALTER TABLE public.ai_agent_file_cache ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated read cache"
  ON public.ai_agent_file_cache FOR SELECT
  TO authenticated
  USING (public.is_approved(auth.uid()));

CREATE POLICY "Authenticated insert cache"
  ON public.ai_agent_file_cache FOR INSERT
  TO authenticated
  WITH CHECK (public.is_approved(auth.uid()));

CREATE POLICY "Authenticated update cache"
  ON public.ai_agent_file_cache FOR UPDATE
  TO authenticated
  USING (public.is_approved(auth.uid()))
  WITH CHECK (public.is_approved(auth.uid()));

CREATE POLICY "Admins delete cache"
  ON public.ai_agent_file_cache FOR DELETE
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

CREATE TRIGGER ai_agent_file_cache_updated_at
BEFORE UPDATE ON public.ai_agent_file_cache
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


-- 2) Logs de processamento (progresso em tempo real)
CREATE TABLE IF NOT EXISTS public.ai_processing_logs (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  run_id UUID NOT NULL,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  agent_id UUID,
  stage TEXT NOT NULL,
  progress_text TEXT,
  percent INTEGER CHECK (percent >= 0 AND percent <= 100),
  status TEXT NOT NULL DEFAULT 'running',
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ai_processing_logs_run_idx ON public.ai_processing_logs (run_id, created_at);
CREATE INDEX IF NOT EXISTS ai_processing_logs_user_idx ON public.ai_processing_logs (user_id, created_at DESC);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.ai_processing_logs TO authenticated;
GRANT ALL ON public.ai_processing_logs TO service_role;

ALTER TABLE public.ai_processing_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users read own processing logs"
  ON public.ai_processing_logs FOR SELECT
  TO authenticated
  USING (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Users insert own processing logs"
  ON public.ai_processing_logs FOR INSERT
  TO authenticated
  WITH CHECK (user_id = auth.uid());

CREATE POLICY "Users update own processing logs"
  ON public.ai_processing_logs FOR UPDATE
  TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

CREATE POLICY "Admins delete processing logs"
  ON public.ai_processing_logs FOR DELETE
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

CREATE TRIGGER ai_processing_logs_updated_at
BEFORE UPDATE ON public.ai_processing_logs
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Habilita realtime para polling rico
ALTER PUBLICATION supabase_realtime ADD TABLE public.ai_processing_logs;
