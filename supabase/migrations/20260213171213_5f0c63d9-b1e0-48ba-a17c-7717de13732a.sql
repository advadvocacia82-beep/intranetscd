
-- CRM Clientes
CREATE TABLE public.crm_clientes (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  nome TEXT NOT NULL,
  cpf_cnpj TEXT,
  email TEXT,
  telefone TEXT,
  endereco TEXT,
  contato_principal TEXT,
  cargo_contato TEXT,
  observacoes TEXT,
  status TEXT NOT NULL DEFAULT 'ativo',
  created_by UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.crm_clientes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can view clients" ON public.crm_clientes FOR SELECT USING (auth.uid() IS NOT NULL);
CREATE POLICY "Staff can insert clients" ON public.crm_clientes FOR INSERT WITH CHECK (
  has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'advogado'::app_role) OR has_role(auth.uid(), 'assistente_juridico'::app_role) OR has_role(auth.uid(), 'administrativo'::app_role)
);
CREATE POLICY "Staff can update clients" ON public.crm_clientes FOR UPDATE USING (
  has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'advogado'::app_role) OR has_role(auth.uid(), 'assistente_juridico'::app_role) OR has_role(auth.uid(), 'administrativo'::app_role)
);
CREATE POLICY "Admins can delete clients" ON public.crm_clientes FOR DELETE USING (has_role(auth.uid(), 'admin'::app_role));

CREATE TRIGGER update_crm_clientes_updated_at BEFORE UPDATE ON public.crm_clientes FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- CRM Interações
CREATE TABLE public.crm_interacoes (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  cliente_id UUID NOT NULL REFERENCES public.crm_clientes(id) ON DELETE CASCADE,
  data TIMESTAMPTZ NOT NULL DEFAULT now(),
  tipo TEXT NOT NULL DEFAULT 'outro',
  assunto TEXT NOT NULL,
  observacoes TEXT,
  responsavel_id UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.crm_interacoes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can view interactions" ON public.crm_interacoes FOR SELECT USING (auth.uid() IS NOT NULL);
CREATE POLICY "Staff can insert interactions" ON public.crm_interacoes FOR INSERT WITH CHECK (
  has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'advogado'::app_role) OR has_role(auth.uid(), 'assistente_juridico'::app_role) OR has_role(auth.uid(), 'administrativo'::app_role)
);
CREATE POLICY "Staff can update interactions" ON public.crm_interacoes FOR UPDATE USING (
  has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'advogado'::app_role)
);
CREATE POLICY "Admins can delete interactions" ON public.crm_interacoes FOR DELETE USING (has_role(auth.uid(), 'admin'::app_role));

-- CRM Oportunidades
CREATE TABLE public.crm_oportunidades (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  cliente_id UUID NOT NULL REFERENCES public.crm_clientes(id) ON DELETE CASCADE,
  nome TEXT NOT NULL,
  descricao TEXT,
  valor_estimado NUMERIC DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'prospeccao',
  data_fechamento_esperada DATE,
  responsavel_id UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.crm_oportunidades ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can view opportunities" ON public.crm_oportunidades FOR SELECT USING (auth.uid() IS NOT NULL);
CREATE POLICY "Staff can insert opportunities" ON public.crm_oportunidades FOR INSERT WITH CHECK (
  has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'advogado'::app_role) OR has_role(auth.uid(), 'assistente_juridico'::app_role) OR has_role(auth.uid(), 'administrativo'::app_role)
);
CREATE POLICY "Staff can update opportunities" ON public.crm_oportunidades FOR UPDATE USING (
  has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'advogado'::app_role) OR has_role(auth.uid(), 'assistente_juridico'::app_role)
);
CREATE POLICY "Admins can delete opportunities" ON public.crm_oportunidades FOR DELETE USING (has_role(auth.uid(), 'admin'::app_role));

CREATE TRIGGER update_crm_oportunidades_updated_at BEFORE UPDATE ON public.crm_oportunidades FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
