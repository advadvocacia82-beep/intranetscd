CREATE TABLE IF NOT EXISTS public.transcricao_jobs (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  arquivo_nome TEXT NOT NULL,
  arquivo_tamanho BIGINT,
  duracao_segundos NUMERIC,
  mime TEXT,
  origem TEXT NOT NULL DEFAULT 'audio_extraido',
  status TEXT NOT NULL DEFAULT 'enviando',
  progresso INTEGER NOT NULL DEFAULT 0,
  etapa_msg TEXT,
  partes JSONB NOT NULL DEFAULT '[]'::jsonb,
  total_partes INTEGER NOT NULL DEFAULT 0,
  parte_atual INTEGER NOT NULL DEFAULT 0,
  instrucoes TEXT,
  timestamps_modo TEXT NOT NULL DEFAULT 'nenhum',
  transcricao TEXT,
  modelo TEXT,
  erro TEXT,
  tentativas INTEGER NOT NULL DEFAULT 0,
  tempos JSONB NOT NULL DEFAULT '{}'::jsonb,
  historico_id UUID,
  cancelado BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  concluido_at TIMESTAMPTZ,
  CONSTRAINT transcricao_jobs_status_chk CHECK (
    status IN ('enviando','extraindo_audio','transcrevendo','organizando','concluido','erro','cancelado')
  )
);

CREATE INDEX IF NOT EXISTS idx_transcricao_jobs_user ON public.transcricao_jobs (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_transcricao_jobs_status ON public.transcricao_jobs (status);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.transcricao_jobs TO authenticated;
GRANT ALL ON public.transcricao_jobs TO service_role;

ALTER TABLE public.transcricao_jobs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Usuario gerencia seus proprios trabalhos de transcricao" ON public.transcricao_jobs;
CREATE POLICY "Usuario gerencia seus proprios trabalhos de transcricao"
  ON public.transcricao_jobs FOR ALL TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION public.transcricao_jobs_touch()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END; $$;

DROP TRIGGER IF EXISTS trg_transcricao_jobs_touch ON public.transcricao_jobs;
CREATE TRIGGER trg_transcricao_jobs_touch BEFORE UPDATE ON public.transcricao_jobs
FOR EACH ROW EXECUTE FUNCTION public.transcricao_jobs_touch();

ALTER TABLE public.transcricao_jobs REPLICA IDENTITY FULL;
DO $$
BEGIN
  BEGIN
    EXECUTE 'ALTER PUBLICATION supabase_realtime ADD TABLE public.transcricao_jobs';
  EXCEPTION WHEN duplicate_object THEN NULL;
  END;
END $$;

DROP POLICY IF EXISTS "transcricoes_temp_insert_own" ON storage.objects;
CREATE POLICY "transcricoes_temp_insert_own" ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'transcricoes-temp' AND (storage.foldername(name))[1] = auth.uid()::text);

DROP POLICY IF EXISTS "transcricoes_temp_select_own" ON storage.objects;
CREATE POLICY "transcricoes_temp_select_own" ON storage.objects FOR SELECT TO authenticated
USING (bucket_id = 'transcricoes-temp' AND (storage.foldername(name))[1] = auth.uid()::text);

DROP POLICY IF EXISTS "transcricoes_temp_delete_own" ON storage.objects;
CREATE POLICY "transcricoes_temp_delete_own" ON storage.objects FOR DELETE TO authenticated
USING (bucket_id = 'transcricoes-temp' AND (storage.foldername(name))[1] = auth.uid()::text);