
CREATE TABLE public.weekly_report_logs (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  config_id UUID REFERENCES public.weekly_task_report_config(id) ON DELETE SET NULL,
  group_id TEXT,
  group_name TEXT,
  status TEXT NOT NULL DEFAULT 'sent',
  message_preview TEXT,
  tasks_overdue INTEGER DEFAULT 0,
  tasks_upcoming INTEGER DEFAULT 0,
  error_message TEXT,
  sent_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.weekly_report_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can view report logs"
  ON public.weekly_report_logs FOR SELECT TO authenticated USING (true);

CREATE POLICY "Service role can insert report logs"
  ON public.weekly_report_logs FOR INSERT WITH CHECK (true);
