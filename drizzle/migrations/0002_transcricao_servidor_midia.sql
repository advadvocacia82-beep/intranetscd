ALTER TABLE public.transcricao_jobs
  ADD COLUMN IF NOT EXISTS processador text NOT NULL DEFAULT 'navegador',
  ADD COLUMN IF NOT EXISTS arquivo_formato text,
  ADD COLUMN IF NOT EXISTS tem_audio boolean,
  ADD COLUMN IF NOT EXISTS corte_worker text,
  ADD COLUMN IF NOT EXISTS corte_lease_ate timestamptz,
  ADD COLUMN IF NOT EXISTS corte_tentativas integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS corte_iniciado_at timestamptz,
  ADD COLUMN IF NOT EXISTS corte_concluido_at timestamptz,
  ADD COLUMN IF NOT EXISTS segmento_segundos integer,
  ADD COLUMN IF NOT EXISTS transcricao_literal text,
  ADD COLUMN IF NOT EXISTS transcricao_revisada text;

ALTER TABLE public.transcricao_partes
  ADD COLUMN IF NOT EXISTS tamanho_bytes bigint,
  ADD COLUMN IF NOT EXISTS segmentos jsonb;

ALTER TABLE public.transcricoes_historico
  ADD COLUMN IF NOT EXISTS arquivo_original_path text,
  ADD COLUMN IF NOT EXISTS transcricao_literal text,
  ADD COLUMN IF NOT EXISTS transcricao_revisada text,
  ADD COLUMN IF NOT EXISTS segmentos jsonb;

CREATE INDEX IF NOT EXISTS idx_transcricao_jobs_fila_corte
  ON public.transcricao_jobs (created_at) WHERE fase = 'aguardando_corte';

CREATE TABLE IF NOT EXISTS public.transcricao_media_workers (
  worker_id text PRIMARY KEY,
  versao text,
  ultimo_sinal timestamptz NOT NULL DEFAULT now(),
  job_atual uuid,
  info jsonb
);
GRANT SELECT ON public.transcricao_media_workers TO authenticated;
GRANT ALL ON public.transcricao_media_workers TO service_role;
ALTER TABLE public.transcricao_media_workers ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Aprovados veem o status do servidor de midia"
  ON public.transcricao_media_workers FOR SELECT TO authenticated
  USING (public.is_approved(auth.uid()));