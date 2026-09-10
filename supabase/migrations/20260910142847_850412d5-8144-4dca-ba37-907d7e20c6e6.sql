ALTER TABLE public.agendamentos
  ADD COLUMN IF NOT EXISTS titulo text,
  ADD COLUMN IF NOT EXISTS descricao text,
  ADD COLUMN IF NOT EXISTS local text,
  ADD COLUMN IF NOT EXISTS participantes text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS lembretes_minutos integer[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS gerar_meet boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS meet_link text,
  ADD COLUMN IF NOT EXISTS google_html_link text,
  ADD COLUMN IF NOT EXISTS google_calendar_id text NOT NULL DEFAULT 'primary',
  ADD COLUMN IF NOT EXISTS google_updated_at timestamptz;

CREATE UNIQUE INDEX IF NOT EXISTS agendamentos_google_event_id_key
  ON public.agendamentos (google_event_id)
  WHERE google_event_id IS NOT NULL;