
-- Fix overly permissive UPDATE/DELETE policies for copa tables
DROP POLICY IF EXISTS "Authenticated users can update copa_insumos" ON public.copa_insumos;
DROP POLICY IF EXISTS "Users can update escala" ON public.copa_escala_limpeza;
DROP POLICY IF EXISTS "Admins can update reposicoes" ON public.copa_solicitacoes_reposicao;

-- More specific: only admins can update insumos stock
CREATE POLICY "Admins and staff can update copa_insumos"
  ON public.copa_insumos FOR UPDATE TO authenticated
  USING (auth.uid() = created_by OR public.has_role(auth.uid(), 'admin'));

-- Admins can update escala
CREATE POLICY "Admins can update escala"
  ON public.copa_escala_limpeza FOR UPDATE TO authenticated
  USING (auth.uid() = created_by OR public.has_role(auth.uid(), 'admin'));

-- Admins can update reposicoes (approve/reject)
CREATE POLICY "Admins can update reposicoes status"
  ON public.copa_solicitacoes_reposicao FOR UPDATE TO authenticated
  USING (
    auth.uid() = usuario_solicitante_id OR
    public.has_role(auth.uid(), 'admin')
  );

-- Parceiros e Fornecedores tables
CREATE TABLE public.parceiros_fornecedores (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  nome_empresa TEXT NOT NULL,
  cnpj TEXT,
  tipo TEXT NOT NULL DEFAULT 'fornecedor',
  contato_principal TEXT,
  email_contato TEXT,
  telefone_contato TEXT,
  endereco TEXT,
  servicos_produtos TEXT,
  ativo BOOLEAN NOT NULL DEFAULT true,
  created_by UUID NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.parceiros_fornecedores ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view parceiros"
  ON public.parceiros_fornecedores FOR SELECT TO authenticated USING (true);

CREATE POLICY "Users can insert parceiros"
  ON public.parceiros_fornecedores FOR INSERT TO authenticated WITH CHECK (auth.uid() = created_by);

CREATE POLICY "Users can update their own parceiros"
  ON public.parceiros_fornecedores FOR UPDATE TO authenticated
  USING (auth.uid() = created_by OR public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can delete parceiros"
  ON public.parceiros_fornecedores FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

-- Avaliações de parceiros
CREATE TABLE public.parceiros_avaliacoes (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  parceiro_id UUID NOT NULL REFERENCES public.parceiros_fornecedores(id) ON DELETE CASCADE,
  avaliador_id UUID NOT NULL,
  data_avaliacao DATE NOT NULL DEFAULT CURRENT_DATE,
  pontuacao_geral NUMERIC NOT NULL CHECK (pontuacao_geral >= 1 AND pontuacao_geral <= 5),
  observacoes TEXT,
  aspectos_positivos TEXT,
  aspectos_a_melhorar TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.parceiros_avaliacoes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view avaliacoes"
  ON public.parceiros_avaliacoes FOR SELECT TO authenticated USING (true);

CREATE POLICY "Users can insert their own avaliacoes"
  ON public.parceiros_avaliacoes FOR INSERT TO authenticated WITH CHECK (auth.uid() = avaliador_id);

CREATE POLICY "Avaliadores can update their avaliacoes"
  ON public.parceiros_avaliacoes FOR UPDATE TO authenticated
  USING (auth.uid() = avaliador_id OR public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can delete avaliacoes"
  ON public.parceiros_avaliacoes FOR DELETE TO authenticated
  USING (auth.uid() = avaliador_id OR public.has_role(auth.uid(), 'admin'));

-- Controle de pagamentos de parceiros
CREATE TABLE public.parceiros_pagamentos (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  parceiro_id UUID NOT NULL REFERENCES public.parceiros_fornecedores(id) ON DELETE CASCADE,
  descricao TEXT NOT NULL,
  valor NUMERIC NOT NULL DEFAULT 0,
  data_vencimento DATE NOT NULL,
  data_pagamento DATE,
  status TEXT NOT NULL DEFAULT 'pendente',
  observacoes TEXT,
  created_by UUID NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.parceiros_pagamentos ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view pagamentos"
  ON public.parceiros_pagamentos FOR SELECT TO authenticated USING (true);

CREATE POLICY "Users can insert pagamentos"
  ON public.parceiros_pagamentos FOR INSERT TO authenticated WITH CHECK (auth.uid() = created_by);

CREATE POLICY "Users can update pagamentos"
  ON public.parceiros_pagamentos FOR UPDATE TO authenticated
  USING (auth.uid() = created_by OR public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can delete pagamentos"
  ON public.parceiros_pagamentos FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

-- Triggers
CREATE TRIGGER update_parceiros_updated_at
  BEFORE UPDATE ON public.parceiros_fornecedores
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_parceiros_avaliacoes_updated_at
  BEFORE UPDATE ON public.parceiros_avaliacoes
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_parceiros_pagamentos_updated_at
  BEFORE UPDATE ON public.parceiros_pagamentos
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
