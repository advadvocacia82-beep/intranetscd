
-- Access Logs (login/logout events)
CREATE TABLE public.access_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  user_email text,
  event_type text NOT NULL DEFAULT 'login', -- login, logout, login_failed
  ip_address text,
  user_agent text,
  status text NOT NULL DEFAULT 'success', -- success, failed
  details text,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.access_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can view access_logs" ON public.access_logs FOR SELECT USING (has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "System can insert access_logs" ON public.access_logs FOR INSERT WITH CHECK (auth.uid() IS NOT NULL);

CREATE INDEX idx_access_logs_user ON public.access_logs(user_id);
CREATE INDEX idx_access_logs_created ON public.access_logs(created_at DESC);

-- LGPD Consentimentos
CREATE TABLE public.lgpd_consentimentos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  tipo text NOT NULL, -- termos_uso, politica_privacidade, notificacoes, marketing
  versao text NOT NULL DEFAULT '1.0',
  concedido_em timestamptz NOT NULL DEFAULT now(),
  revogado_em timestamptz,
  revogado_por uuid,
  justificativa_revogacao text,
  status text NOT NULL DEFAULT 'ativo', -- ativo, revogado
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.lgpd_consentimentos ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own consents" ON public.lgpd_consentimentos FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Admins can view all consents" ON public.lgpd_consentimentos FOR SELECT USING (has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Users can insert own consents" ON public.lgpd_consentimentos FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Admins can update consents" ON public.lgpd_consentimentos FOR UPDATE USING (has_role(auth.uid(), 'admin'::app_role));

CREATE INDEX idx_lgpd_user ON public.lgpd_consentimentos(user_id);

-- LGPD Anonymization Log
CREATE TABLE public.lgpd_anonimizacoes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  target_user_id uuid NOT NULL,
  admin_user_id uuid NOT NULL,
  dados_anonimizados text[] NOT NULL DEFAULT '{}',
  justificativa text,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.lgpd_anonimizacoes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can view anonimizacoes" ON public.lgpd_anonimizacoes FOR SELECT USING (has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Admins can insert anonimizacoes" ON public.lgpd_anonimizacoes FOR INSERT WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

CREATE TRIGGER update_lgpd_consentimentos_updated_at BEFORE UPDATE ON public.lgpd_consentimentos FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
