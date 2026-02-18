
-- Cartas e Notificações Extrajudiciais
CREATE TABLE IF NOT EXISTS public.cartas_notificacoes (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  created_by UUID NOT NULL,
  titulo TEXT NOT NULL,
  template_tipo TEXT NOT NULL DEFAULT 'notificacao_extrajudicial',
  destinatario_nome TEXT NOT NULL,
  destinatario_cpf_cnpj TEXT,
  destinatario_endereco TEXT,
  remetente_nome TEXT,
  processo_referencia TEXT,
  conteudo TEXT,
  status TEXT NOT NULL DEFAULT 'rascunho',
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.cartas_notificacoes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own cartas" ON public.cartas_notificacoes
  FOR SELECT USING (auth.uid() = created_by);
CREATE POLICY "Users can insert own cartas" ON public.cartas_notificacoes
  FOR INSERT WITH CHECK (auth.uid() = created_by);
CREATE POLICY "Users can update own cartas" ON public.cartas_notificacoes
  FOR UPDATE USING (auth.uid() = created_by);
CREATE POLICY "Users can delete own cartas" ON public.cartas_notificacoes
  FOR DELETE USING (auth.uid() = created_by);

-- Termos de Acordo e Transação
CREATE TABLE IF NOT EXISTS public.termos_acordo (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  created_by UUID NOT NULL,
  tipo_termo TEXT NOT NULL DEFAULT 'acordo',
  credor_nome TEXT NOT NULL,
  credor_cpf_cnpj TEXT,
  devedor_nome TEXT NOT NULL,
  devedor_cpf_cnpj TEXT,
  valor_principal NUMERIC NOT NULL DEFAULT 0,
  juros_percentual NUMERIC DEFAULT 0,
  juros_tipo TEXT DEFAULT 'personalizado',
  multa_valor NUMERIC DEFAULT 0,
  data_calculo DATE,
  valor_total NUMERIC DEFAULT 0,
  condicao_pagamento TEXT DEFAULT 'a_vista',
  num_parcelas INTEGER DEFAULT 1,
  valor_parcela NUMERIC DEFAULT 0,
  data_primeiro_vencimento DATE,
  clausulas_adicionais TEXT,
  status TEXT NOT NULL DEFAULT 'rascunho',
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.termos_acordo ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own termos" ON public.termos_acordo
  FOR SELECT USING (auth.uid() = created_by);
CREATE POLICY "Users can insert own termos" ON public.termos_acordo
  FOR INSERT WITH CHECK (auth.uid() = created_by);
CREATE POLICY "Users can update own termos" ON public.termos_acordo
  FOR UPDATE USING (auth.uid() = created_by);
CREATE POLICY "Users can delete own termos" ON public.termos_acordo
  FOR DELETE USING (auth.uid() = created_by);

-- Triggers for updated_at
CREATE TRIGGER update_cartas_notificacoes_updated_at
  BEFORE UPDATE ON public.cartas_notificacoes
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_termos_acordo_updated_at
  BEFORE UPDATE ON public.termos_acordo
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
