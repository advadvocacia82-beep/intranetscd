
-- Ciclos de avaliação
CREATE TABLE public.avaliacao_ciclos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nome TEXT NOT NULL,
  descricao TEXT,
  periodo_inicio DATE NOT NULL,
  periodo_fim DATE NOT NULL,
  prazo_autoavaliacao DATE,
  prazo_gestor DATE,
  prazo_feedback360 DATE,
  modelo TEXT NOT NULL DEFAULT 'padrao_competencias',
  status TEXT NOT NULL DEFAULT 'rascunho',
  instrucoes TEXT,
  created_by UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.avaliacao_ciclos ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can view cycles" ON public.avaliacao_ciclos FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admins can insert cycles" ON public.avaliacao_ciclos FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins can update cycles" ON public.avaliacao_ciclos FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins can delete cycles" ON public.avaliacao_ciclos FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'admin'));

CREATE TRIGGER update_avaliacao_ciclos_updated_at BEFORE UPDATE ON public.avaliacao_ciclos FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Participantes do ciclo
CREATE TABLE public.avaliacao_participantes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ciclo_id UUID NOT NULL REFERENCES public.avaliacao_ciclos(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  papel TEXT NOT NULL DEFAULT 'avaliado',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.avaliacao_participantes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated can view participants" ON public.avaliacao_participantes FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admins can manage participants" ON public.avaliacao_participantes FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins can delete participants" ON public.avaliacao_participantes FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'admin'));

-- Avaliações individuais
CREATE TABLE public.avaliacoes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ciclo_id UUID NOT NULL REFERENCES public.avaliacao_ciclos(id) ON DELETE CASCADE,
  avaliado_id UUID NOT NULL,
  avaliador_id UUID NOT NULL,
  tipo TEXT NOT NULL DEFAULT 'autoavaliacao',
  status TEXT NOT NULL DEFAULT 'pendente',
  respostas JSONB DEFAULT '[]'::jsonb,
  pontuacao_geral NUMERIC,
  comentario_geral TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.avaliacoes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own evaluations" ON public.avaliacoes FOR SELECT TO authenticated
  USING (avaliado_id = auth.uid() OR avaliador_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Evaluators can insert" ON public.avaliacoes FOR INSERT TO authenticated
  WITH CHECK (avaliador_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Evaluators can update own" ON public.avaliacoes FOR UPDATE TO authenticated
  USING (avaliador_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins can delete evaluations" ON public.avaliacoes FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

CREATE TRIGGER update_avaliacoes_updated_at BEFORE UPDATE ON public.avaliacoes FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- PDI (Plano de Desenvolvimento Individual)
CREATE TABLE public.avaliacao_pdis (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  avaliacao_id UUID NOT NULL REFERENCES public.avaliacoes(id) ON DELETE CASCADE,
  area_melhoria TEXT NOT NULL,
  acao_sugerida TEXT NOT NULL,
  prazo DATE,
  recursos TEXT,
  status TEXT NOT NULL DEFAULT 'pendente',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.avaliacao_pdis ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own PDIs" ON public.avaliacao_pdis FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.avaliacoes a WHERE a.id = avaliacao_id AND (a.avaliado_id = auth.uid() OR a.avaliador_id = auth.uid() OR public.has_role(auth.uid(), 'admin'))));
CREATE POLICY "Evaluators can insert PDIs" ON public.avaliacao_pdis FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM public.avaliacoes a WHERE a.id = avaliacao_id AND (a.avaliador_id = auth.uid() OR public.has_role(auth.uid(), 'admin'))));
CREATE POLICY "Evaluators can update PDIs" ON public.avaliacao_pdis FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.avaliacoes a WHERE a.id = avaliacao_id AND (a.avaliador_id = auth.uid() OR public.has_role(auth.uid(), 'admin'))));
CREATE POLICY "Admins can delete PDIs" ON public.avaliacao_pdis FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

CREATE TRIGGER update_avaliacao_pdis_updated_at BEFORE UPDATE ON public.avaliacao_pdis FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
