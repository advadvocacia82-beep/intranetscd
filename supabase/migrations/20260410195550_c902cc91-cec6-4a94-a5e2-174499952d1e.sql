
-- RPVs table
CREATE TABLE public.rpvs (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  numero_processo TEXT NOT NULL,
  nome_cliente TEXT NOT NULL,
  tipo_acao TEXT NOT NULL DEFAULT '',
  situacao TEXT NOT NULL DEFAULT 'nao_expedida',
  fase TEXT NOT NULL DEFAULT 'em_calculo',
  data_expedicao DATE,
  data_prevista_pagamento DATE,
  valor NUMERIC(15,2) NOT NULL DEFAULT 0,
  responsavel_interno TEXT,
  created_by UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.rpvs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can select rpvs" ON public.rpvs FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authenticated users can insert rpvs" ON public.rpvs FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "Authenticated users can update rpvs" ON public.rpvs FOR UPDATE TO authenticated USING (true);
CREATE POLICY "Authenticated users can delete rpvs" ON public.rpvs FOR DELETE TO authenticated USING (true);

CREATE TRIGGER update_rpvs_updated_at BEFORE UPDATE ON public.rpvs FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Precatórios table
CREATE TABLE public.precatorios (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  numero_processo TEXT NOT NULL,
  nome_cliente TEXT NOT NULL,
  tipo_acao TEXT NOT NULL DEFAULT '',
  situacao TEXT NOT NULL DEFAULT 'nao_expedido',
  fase TEXT NOT NULL DEFAULT 'em_calculo',
  ano_inscricao INTEGER,
  previsao_pagamento TEXT,
  valor NUMERIC(15,2) NOT NULL DEFAULT 0,
  numero_precatorio TEXT,
  ente_devedor TEXT,
  responsavel_interno TEXT,
  created_by UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.precatorios ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can select precatorios" ON public.precatorios FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authenticated users can insert precatorios" ON public.precatorios FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "Authenticated users can update precatorios" ON public.precatorios FOR UPDATE TO authenticated USING (true);
CREATE POLICY "Authenticated users can delete precatorios" ON public.precatorios FOR DELETE TO authenticated USING (true);

CREATE TRIGGER update_precatorios_updated_at BEFORE UPDATE ON public.precatorios FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- RPV observações
CREATE TABLE public.rpv_observacoes (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  rpv_id UUID NOT NULL REFERENCES public.rpvs(id) ON DELETE CASCADE,
  texto TEXT NOT NULL,
  created_by UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.rpv_observacoes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can select rpv_observacoes" ON public.rpv_observacoes FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authenticated users can insert rpv_observacoes" ON public.rpv_observacoes FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "Authenticated users can delete rpv_observacoes" ON public.rpv_observacoes FOR DELETE TO authenticated USING (true);

-- Precatório observações
CREATE TABLE public.precatorio_observacoes (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  precatorio_id UUID NOT NULL REFERENCES public.precatorios(id) ON DELETE CASCADE,
  texto TEXT NOT NULL,
  created_by UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.precatorio_observacoes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can select precatorio_observacoes" ON public.precatorio_observacoes FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authenticated users can insert precatorio_observacoes" ON public.precatorio_observacoes FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "Authenticated users can delete precatorio_observacoes" ON public.precatorio_observacoes FOR DELETE TO authenticated USING (true);
