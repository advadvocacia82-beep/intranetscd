
-- Departamentos
CREATE TABLE public.rh_departamentos (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  nome TEXT NOT NULL,
  descricao TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.rh_departamentos ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Auth users can view departamentos" ON public.rh_departamentos FOR SELECT USING (auth.uid() IS NOT NULL);
CREATE POLICY "Admins can manage departamentos" ON public.rh_departamentos FOR ALL USING (has_role(auth.uid(), 'admin'::app_role));

-- Colaboradores
CREATE TABLE public.rh_colaboradores (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID,
  nome TEXT NOT NULL,
  cpf TEXT,
  rg TEXT,
  data_nascimento DATE,
  telefone TEXT,
  email_corporativo TEXT,
  email_pessoal TEXT,
  endereco TEXT,
  cargo TEXT NOT NULL,
  departamento_id UUID REFERENCES public.rh_departamentos(id),
  gerente_id UUID REFERENCES public.rh_colaboradores(id),
  data_admissao DATE,
  tipo_contrato TEXT DEFAULT 'clt',
  salario NUMERIC,
  status TEXT NOT NULL DEFAULT 'ativo' CHECK (status IN ('ativo','inativo','ferias','afastado')),
  dados_bancarios TEXT,
  created_by UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.rh_colaboradores ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Auth users can view colaboradores" ON public.rh_colaboradores FOR SELECT USING (auth.uid() IS NOT NULL);
CREATE POLICY "Staff can insert colaboradores" ON public.rh_colaboradores FOR INSERT WITH CHECK (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'administrativo'::app_role));
CREATE POLICY "Staff can update colaboradores" ON public.rh_colaboradores FOR UPDATE USING (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'administrativo'::app_role));
CREATE POLICY "Admins can delete colaboradores" ON public.rh_colaboradores FOR DELETE USING (has_role(auth.uid(), 'admin'::app_role));
CREATE TRIGGER update_rh_colaboradores_updated_at BEFORE UPDATE ON public.rh_colaboradores FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Vagas
CREATE TABLE public.rh_vagas (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  titulo TEXT NOT NULL,
  descricao TEXT,
  requisitos TEXT,
  responsabilidades TEXT,
  departamento_id UUID REFERENCES public.rh_departamentos(id),
  tipo_contrato TEXT DEFAULT 'clt',
  faixa_salarial TEXT,
  data_limite DATE,
  status TEXT NOT NULL DEFAULT 'rascunho' CHECK (status IN ('rascunho','aberta','fechada','arquivada')),
  perguntas_customizadas JSONB DEFAULT '[]',
  created_by UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.rh_vagas ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Auth users can view vagas" ON public.rh_vagas FOR SELECT USING (auth.uid() IS NOT NULL);
CREATE POLICY "Staff can insert vagas" ON public.rh_vagas FOR INSERT WITH CHECK (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'administrativo'::app_role));
CREATE POLICY "Staff can update vagas" ON public.rh_vagas FOR UPDATE USING (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'administrativo'::app_role));
CREATE POLICY "Admins can delete vagas" ON public.rh_vagas FOR DELETE USING (has_role(auth.uid(), 'admin'::app_role));
CREATE TRIGGER update_rh_vagas_updated_at BEFORE UPDATE ON public.rh_vagas FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Candidatos
CREATE TABLE public.rh_candidatos (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  nome TEXT NOT NULL,
  email TEXT,
  telefone TEXT,
  linkedin TEXT,
  curriculo_url TEXT,
  foto_url TEXT,
  habilidades TEXT[],
  observacoes TEXT,
  banco_talentos BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.rh_candidatos ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Auth users can view candidatos" ON public.rh_candidatos FOR SELECT USING (auth.uid() IS NOT NULL);
CREATE POLICY "Staff can insert candidatos" ON public.rh_candidatos FOR INSERT WITH CHECK (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'administrativo'::app_role));
CREATE POLICY "Staff can update candidatos" ON public.rh_candidatos FOR UPDATE USING (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'administrativo'::app_role));
CREATE POLICY "Admins can delete candidatos" ON public.rh_candidatos FOR DELETE USING (has_role(auth.uid(), 'admin'::app_role));
CREATE TRIGGER update_rh_candidatos_updated_at BEFORE UPDATE ON public.rh_candidatos FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Aplicações de Candidatos a Vagas
CREATE TABLE public.rh_aplicacoes (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  candidato_id UUID NOT NULL REFERENCES public.rh_candidatos(id) ON DELETE CASCADE,
  vaga_id UUID NOT NULL REFERENCES public.rh_vagas(id) ON DELETE CASCADE,
  etapa TEXT NOT NULL DEFAULT 'recebido' CHECK (etapa IN ('recebido','analise','entrevista_rh','entrevista_tecnica','oferta','contratado','rejeitado')),
  avaliacao INTEGER CHECK (avaliacao >= 0 AND avaliacao <= 5),
  feedback TEXT,
  respostas_customizadas JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.rh_aplicacoes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Auth users can view aplicacoes" ON public.rh_aplicacoes FOR SELECT USING (auth.uid() IS NOT NULL);
CREATE POLICY "Staff can insert aplicacoes" ON public.rh_aplicacoes FOR INSERT WITH CHECK (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'administrativo'::app_role));
CREATE POLICY "Staff can update aplicacoes" ON public.rh_aplicacoes FOR UPDATE USING (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'administrativo'::app_role));
CREATE POLICY "Admins can delete aplicacoes" ON public.rh_aplicacoes FOR DELETE USING (has_role(auth.uid(), 'admin'::app_role));
CREATE TRIGGER update_rh_aplicacoes_updated_at BEFORE UPDATE ON public.rh_aplicacoes FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Onboarding Templates
CREATE TABLE public.rh_onboarding_templates (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  nome TEXT NOT NULL,
  cargo TEXT,
  departamento_id UUID REFERENCES public.rh_departamentos(id),
  created_by UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.rh_onboarding_templates ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Auth users can view onb templates" ON public.rh_onboarding_templates FOR SELECT USING (auth.uid() IS NOT NULL);
CREATE POLICY "Admins can manage onb templates" ON public.rh_onboarding_templates FOR ALL USING (has_role(auth.uid(), 'admin'::app_role));

CREATE TABLE public.rh_onboarding_template_itens (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  template_id UUID NOT NULL REFERENCES public.rh_onboarding_templates(id) ON DELETE CASCADE,
  titulo TEXT NOT NULL,
  descricao TEXT,
  responsavel_padrao TEXT,
  prazo_dias INTEGER DEFAULT 7,
  ordem INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.rh_onboarding_template_itens ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Auth users can view onb template itens" ON public.rh_onboarding_template_itens FOR SELECT USING (auth.uid() IS NOT NULL);
CREATE POLICY "Admins can manage onb template itens" ON public.rh_onboarding_template_itens FOR ALL USING (has_role(auth.uid(), 'admin'::app_role));

-- Onboarding Processos
CREATE TABLE public.rh_onboardings (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  colaborador_id UUID NOT NULL REFERENCES public.rh_colaboradores(id) ON DELETE CASCADE,
  template_id UUID REFERENCES public.rh_onboarding_templates(id),
  gerente_id UUID,
  data_inicio DATE NOT NULL DEFAULT CURRENT_DATE,
  status TEXT NOT NULL DEFAULT 'ativo' CHECK (status IN ('ativo','concluido','cancelado')),
  created_by UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.rh_onboardings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Auth users can view onboardings" ON public.rh_onboardings FOR SELECT USING (auth.uid() IS NOT NULL);
CREATE POLICY "Staff can insert onboardings" ON public.rh_onboardings FOR INSERT WITH CHECK (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'administrativo'::app_role));
CREATE POLICY "Staff can update onboardings" ON public.rh_onboardings FOR UPDATE USING (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'administrativo'::app_role));
CREATE POLICY "Admins can delete onboardings" ON public.rh_onboardings FOR DELETE USING (has_role(auth.uid(), 'admin'::app_role));
CREATE TRIGGER update_rh_onboardings_updated_at BEFORE UPDATE ON public.rh_onboardings FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Onboarding Tarefas
CREATE TABLE public.rh_onboarding_tarefas (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  onboarding_id UUID NOT NULL REFERENCES public.rh_onboardings(id) ON DELETE CASCADE,
  titulo TEXT NOT NULL,
  descricao TEXT,
  responsavel_id UUID,
  prazo DATE,
  status TEXT NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente','em_andamento','concluida')),
  ordem INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.rh_onboarding_tarefas ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Auth users can view onb tarefas" ON public.rh_onboarding_tarefas FOR SELECT USING (auth.uid() IS NOT NULL);
CREATE POLICY "Staff can insert onb tarefas" ON public.rh_onboarding_tarefas FOR INSERT WITH CHECK (auth.uid() IS NOT NULL);
CREATE POLICY "Staff can update onb tarefas" ON public.rh_onboarding_tarefas FOR UPDATE USING (auth.uid() IS NOT NULL);
CREATE POLICY "Admins can delete onb tarefas" ON public.rh_onboarding_tarefas FOR DELETE USING (has_role(auth.uid(), 'admin'::app_role));
CREATE TRIGGER update_rh_onboarding_tarefas_updated_at BEFORE UPDATE ON public.rh_onboarding_tarefas FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
