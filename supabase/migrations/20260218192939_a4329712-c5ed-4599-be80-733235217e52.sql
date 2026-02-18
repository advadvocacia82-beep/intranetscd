
-- Copa/Cozinha tables
CREATE TABLE public.copa_insumos (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  nome TEXT NOT NULL,
  unidade_medida TEXT NOT NULL DEFAULT 'unidade',
  quantidade_estoque NUMERIC NOT NULL DEFAULT 0,
  quantidade_minima NUMERIC NOT NULL DEFAULT 0,
  localizacao TEXT,
  ativo BOOLEAN NOT NULL DEFAULT true,
  created_by UUID NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.copa_insumos ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can view copa_insumos"
  ON public.copa_insumos FOR SELECT TO authenticated USING (true);

CREATE POLICY "Authenticated users can insert copa_insumos"
  ON public.copa_insumos FOR INSERT TO authenticated WITH CHECK (auth.uid() = created_by);

CREATE POLICY "Authenticated users can update copa_insumos"
  ON public.copa_insumos FOR UPDATE TO authenticated USING (true);

CREATE POLICY "Admins can delete copa_insumos"
  ON public.copa_insumos FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'admin'));

-- Solicitações de reposição
CREATE TABLE public.copa_solicitacoes_reposicao (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  insumo_id UUID NOT NULL REFERENCES public.copa_insumos(id) ON DELETE CASCADE,
  quantidade_solicitada NUMERIC NOT NULL,
  status TEXT NOT NULL DEFAULT 'pendente',
  observacoes TEXT,
  usuario_solicitante_id UUID NOT NULL,
  data_aprovacao TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.copa_solicitacoes_reposicao ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view all reposicoes"
  ON public.copa_solicitacoes_reposicao FOR SELECT TO authenticated USING (true);

CREATE POLICY "Users can insert their own reposicoes"
  ON public.copa_solicitacoes_reposicao FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = usuario_solicitante_id);

CREATE POLICY "Admins can update reposicoes"
  ON public.copa_solicitacoes_reposicao FOR UPDATE TO authenticated USING (true);

CREATE POLICY "Admins can delete reposicoes"
  ON public.copa_solicitacoes_reposicao FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

-- Escala de limpeza
CREATE TABLE public.copa_escala_limpeza (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  data DATE NOT NULL,
  responsavel_id UUID NOT NULL,
  turno TEXT NOT NULL DEFAULT 'integral',
  observacoes TEXT,
  concluida BOOLEAN NOT NULL DEFAULT false,
  data_conclusao TIMESTAMP WITH TIME ZONE,
  created_by UUID NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.copa_escala_limpeza ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view escala"
  ON public.copa_escala_limpeza FOR SELECT TO authenticated USING (true);

CREATE POLICY "Users can insert escala"
  ON public.copa_escala_limpeza FOR INSERT TO authenticated WITH CHECK (auth.uid() = created_by);

CREATE POLICY "Users can update escala"
  ON public.copa_escala_limpeza FOR UPDATE TO authenticated USING (true);

CREATE POLICY "Admins can delete escala"
  ON public.copa_escala_limpeza FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

-- Triggers
CREATE TRIGGER update_copa_insumos_updated_at
  BEFORE UPDATE ON public.copa_insumos
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_copa_solicitacoes_updated_at
  BEFORE UPDATE ON public.copa_solicitacoes_reposicao
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_copa_escala_updated_at
  BEFORE UPDATE ON public.copa_escala_limpeza
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
