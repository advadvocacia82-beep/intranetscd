
CREATE TABLE public.weekly_prazos_report_config (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  group_id TEXT NOT NULL,
  group_name TEXT,
  enabled BOOLEAN NOT NULL DEFAULT false,
  day_of_week INTEGER NOT NULL DEFAULT 1,
  send_time TEXT NOT NULL DEFAULT '10:00',
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.weekly_prazos_report_config ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own prazos report config"
  ON public.weekly_prazos_report_config FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own prazos report config"
  ON public.weekly_prazos_report_config FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own prazos report config"
  ON public.weekly_prazos_report_config FOR UPDATE TO authenticated
  USING (auth.uid() = user_id);

CREATE TABLE public.weekly_prazos_report_logs (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  config_id UUID REFERENCES public.weekly_prazos_report_config(id) ON DELETE SET NULL,
  group_id TEXT,
  group_name TEXT,
  status TEXT NOT NULL DEFAULT 'sent',
  message_preview TEXT,
  prazos_atrasados INTEGER DEFAULT 0,
  prazos_pendentes INTEGER DEFAULT 0,
  error_message TEXT,
  sent_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.weekly_prazos_report_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can view prazos report logs"
  ON public.weekly_prazos_report_logs FOR SELECT TO authenticated USING (true);

CREATE POLICY "Service can insert prazos report logs"
  ON public.weekly_prazos_report_logs FOR INSERT WITH CHECK (true);

-- Cron job: every Monday at 13:00 UTC (10:00 BRT)
SELECT cron.schedule(
  'send-weekly-prazos-report',
  '0 13 * * 1',
  $$SELECT net.http_post(
    url := 'https://txopfbocqaznnirfvbvh.supabase.co/functions/v1/send-weekly-prazos-report',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || current_setting('app.settings.service_role_key', true)
    ),
    body := '{}'::jsonb
  );$$
);
