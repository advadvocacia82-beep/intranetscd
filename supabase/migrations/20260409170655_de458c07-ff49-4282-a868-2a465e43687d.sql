
-- Enable extensions for scheduled jobs
CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA pg_catalog;
CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;

-- Create weekly task report config table
CREATE TABLE public.weekly_task_report_config (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  group_id TEXT NOT NULL,
  group_name TEXT,
  enabled BOOLEAN NOT NULL DEFAULT true,
  day_of_week INTEGER NOT NULL DEFAULT 1,
  send_time TEXT NOT NULL DEFAULT '09:00',
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.weekly_task_report_config ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own config"
ON public.weekly_task_report_config FOR SELECT
TO authenticated
USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own config"
ON public.weekly_task_report_config FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own config"
ON public.weekly_task_report_config FOR UPDATE
TO authenticated
USING (auth.uid() = user_id);

CREATE POLICY "Users can delete own config"
ON public.weekly_task_report_config FOR DELETE
TO authenticated
USING (auth.uid() = user_id);

CREATE TRIGGER update_weekly_task_report_config_updated_at
BEFORE UPDATE ON public.weekly_task_report_config
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();
