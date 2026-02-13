
-- Contratos de Honorários
CREATE TABLE public.contratos_honorarios (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  cliente_id UUID REFERENCES public.crm_clientes(id),
  cliente_nome TEXT NOT NULL,
  cliente_cpf_cnpj TEXT,
  cliente_endereco TEXT,
  modelo TEXT NOT NULL DEFAULT 'padrao',
  clausulas JSONB NOT NULL DEFAULT '[]'::jsonb,
  valor_honorarios NUMERIC NOT NULL DEFAULT 0,
  forma_pagamento TEXT DEFAULT 'a_vista',
  observacoes TEXT,
  status TEXT NOT NULL DEFAULT 'rascunho',
  created_by UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.contratos_honorarios ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Auth users can view contratos" ON public.contratos_honorarios FOR SELECT USING (auth.uid() IS NOT NULL);
CREATE POLICY "Staff can insert contratos" ON public.contratos_honorarios FOR INSERT WITH CHECK (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'advogado'::app_role));
CREATE POLICY "Staff can update contratos" ON public.contratos_honorarios FOR UPDATE USING (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'advogado'::app_role) OR created_by = auth.uid());
CREATE POLICY "Admins can delete contratos" ON public.contratos_honorarios FOR DELETE USING (has_role(auth.uid(), 'admin'::app_role));

CREATE TRIGGER update_contratos_honorarios_updated_at BEFORE UPDATE ON public.contratos_honorarios FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Procurações
CREATE TABLE public.procuracoes (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  cliente_id UUID REFERENCES public.crm_clientes(id),
  cliente_nome TEXT NOT NULL,
  cliente_cpf TEXT,
  cliente_endereco TEXT,
  tipo TEXT NOT NULL DEFAULT 'ad_judicia',
  poderes TEXT,
  foro TEXT,
  observacoes TEXT,
  status TEXT NOT NULL DEFAULT 'rascunho',
  created_by UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.procuracoes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Auth users can view procuracoes" ON public.procuracoes FOR SELECT USING (auth.uid() IS NOT NULL);
CREATE POLICY "Staff can insert procuracoes" ON public.procuracoes FOR INSERT WITH CHECK (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'advogado'::app_role));
CREATE POLICY "Staff can update procuracoes" ON public.procuracoes FOR UPDATE USING (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'advogado'::app_role) OR created_by = auth.uid());
CREATE POLICY "Admins can delete procuracoes" ON public.procuracoes FOR DELETE USING (has_role(auth.uid(), 'admin'::app_role));

CREATE TRIGGER update_procuracoes_updated_at BEFORE UPDATE ON public.procuracoes FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Declarações de Justiça Gratuita
CREATE TABLE public.declaracoes_justica_gratuita (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  cliente_id UUID REFERENCES public.crm_clientes(id),
  cliente_nome TEXT NOT NULL,
  cliente_cpf TEXT,
  cliente_endereco TEXT,
  informacoes_adicionais TEXT,
  status TEXT NOT NULL DEFAULT 'gerada',
  created_by UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.declaracoes_justica_gratuita ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Auth users can view declaracoes" ON public.declaracoes_justica_gratuita FOR SELECT USING (auth.uid() IS NOT NULL);
CREATE POLICY "Staff can insert declaracoes" ON public.declaracoes_justica_gratuita FOR INSERT WITH CHECK (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'advogado'::app_role));
CREATE POLICY "Staff can update declaracoes" ON public.declaracoes_justica_gratuita FOR UPDATE USING (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'advogado'::app_role) OR created_by = auth.uid());
CREATE POLICY "Admins can delete declaracoes" ON public.declaracoes_justica_gratuita FOR DELETE USING (has_role(auth.uid(), 'admin'::app_role));

CREATE TRIGGER update_declaracoes_updated_at BEFORE UPDATE ON public.declaracoes_justica_gratuita FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
