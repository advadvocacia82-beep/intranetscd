
CREATE TABLE public.implantacao_beneficios (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  nome_cliente TEXT NOT NULL,
  cpf_cliente TEXT NOT NULL,
  data_nascimento DATE,
  numero_processo TEXT NOT NULL,
  tipo_acao TEXT NOT NULL DEFAULT 'concessao',
  status_processo TEXT NOT NULL DEFAULT 'em_analise',
  acoes_realizar TEXT,
  data_decisao DATE,
  data_implantacao DATE,
  numero_beneficio TEXT,
  orgao_responsavel TEXT,
  responsavel_interno TEXT,
  prazo_cumprimento DATE,
  prioridade TEXT NOT NULL DEFAULT 'normal',
  situacao_implantacao TEXT NOT NULL DEFAULT 'nao_iniciada',
  created_by UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.implantacao_beneficios ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Auth select implantacao_beneficios" ON public.implantacao_beneficios FOR SELECT TO authenticated USING (true);
CREATE POLICY "Auth insert implantacao_beneficios" ON public.implantacao_beneficios FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "Auth update implantacao_beneficios" ON public.implantacao_beneficios FOR UPDATE TO authenticated USING (true);
CREATE POLICY "Auth delete implantacao_beneficios" ON public.implantacao_beneficios FOR DELETE TO authenticated USING (true);

CREATE TRIGGER update_implantacao_beneficios_updated_at BEFORE UPDATE ON public.implantacao_beneficios FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE INDEX idx_implantacao_beneficios_cpf ON public.implantacao_beneficios(cpf_cliente);
CREATE INDEX idx_implantacao_beneficios_processo ON public.implantacao_beneficios(numero_processo);

CREATE TABLE public.implantacao_observacoes (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  implantacao_id UUID NOT NULL REFERENCES public.implantacao_beneficios(id) ON DELETE CASCADE,
  texto TEXT NOT NULL,
  created_by UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.implantacao_observacoes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Auth select implantacao_observacoes" ON public.implantacao_observacoes FOR SELECT TO authenticated USING (true);
CREATE POLICY "Auth insert implantacao_observacoes" ON public.implantacao_observacoes FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "Auth delete implantacao_observacoes" ON public.implantacao_observacoes FOR DELETE TO authenticated USING (true);
