
-- =========================================================
-- AI USAGE LOGS + BUDGET SETTINGS (Frente B - Painel Custos IA)
-- =========================================================

CREATE TABLE IF NOT EXISTS public.ai_usage_logs (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  edge_function TEXT NOT NULL,
  model TEXT,
  provider TEXT,
  input_tokens INTEGER NOT NULL DEFAULT 0,
  output_tokens INTEGER NOT NULL DEFAULT 0,
  cache_read_tokens INTEGER NOT NULL DEFAULT 0,
  cache_creation_tokens INTEGER NOT NULL DEFAULT 0,
  cost_usd NUMERIC(12,6) NOT NULL DEFAULT 0,
  user_id UUID,
  agent_id UUID,
  conversation_id UUID,
  prompt_preview TEXT,
  request_ms INTEGER,
  status TEXT NOT NULL DEFAULT 'ok',
  error TEXT,
  event_type TEXT NOT NULL DEFAULT 'call',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ai_usage_logs_created_at ON public.ai_usage_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ai_usage_logs_edge ON public.ai_usage_logs(edge_function);
CREATE INDEX IF NOT EXISTS idx_ai_usage_logs_user ON public.ai_usage_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_ai_usage_logs_agent ON public.ai_usage_logs(agent_id);
CREATE INDEX IF NOT EXISTS idx_ai_usage_logs_model ON public.ai_usage_logs(model);

GRANT SELECT ON public.ai_usage_logs TO authenticated;
GRANT ALL ON public.ai_usage_logs TO service_role;
ALTER TABLE public.ai_usage_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can view AI usage logs"
  ON public.ai_usage_logs FOR SELECT
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

-- =========================================================
CREATE TABLE IF NOT EXISTS public.ai_budget_settings (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  monthly_limit_usd NUMERIC(10,2) NOT NULL DEFAULT 50,
  alert_threshold_pct INTEGER NOT NULL DEFAULT 80,
  auto_block_at_limit BOOLEAN NOT NULL DEFAULT false,
  period_start_day INTEGER NOT NULL DEFAULT 1,
  notification_email TEXT,
  singleton BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT ai_budget_singleton UNIQUE (singleton)
);

GRANT SELECT ON public.ai_budget_settings TO authenticated;
GRANT ALL ON public.ai_budget_settings TO service_role;
ALTER TABLE public.ai_budget_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Approved users can view AI budget"
  ON public.ai_budget_settings FOR SELECT TO authenticated
  USING (public.is_approved(auth.uid()));

CREATE POLICY "Admins can manage AI budget"
  ON public.ai_budget_settings FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE TRIGGER trg_ai_budget_settings_updated
  BEFORE UPDATE ON public.ai_budget_settings
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

INSERT INTO public.ai_budget_settings (monthly_limit_usd, alert_threshold_pct, auto_block_at_limit)
VALUES (50, 80, false)
ON CONFLICT (singleton) DO NOTHING;
