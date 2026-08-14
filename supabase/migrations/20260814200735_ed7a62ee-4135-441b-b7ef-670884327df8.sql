CREATE TABLE public.crm_report_config (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  enabled boolean NOT NULL DEFAULT false,
  group_id text,
  group_name text,
  frequency text NOT NULL DEFAULT 'diario' CHECK (frequency IN ('diario','semanal','mensal')),
  send_time time NOT NULL DEFAULT '09:00',
  weekday smallint NOT NULL DEFAULT 1 CHECK (weekday BETWEEN 0 AND 6),
  month_day smallint NOT NULL DEFAULT 1 CHECK (month_day BETWEEN 1 AND 28),
  timezone text NOT NULL DEFAULT 'America/Sao_Paulo',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.crm_report_config TO authenticated;
GRANT ALL ON public.crm_report_config TO service_role;
ALTER TABLE public.crm_report_config ENABLE ROW LEVEL SECURITY;
CREATE POLICY "approved read crm report config" ON public.crm_report_config FOR SELECT TO authenticated USING (public.is_approved(auth.uid()));
CREATE POLICY "approved manage crm report config" ON public.crm_report_config FOR ALL TO authenticated USING (public.is_approved(auth.uid())) WITH CHECK (public.is_approved(auth.uid()));
CREATE TRIGGER trg_crm_report_config_updated BEFORE UPDATE ON public.crm_report_config FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TABLE public.crm_report_log (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  frequency text NOT NULL,
  period_key text NOT NULL,
  group_id text,
  group_name text,
  status text NOT NULL DEFAULT 'enviado',
  error_message text,
  message text,
  manual boolean NOT NULL DEFAULT false,
  sent_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX crm_report_log_period_uidx ON public.crm_report_log (frequency, period_key, group_id) WHERE status = 'enviado' AND manual = false;
GRANT SELECT ON public.crm_report_log TO authenticated;
GRANT ALL ON public.crm_report_log TO service_role;
ALTER TABLE public.crm_report_log ENABLE ROW LEVEL SECURITY;
CREATE POLICY "approved read crm report log" ON public.crm_report_log FOR SELECT TO authenticated USING (public.is_approved(auth.uid()));

INSERT INTO public.crm_report_config (enabled, frequency, send_time) VALUES (false, 'diario', '09:00');