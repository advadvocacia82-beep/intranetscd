
-- Create leads table
CREATE TABLE public.crm_leads (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  nome TEXT NOT NULL,
  email TEXT,
  telefone TEXT,
  origem TEXT NOT NULL DEFAULT 'manual',
  status TEXT NOT NULL DEFAULT 'novo',
  pontuacao INTEGER NOT NULL DEFAULT 0,
  responsavel_id UUID,
  observacoes TEXT,
  created_by UUID NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.crm_leads ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view all leads" ON public.crm_leads FOR SELECT USING (true);
CREATE POLICY "Users can create leads" ON public.crm_leads FOR INSERT WITH CHECK (auth.uid() = created_by);
CREATE POLICY "Users can update leads" ON public.crm_leads FOR UPDATE USING (auth.uid() IS NOT NULL);
CREATE POLICY "Users can delete leads" ON public.crm_leads FOR DELETE USING (auth.uid() IS NOT NULL);

CREATE TRIGGER update_crm_leads_updated_at
  BEFORE UPDATE ON public.crm_leads
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- Create lead interactions table
CREATE TABLE public.crm_lead_interacoes (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  lead_id UUID NOT NULL REFERENCES public.crm_leads(id) ON DELETE CASCADE,
  tipo TEXT NOT NULL DEFAULT 'nota',
  descricao TEXT NOT NULL,
  responsavel_id UUID NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.crm_lead_interacoes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view lead interactions" ON public.crm_lead_interacoes FOR SELECT USING (true);
CREATE POLICY "Users can create lead interactions" ON public.crm_lead_interacoes FOR INSERT WITH CHECK (auth.uid() = responsavel_id);
CREATE POLICY "Users can delete lead interactions" ON public.crm_lead_interacoes FOR DELETE USING (auth.uid() IS NOT NULL);

-- Create productivity logs table
CREATE TABLE public.produtividade_logs (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  tipo_atividade TEXT NOT NULL DEFAULT 'tarefa',
  descricao TEXT,
  horas NUMERIC(5,2) NOT NULL DEFAULT 0,
  data DATE NOT NULL DEFAULT CURRENT_DATE,
  projeto_id UUID REFERENCES public.projetos(id) ON DELETE SET NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.produtividade_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view all productivity logs" ON public.produtividade_logs FOR SELECT USING (true);
CREATE POLICY "Users can create own logs" ON public.produtividade_logs FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own logs" ON public.produtividade_logs FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users can delete own logs" ON public.produtividade_logs FOR DELETE USING (auth.uid() = user_id);

-- Create benchmarks table
CREATE TABLE public.produtividade_metas (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  tipo TEXT NOT NULL DEFAULT 'horas_semana',
  meta_valor NUMERIC(10,2) NOT NULL DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.produtividade_metas ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view all goals" ON public.produtividade_metas FOR SELECT USING (true);
CREATE POLICY "Users can manage own goals" ON public.produtividade_metas FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own goals" ON public.produtividade_metas FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users can delete own goals" ON public.produtividade_metas FOR DELETE USING (auth.uid() = user_id);

CREATE TRIGGER update_produtividade_metas_updated_at
  BEFORE UPDATE ON public.produtividade_metas
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();
