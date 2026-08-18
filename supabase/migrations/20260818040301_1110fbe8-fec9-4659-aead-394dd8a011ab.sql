ALTER TABLE public.atas_reuniao
  ADD COLUMN IF NOT EXISTS origem text NOT NULL DEFAULT 'upload',
  ADD COLUMN IF NOT EXISTS google_drive_file_id text,
  ADD COLUMN IF NOT EXISTS google_drive_file_name text,
  ADD COLUMN IF NOT EXISTS audio_url text,
  ADD COLUMN IF NOT EXISTS duracao_segundos integer;

ALTER TABLE public.atas_reuniao DROP CONSTRAINT IF EXISTS atas_reuniao_origem_check;
ALTER TABLE public.atas_reuniao ADD CONSTRAINT atas_reuniao_origem_check
  CHECK (origem IN ('upload','colado','google_drive','gravacao'));