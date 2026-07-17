
-- 1) Automation settings (singleton row)
CREATE TABLE IF NOT EXISTS public.birthday_automation_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  auto_enabled BOOLEAN NOT NULL DEFAULT true,
  send_time TEXT NOT NULL DEFAULT '09:00',
  timezone TEXT NOT NULL DEFAULT 'America/Fortaleza',
  max_retries INTEGER NOT NULL DEFAULT 3,
  retry_interval_minutes INTEGER NOT NULL DEFAULT 5,
  report_enabled BOOLEAN NOT NULL DEFAULT true,
  report_when_empty BOOLEAN NOT NULL DEFAULT true,
  include_sent BOOLEAN NOT NULL DEFAULT true,
  include_no_phone BOOLEAN NOT NULL DEFAULT true,
  include_failures BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.birthday_automation_settings TO authenticated;
GRANT ALL ON public.birthday_automation_settings TO service_role;
ALTER TABLE public.birthday_automation_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Approved users read birthday_automation_settings"
  ON public.birthday_automation_settings FOR SELECT TO authenticated
  USING (public.is_approved(auth.uid()));
CREATE POLICY "Admins manage birthday_automation_settings"
  ON public.birthday_automation_settings FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

INSERT INTO public.birthday_automation_settings (id)
SELECT gen_random_uuid()
WHERE NOT EXISTS (SELECT 1 FROM public.birthday_automation_settings);

-- 2) Report groups
CREATE TABLE IF NOT EXISTS public.birthday_report_groups (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id TEXT NOT NULL UNIQUE,
  group_name TEXT,
  participants_count INTEGER,
  active BOOLEAN NOT NULL DEFAULT true,
  selected_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.birthday_report_groups TO authenticated;
GRANT ALL ON public.birthday_report_groups TO service_role;
ALTER TABLE public.birthday_report_groups ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Approved users read birthday_report_groups"
  ON public.birthday_report_groups FOR SELECT TO authenticated
  USING (public.is_approved(auth.uid()));
CREATE POLICY "Admins manage birthday_report_groups"
  ON public.birthday_report_groups FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- 3) Daily runs
CREATE TABLE IF NOT EXISTS public.birthday_daily_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  run_date DATE NOT NULL DEFAULT CURRENT_DATE,
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  finished_at TIMESTAMPTZ,
  total_found INTEGER NOT NULL DEFAULT 0,
  total_sent INTEGER NOT NULL DEFAULT 0,
  total_no_phone INTEGER NOT NULL DEFAULT 0,
  total_invalid INTEGER NOT NULL DEFAULT 0,
  total_failed INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'running',
  report_sent BOOLEAN NOT NULL DEFAULT false,
  report_group_ids TEXT[] NOT NULL DEFAULT '{}',
  triggered_by TEXT NOT NULL DEFAULT 'cron',
  details JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_birthday_daily_runs_date ON public.birthday_daily_runs (run_date DESC);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.birthday_daily_runs TO authenticated;
GRANT ALL ON public.birthday_daily_runs TO service_role;
ALTER TABLE public.birthday_daily_runs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Approved users read birthday_daily_runs"
  ON public.birthday_daily_runs FOR SELECT TO authenticated
  USING (public.is_approved(auth.uid()));
CREATE POLICY "Admins manage birthday_daily_runs"
  ON public.birthday_daily_runs FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- updated_at triggers
CREATE TRIGGER trg_birthday_automation_settings_updated_at
  BEFORE UPDATE ON public.birthday_automation_settings
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER trg_birthday_report_groups_updated_at
  BEFORE UPDATE ON public.birthday_report_groups
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
