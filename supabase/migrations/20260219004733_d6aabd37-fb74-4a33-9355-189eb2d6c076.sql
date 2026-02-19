
-- Férias e Ausências
CREATE TABLE public.rh_ferias_ausencias (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  tipo TEXT NOT NULL DEFAULT 'ferias', -- ferias, licenca_medica, licenca_maternidade, licenca_paternidade, outros
  data_inicio DATE NOT NULL,
  data_fim DATE NOT NULL,
  motivo TEXT,
  status TEXT NOT NULL DEFAULT 'pendente', -- pendente, aprovado, rejeitado, cancelado
  aprovado_por UUID,
  justificativa_rejeicao TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.rh_ferias_ausencias ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own requests and managers see all"
  ON public.rh_ferias_ausencias FOR SELECT
  USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Users can insert their own requests"
  ON public.rh_ferias_ausencias FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own pending requests or admin updates any"
  ON public.rh_ferias_ausencias FOR UPDATE
  USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Users can delete their own pending requests"
  ON public.rh_ferias_ausencias FOR DELETE
  USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));

CREATE TRIGGER update_rh_ferias_ausencias_updated_at
  BEFORE UPDATE ON public.rh_ferias_ausencias
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Home Office
CREATE TABLE public.rh_home_office (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  data DATE NOT NULL,
  motivo TEXT,
  status TEXT NOT NULL DEFAULT 'pendente', -- pendente, aprovado, rejeitado
  aprovado_por UUID,
  justificativa_rejeicao TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.rh_home_office ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own HO and admin sees all"
  ON public.rh_home_office FOR SELECT
  USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Users can insert their own HO"
  ON public.rh_home_office FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users or admin can update HO"
  ON public.rh_home_office FOR UPDATE
  USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Users or admin can delete HO"
  ON public.rh_home_office FOR DELETE
  USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));

CREATE TRIGGER update_rh_home_office_updated_at
  BEFORE UPDATE ON public.rh_home_office
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Registro de ponto remoto
CREATE TABLE public.rh_ponto_remoto (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  data DATE NOT NULL,
  entrada TIMESTAMPTZ,
  saida TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.rh_ponto_remoto ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage their own ponto"
  ON public.rh_ponto_remoto FOR ALL
  USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));

-- Produtividade self-report
CREATE TABLE public.rh_produtividade (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  data DATE NOT NULL,
  atividades TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.rh_produtividade ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage their own produtividade"
  ON public.rh_produtividade FOR ALL
  USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));

CREATE TRIGGER update_rh_produtividade_updated_at
  BEFORE UPDATE ON public.rh_produtividade
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
