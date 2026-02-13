
-- Centros de Custo
CREATE TABLE public.centros_custo (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  nome TEXT NOT NULL,
  descricao TEXT,
  ativo BOOLEAN NOT NULL DEFAULT true,
  created_by UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.centros_custo ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Auth users can view centros_custo" ON public.centros_custo FOR SELECT USING (auth.uid() IS NOT NULL);
CREATE POLICY "Staff can insert centros_custo" ON public.centros_custo FOR INSERT WITH CHECK (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'advogado'::app_role) OR has_role(auth.uid(), 'administrativo'::app_role));
CREATE POLICY "Staff can update centros_custo" ON public.centros_custo FOR UPDATE USING (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'administrativo'::app_role));
CREATE POLICY "Admins can delete centros_custo" ON public.centros_custo FOR DELETE USING (has_role(auth.uid(), 'admin'::app_role));
CREATE TRIGGER update_centros_custo_updated_at BEFORE UPDATE ON public.centros_custo FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Contas Financeiras (Pagar/Receber)
CREATE TABLE public.contas_financeiras (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  tipo TEXT NOT NULL DEFAULT 'despesa' CHECK (tipo IN ('receita', 'despesa')),
  descricao TEXT NOT NULL,
  valor NUMERIC NOT NULL DEFAULT 0,
  data_vencimento DATE NOT NULL,
  data_pagamento DATE,
  status TEXT NOT NULL DEFAULT 'aberto' CHECK (status IN ('aberto', 'pago', 'vencido', 'cancelado')),
  cliente_fornecedor TEXT,
  cliente_id UUID REFERENCES public.crm_clientes(id),
  centro_custo_id UUID REFERENCES public.centros_custo(id),
  observacoes TEXT,
  asaas_cobranca_id TEXT,
  asaas_link_boleto TEXT,
  asaas_link_pix TEXT,
  created_by UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.contas_financeiras ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Auth users can view contas" ON public.contas_financeiras FOR SELECT USING (auth.uid() IS NOT NULL);
CREATE POLICY "Staff can insert contas" ON public.contas_financeiras FOR INSERT WITH CHECK (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'advogado'::app_role) OR has_role(auth.uid(), 'administrativo'::app_role));
CREATE POLICY "Staff can update contas" ON public.contas_financeiras FOR UPDATE USING (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'advogado'::app_role) OR has_role(auth.uid(), 'administrativo'::app_role));
CREATE POLICY "Admins can delete contas" ON public.contas_financeiras FOR DELETE USING (has_role(auth.uid(), 'admin'::app_role));
CREATE TRIGGER update_contas_financeiras_updated_at BEFORE UPDATE ON public.contas_financeiras FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Cobranças (Collection Management)
CREATE TABLE public.cobrancas (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  conta_id UUID NOT NULL REFERENCES public.contas_financeiras(id) ON DELETE CASCADE,
  etapa_atual TEXT NOT NULL DEFAULT 'lembrete_automatico' CHECK (etapa_atual IN ('lembrete_automatico', 'contato_telefonico', 'email_cobranca', 'proposta_negociacao', 'acionamento_juridico')),
  status TEXT NOT NULL DEFAULT 'em_andamento' CHECK (status IN ('em_andamento', 'resolvida', 'cancelada')),
  created_by UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.cobrancas ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Auth users can view cobrancas" ON public.cobrancas FOR SELECT USING (auth.uid() IS NOT NULL);
CREATE POLICY "Staff can insert cobrancas" ON public.cobrancas FOR INSERT WITH CHECK (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'advogado'::app_role) OR has_role(auth.uid(), 'administrativo'::app_role));
CREATE POLICY "Staff can update cobrancas" ON public.cobrancas FOR UPDATE USING (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'advogado'::app_role) OR has_role(auth.uid(), 'administrativo'::app_role));
CREATE POLICY "Admins can delete cobrancas" ON public.cobrancas FOR DELETE USING (has_role(auth.uid(), 'admin'::app_role));
CREATE TRIGGER update_cobrancas_updated_at BEFORE UPDATE ON public.cobrancas FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Histórico de Contatos de Cobrança
CREATE TABLE public.cobranca_contatos (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  cobranca_id UUID NOT NULL REFERENCES public.cobrancas(id) ON DELETE CASCADE,
  tipo TEXT NOT NULL DEFAULT 'telefone' CHECK (tipo IN ('telefone', 'email', 'reuniao', 'whatsapp', 'outro')),
  resumo TEXT NOT NULL,
  responsavel_id UUID NOT NULL,
  data_contato TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.cobranca_contatos ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Auth users can view cobranca_contatos" ON public.cobranca_contatos FOR SELECT USING (auth.uid() IS NOT NULL);
CREATE POLICY "Staff can insert cobranca_contatos" ON public.cobranca_contatos FOR INSERT WITH CHECK (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'advogado'::app_role) OR has_role(auth.uid(), 'administrativo'::app_role));
CREATE POLICY "Admins can delete cobranca_contatos" ON public.cobranca_contatos FOR DELETE USING (has_role(auth.uid(), 'admin'::app_role));

-- Negociações de Dívida
CREATE TABLE public.negociacoes (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  conta_id UUID NOT NULL REFERENCES public.contas_financeiras(id) ON DELETE CASCADE,
  valor_proposta NUMERIC NOT NULL,
  parcelas INTEGER NOT NULL DEFAULT 1,
  desconto_percentual NUMERIC DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'proposta' CHECK (status IN ('proposta', 'aceita', 'recusada')),
  observacoes TEXT,
  created_by UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.negociacoes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Auth users can view negociacoes" ON public.negociacoes FOR SELECT USING (auth.uid() IS NOT NULL);
CREATE POLICY "Staff can insert negociacoes" ON public.negociacoes FOR INSERT WITH CHECK (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'advogado'::app_role) OR has_role(auth.uid(), 'administrativo'::app_role));
CREATE POLICY "Staff can update negociacoes" ON public.negociacoes FOR UPDATE USING (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'advogado'::app_role) OR has_role(auth.uid(), 'administrativo'::app_role));
CREATE POLICY "Admins can delete negociacoes" ON public.negociacoes FOR DELETE USING (has_role(auth.uid(), 'admin'::app_role));
CREATE TRIGGER update_negociacoes_updated_at BEFORE UPDATE ON public.negociacoes FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
