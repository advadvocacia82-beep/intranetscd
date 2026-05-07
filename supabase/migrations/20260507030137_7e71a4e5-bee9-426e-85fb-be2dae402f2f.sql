
-- Queue table
CREATE TABLE IF NOT EXISTS public.whatsapp_send_queue (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  phone text NOT NULL,
  message text,
  message_type text NOT NULL DEFAULT 'text',
  media_url text,
  file_name text,
  caption text,
  category text NOT NULL,
  priority smallint NOT NULL DEFAULT 5,
  scheduled_at timestamptz NOT NULL DEFAULT now(),
  status text NOT NULL DEFAULT 'pending',
  attempts smallint NOT NULL DEFAULT 0,
  last_error text,
  dedupe_key text,
  origin_table text,
  origin_id text,
  vary_text boolean NOT NULL DEFAULT true,
  metadata jsonb,
  created_by uuid,
  sent_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_wa_queue_dedupe
  ON public.whatsapp_send_queue (dedupe_key)
  WHERE dedupe_key IS NOT NULL AND status <> 'cancelled';

CREATE INDEX IF NOT EXISTS idx_wa_queue_pending
  ON public.whatsapp_send_queue (status, priority, scheduled_at)
  WHERE status = 'pending';

CREATE INDEX IF NOT EXISTS idx_wa_queue_status_created
  ON public.whatsapp_send_queue (status, created_at DESC);

CREATE TRIGGER trg_wa_queue_updated
  BEFORE UPDATE ON public.whatsapp_send_queue
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

ALTER TABLE public.whatsapp_send_queue ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins manage wa queue"
  ON public.whatsapp_send_queue
  FOR ALL
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- Settings table (singleton)
CREATE TABLE IF NOT EXISTS public.whatsapp_send_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  min_interval_seconds integer NOT NULL DEFAULT 300,
  jitter_seconds integer NOT NULL DEFAULT 90,
  quiet_hours_start time NOT NULL DEFAULT '21:00',
  quiet_hours_end time NOT NULL DEFAULT '08:00',
  daily_cap integer NOT NULL DEFAULT 200,
  enabled boolean NOT NULL DEFAULT true,
  last_sent_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_wa_settings_updated
  BEFORE UPDATE ON public.whatsapp_send_settings
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

ALTER TABLE public.whatsapp_send_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins manage wa settings"
  ON public.whatsapp_send_settings
  FOR ALL
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

INSERT INTO public.whatsapp_send_settings (min_interval_seconds, jitter_seconds, daily_cap, enabled)
SELECT 300, 90, 200, true
WHERE NOT EXISTS (SELECT 1 FROM public.whatsapp_send_settings);

-- pg_cron / pg_net
CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;
