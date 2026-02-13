
-- Projetos
CREATE TABLE public.projetos (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  nome TEXT NOT NULL,
  descricao TEXT,
  responsavel_id UUID NOT NULL,
  data_inicio DATE DEFAULT CURRENT_DATE,
  data_fim_estimada DATE,
  status TEXT NOT NULL DEFAULT 'em_andamento',
  created_by UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.projetos ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Auth users can view projects" ON public.projetos FOR SELECT USING (auth.uid() IS NOT NULL);
CREATE POLICY "Staff can insert projects" ON public.projetos FOR INSERT WITH CHECK (
  has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'advogado'::app_role) OR has_role(auth.uid(), 'assistente_juridico'::app_role) OR has_role(auth.uid(), 'administrativo'::app_role)
);
CREATE POLICY "Staff can update projects" ON public.projetos FOR UPDATE USING (
  has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'advogado'::app_role) OR responsavel_id = auth.uid()
);
CREATE POLICY "Admins can delete projects" ON public.projetos FOR DELETE USING (has_role(auth.uid(), 'admin'::app_role));
CREATE TRIGGER update_projetos_updated_at BEFORE UPDATE ON public.projetos FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Tarefas de Projeto
CREATE TABLE public.projeto_tarefas (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  projeto_id UUID NOT NULL REFERENCES public.projetos(id) ON DELETE CASCADE,
  titulo TEXT NOT NULL,
  descricao TEXT,
  responsavel_id UUID NOT NULL,
  prazo DATE,
  prioridade TEXT NOT NULL DEFAULT 'media',
  status TEXT NOT NULL DEFAULT 'a_fazer',
  ordem INTEGER DEFAULT 0,
  data_inicio DATE,
  data_fim DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.projeto_tarefas ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Auth users can view project tasks" ON public.projeto_tarefas FOR SELECT USING (auth.uid() IS NOT NULL);
CREATE POLICY "Staff can insert project tasks" ON public.projeto_tarefas FOR INSERT WITH CHECK (
  has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'advogado'::app_role) OR has_role(auth.uid(), 'assistente_juridico'::app_role) OR has_role(auth.uid(), 'administrativo'::app_role)
);
CREATE POLICY "Staff can update project tasks" ON public.projeto_tarefas FOR UPDATE USING (
  has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'advogado'::app_role) OR responsavel_id = auth.uid()
);
CREATE POLICY "Admins can delete project tasks" ON public.projeto_tarefas FOR DELETE USING (has_role(auth.uid(), 'admin'::app_role) OR responsavel_id = auth.uid());
CREATE TRIGGER update_projeto_tarefas_updated_at BEFORE UPDATE ON public.projeto_tarefas FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Checklist de Tarefa
CREATE TABLE public.tarefa_checklist (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  tarefa_id UUID NOT NULL REFERENCES public.projeto_tarefas(id) ON DELETE CASCADE,
  texto TEXT NOT NULL,
  concluido BOOLEAN NOT NULL DEFAULT false,
  ordem INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.tarefa_checklist ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Auth users can view checklists" ON public.tarefa_checklist FOR SELECT USING (auth.uid() IS NOT NULL);
CREATE POLICY "Staff can insert checklists" ON public.tarefa_checklist FOR INSERT WITH CHECK (auth.uid() IS NOT NULL);
CREATE POLICY "Staff can update checklists" ON public.tarefa_checklist FOR UPDATE USING (auth.uid() IS NOT NULL);
CREATE POLICY "Staff can delete checklists" ON public.tarefa_checklist FOR DELETE USING (auth.uid() IS NOT NULL);

-- Dependências de Tarefa
CREATE TABLE public.tarefa_dependencias (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  tarefa_id UUID NOT NULL REFERENCES public.projeto_tarefas(id) ON DELETE CASCADE,
  depende_de_id UUID NOT NULL REFERENCES public.projeto_tarefas(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(tarefa_id, depende_de_id)
);

ALTER TABLE public.tarefa_dependencias ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Auth users can view dependencies" ON public.tarefa_dependencias FOR SELECT USING (auth.uid() IS NOT NULL);
CREATE POLICY "Staff can insert dependencies" ON public.tarefa_dependencias FOR INSERT WITH CHECK (auth.uid() IS NOT NULL);
CREATE POLICY "Staff can delete dependencies" ON public.tarefa_dependencias FOR DELETE USING (auth.uid() IS NOT NULL);

-- OKRs
CREATE TABLE public.okrs (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  objetivo TEXT NOT NULL,
  periodo TEXT NOT NULL DEFAULT 'trimestral',
  data_inicio DATE DEFAULT CURRENT_DATE,
  data_fim DATE,
  responsavel_id UUID NOT NULL,
  status TEXT NOT NULL DEFAULT 'em_andamento',
  created_by UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.okrs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Auth users can view OKRs" ON public.okrs FOR SELECT USING (auth.uid() IS NOT NULL);
CREATE POLICY "Admins can insert OKRs" ON public.okrs FOR INSERT WITH CHECK (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'advogado'::app_role));
CREATE POLICY "Admins can update OKRs" ON public.okrs FOR UPDATE USING (has_role(auth.uid(), 'admin'::app_role) OR responsavel_id = auth.uid());
CREATE POLICY "Admins can delete OKRs" ON public.okrs FOR DELETE USING (has_role(auth.uid(), 'admin'::app_role));
CREATE TRIGGER update_okrs_updated_at BEFORE UPDATE ON public.okrs FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Key Results
CREATE TABLE public.okr_key_results (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  okr_id UUID NOT NULL REFERENCES public.okrs(id) ON DELETE CASCADE,
  descricao TEXT NOT NULL,
  meta NUMERIC NOT NULL DEFAULT 100,
  progresso_atual NUMERIC NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.okr_key_results ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Auth users can view KRs" ON public.okr_key_results FOR SELECT USING (auth.uid() IS NOT NULL);
CREATE POLICY "Staff can insert KRs" ON public.okr_key_results FOR INSERT WITH CHECK (auth.uid() IS NOT NULL);
CREATE POLICY "Staff can update KRs" ON public.okr_key_results FOR UPDATE USING (auth.uid() IS NOT NULL);
CREATE POLICY "Staff can delete KRs" ON public.okr_key_results FOR DELETE USING (auth.uid() IS NOT NULL);
CREATE TRIGGER update_okr_key_results_updated_at BEFORE UPDATE ON public.okr_key_results FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
