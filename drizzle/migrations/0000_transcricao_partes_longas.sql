-- Partes independentes de cada trabalho de transcrição (aditivo)
CREATE TABLE IF NOT EXISTS public.transcricao_partes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id UUID NOT NULL REFERENCES public.transcricao_jobs(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  indice INTEGER NOT NULL,
  path TEXT NOT NULL,
  inicio_segundos NUMERIC NOT NULL DEFAULT 0,
  fim_segundos NUMERIC,
  overlap_segundos NUMERIC NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'aguardando',
  tentativas INTEGER NOT NULL DEFAULT 0,
  erro TEXT,
  texto TEXT,
  modelo TEXT,
  segundos INTEGER,
  iniciado_at TIMESTAMPTZ,
  concluido_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (job_id, indice)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.transcricao_partes TO authenticated;
GRANT ALL ON public.transcricao_partes TO service_role;

ALTER TABLE public.transcricao_partes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Usuário vê suas partes" ON public.transcricao_partes;
CREATE POLICY "Usuário vê suas partes"
ON public.transcricao_partes FOR SELECT TO authenticated
USING (user_id = auth.uid());

DROP POLICY IF EXISTS "Usuário cria suas partes" ON public.transcricao_partes;
CREATE POLICY "Usuário cria suas partes"
ON public.transcricao_partes FOR INSERT TO authenticated
WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "Usuário atualiza suas partes" ON public.transcricao_partes;
CREATE POLICY "Usuário atualiza suas partes"
ON public.transcricao_partes FOR UPDATE TO authenticated
USING (user_id = auth.uid());

DROP POLICY IF EXISTS "Usuário remove suas partes" ON public.transcricao_partes;
CREATE POLICY "Usuário remove suas partes"
ON public.transcricao_partes FOR DELETE TO authenticated
USING (user_id = auth.uid());

CREATE INDEX IF NOT EXISTS idx_transcricao_partes_job ON public.transcricao_partes(job_id, indice);
CREATE INDEX IF NOT EXISTS idx_transcricao_partes_status ON public.transcricao_partes(status);

DROP TRIGGER IF EXISTS trg_transcricao_partes_touch ON public.transcricao_partes;
CREATE TRIGGER trg_transcricao_partes_touch
BEFORE UPDATE ON public.transcricao_partes
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Novas colunas no trabalho (todas opcionais / com valor padrão)
ALTER TABLE public.transcricao_jobs
  ADD COLUMN IF NOT EXISTS arquivo_path TEXT,
  ADD COLUMN IF NOT EXISTS upload_bytes BIGINT,
  ADD COLUMN IF NOT EXISTS pausado BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS concorrencia INTEGER NOT NULL DEFAULT 3,
  ADD COLUMN IF NOT EXISTS overlap_segundos NUMERIC NOT NULL DEFAULT 5,
  ADD COLUMN IF NOT EXISTS fase TEXT;

ALTER TABLE public.transcricoes_historico
  ADD COLUMN IF NOT EXISTS job_id UUID;