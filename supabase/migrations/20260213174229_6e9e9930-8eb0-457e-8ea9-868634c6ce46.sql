
-- T&D: Cursos
CREATE TABLE public.rh_cursos (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  titulo TEXT NOT NULL,
  descricao TEXT,
  instrutor TEXT,
  duracao_horas INTEGER DEFAULT 0,
  area TEXT DEFAULT 'geral',
  material_url TEXT,
  status TEXT NOT NULL DEFAULT 'ativo',
  created_by UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.rh_cursos ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Auth users can view cursos" ON public.rh_cursos FOR SELECT USING (auth.uid() IS NOT NULL);
CREATE POLICY "Staff can insert cursos" ON public.rh_cursos FOR INSERT WITH CHECK (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'administrativo'::app_role));
CREATE POLICY "Staff can update cursos" ON public.rh_cursos FOR UPDATE USING (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'administrativo'::app_role));
CREATE POLICY "Admins can delete cursos" ON public.rh_cursos FOR DELETE USING (has_role(auth.uid(), 'admin'::app_role));
CREATE TRIGGER update_rh_cursos_updated_at BEFORE UPDATE ON public.rh_cursos FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- T&D: Módulos do curso
CREATE TABLE public.rh_curso_modulos (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  curso_id UUID NOT NULL REFERENCES public.rh_cursos(id) ON DELETE CASCADE,
  titulo TEXT NOT NULL,
  descricao TEXT,
  ordem INTEGER DEFAULT 0,
  duracao_minutos INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.rh_curso_modulos ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Auth users can view curso_modulos" ON public.rh_curso_modulos FOR SELECT USING (auth.uid() IS NOT NULL);
CREATE POLICY "Staff can manage curso_modulos" ON public.rh_curso_modulos FOR ALL USING (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'administrativo'::app_role));

-- T&D: Trilhas de aprendizado
CREATE TABLE public.rh_trilhas (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  nome TEXT NOT NULL,
  descricao TEXT,
  departamento_id UUID REFERENCES public.rh_departamentos(id),
  status TEXT NOT NULL DEFAULT 'ativa',
  created_by UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.rh_trilhas ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Auth users can view trilhas" ON public.rh_trilhas FOR SELECT USING (auth.uid() IS NOT NULL);
CREATE POLICY "Staff can insert trilhas" ON public.rh_trilhas FOR INSERT WITH CHECK (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'administrativo'::app_role));
CREATE POLICY "Staff can update trilhas" ON public.rh_trilhas FOR UPDATE USING (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'administrativo'::app_role));
CREATE POLICY "Admins can delete trilhas" ON public.rh_trilhas FOR DELETE USING (has_role(auth.uid(), 'admin'::app_role));
CREATE TRIGGER update_rh_trilhas_updated_at BEFORE UPDATE ON public.rh_trilhas FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- T&D: Cursos na trilha
CREATE TABLE public.rh_trilha_cursos (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  trilha_id UUID NOT NULL REFERENCES public.rh_trilhas(id) ON DELETE CASCADE,
  curso_id UUID NOT NULL REFERENCES public.rh_cursos(id) ON DELETE CASCADE,
  ordem INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.rh_trilha_cursos ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Auth users can view trilha_cursos" ON public.rh_trilha_cursos FOR SELECT USING (auth.uid() IS NOT NULL);
CREATE POLICY "Staff can manage trilha_cursos" ON public.rh_trilha_cursos FOR ALL USING (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'administrativo'::app_role));

-- T&D: Inscrições em cursos
CREATE TABLE public.rh_inscricoes (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  curso_id UUID NOT NULL REFERENCES public.rh_cursos(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'em_andamento',
  progresso INTEGER NOT NULL DEFAULT 0,
  data_conclusao TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(user_id, curso_id)
);
ALTER TABLE public.rh_inscricoes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can view own inscricoes" ON public.rh_inscricoes FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Admins can view all inscricoes" ON public.rh_inscricoes FOR SELECT USING (has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Users can insert own inscricoes" ON public.rh_inscricoes FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own inscricoes" ON public.rh_inscricoes FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Admins can manage all inscricoes" ON public.rh_inscricoes FOR ALL USING (has_role(auth.uid(), 'admin'::app_role));
CREATE TRIGGER update_rh_inscricoes_updated_at BEFORE UPDATE ON public.rh_inscricoes FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- T&D: Módulos concluídos
CREATE TABLE public.rh_modulos_concluidos (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  modulo_id UUID NOT NULL REFERENCES public.rh_curso_modulos(id) ON DELETE CASCADE,
  concluido_em TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(user_id, modulo_id)
);
ALTER TABLE public.rh_modulos_concluidos ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can view own modulos_concluidos" ON public.rh_modulos_concluidos FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own modulos_concluidos" ON public.rh_modulos_concluidos FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Admins can view all modulos_concluidos" ON public.rh_modulos_concluidos FOR SELECT USING (has_role(auth.uid(), 'admin'::app_role));

-- T&D: Certificações
CREATE TABLE public.rh_certificacoes (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  curso_id UUID REFERENCES public.rh_cursos(id),
  nome TEXT NOT NULL,
  tipo TEXT NOT NULL DEFAULT 'interna',
  data_emissao DATE NOT NULL DEFAULT CURRENT_DATE,
  data_validade DATE,
  url_certificado TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.rh_certificacoes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can view own certificacoes" ON public.rh_certificacoes FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Admins can view all certificacoes" ON public.rh_certificacoes FOR SELECT USING (has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Users can insert own certificacoes" ON public.rh_certificacoes FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Admins can manage certificacoes" ON public.rh_certificacoes FOR ALL USING (has_role(auth.uid(), 'admin'::app_role));

-- Mensagens de aniversário
CREATE TABLE public.rh_aniversario_mensagens (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  remetente_id UUID NOT NULL,
  destinatario_id UUID NOT NULL,
  mensagem TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.rh_aniversario_mensagens ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Auth users can view aniversario_mensagens" ON public.rh_aniversario_mensagens FOR SELECT USING (auth.uid() IS NOT NULL);
CREATE POLICY "Auth users can insert aniversario_mensagens" ON public.rh_aniversario_mensagens FOR INSERT WITH CHECK (auth.uid() = remetente_id);
