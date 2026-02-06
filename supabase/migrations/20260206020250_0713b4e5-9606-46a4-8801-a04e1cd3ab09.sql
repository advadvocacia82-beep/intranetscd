
-- =============================================
-- MÓDULO JURÍDICO COMPLETO
-- =============================================

-- Enum para tipos de processo
CREATE TYPE public.tipo_processo AS ENUM (
  'civel', 'trabalhista', 'previdenciario', 'criminal', 
  'administrativo', 'tributario', 'familia', 'consumidor', 'outro'
);

-- Enum para fases processuais
CREATE TYPE public.fase_processual AS ENUM (
  'inicial', 'citacao', 'instrucao', 'julgamento', 
  'recurso', 'execucao', 'encerrado'
);

-- Enum para status do processo
CREATE TYPE public.status_processo AS ENUM (
  'em_andamento', 'suspenso', 'encerrado', 'arquivado'
);

-- Enum para resultado final
CREATE TYPE public.resultado_processo AS ENUM (
  'favoravel', 'desfavoravel', 'acordo', 'parcialmente_favoravel'
);

-- Enum para status de tarefa
CREATE TYPE public.status_tarefa AS ENUM (
  'pendente', 'em_andamento', 'concluida', 'cancelada'
);

-- Enum para prioridade
CREATE TYPE public.prioridade_tarefa AS ENUM (
  'baixa', 'normal', 'alta', 'urgente'
);

-- =============================================
-- TABELA: PROCESSOS
-- =============================================
CREATE TABLE public.processos (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  numero_processo TEXT NOT NULL,
  tipo tipo_processo NOT NULL DEFAULT 'civel',
  titulo TEXT NOT NULL,
  descricao TEXT,
  cliente_nome TEXT,
  advogado_responsavel_id UUID NOT NULL,
  fase fase_processual NOT NULL DEFAULT 'inicial',
  status status_processo NOT NULL DEFAULT 'em_andamento',
  resultado resultado_processo,
  tribunal TEXT,
  vara TEXT,
  comarca TEXT,
  valor_causa DECIMAL(15,2),
  data_distribuicao DATE,
  data_encerramento DATE,
  sgp_id TEXT,
  sgp_sincronizado BOOLEAN DEFAULT false,
  sgp_ultima_sincronizacao TIMESTAMPTZ,
  observacoes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.processos ENABLE ROW LEVEL SECURITY;

-- All authenticated users can view processes
CREATE POLICY "Authenticated users can view processes"
  ON public.processos FOR SELECT
  USING (auth.uid() IS NOT NULL);

-- Admins and advogados can insert
CREATE POLICY "Admins and advogados can insert processes"
  ON public.processos FOR INSERT
  WITH CHECK (
    has_role(auth.uid(), 'admin') OR 
    has_role(auth.uid(), 'advogado')
  );

-- Admins and the responsible advogado can update
CREATE POLICY "Admins and responsible can update processes"
  ON public.processos FOR UPDATE
  USING (
    has_role(auth.uid(), 'admin') OR 
    advogado_responsavel_id = auth.uid()
  );

-- Only admins can delete
CREATE POLICY "Admins can delete processes"
  ON public.processos FOR DELETE
  USING (has_role(auth.uid(), 'admin'));

-- Indexes
CREATE INDEX idx_processos_advogado ON public.processos(advogado_responsavel_id);
CREATE INDEX idx_processos_status ON public.processos(status);
CREATE INDEX idx_processos_tipo ON public.processos(tipo);
CREATE INDEX idx_processos_fase ON public.processos(fase);

-- Trigger for updated_at
CREATE TRIGGER update_processos_updated_at
  BEFORE UPDATE ON public.processos
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- =============================================
-- TABELA: TAREFAS PROCESSUAIS
-- =============================================
CREATE TABLE public.tarefas_processuais (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  processo_id UUID REFERENCES public.processos(id) ON DELETE CASCADE,
  titulo TEXT NOT NULL,
  descricao TEXT,
  responsavel_id UUID NOT NULL,
  status status_tarefa NOT NULL DEFAULT 'pendente',
  prioridade prioridade_tarefa NOT NULL DEFAULT 'normal',
  prazo DATE,
  data_conclusao TIMESTAMPTZ,
  tipo_tarefa TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.tarefas_processuais ENABLE ROW LEVEL SECURITY;

-- All authenticated users can view tasks
CREATE POLICY "Authenticated users can view tasks"
  ON public.tarefas_processuais FOR SELECT
  USING (auth.uid() IS NOT NULL);

-- Admins, advogados and assistentes can insert
CREATE POLICY "Staff can insert tasks"
  ON public.tarefas_processuais FOR INSERT
  WITH CHECK (
    has_role(auth.uid(), 'admin') OR 
    has_role(auth.uid(), 'advogado') OR
    has_role(auth.uid(), 'assistente_juridico')
  );

-- Admins and the responsible person can update
CREATE POLICY "Admins and responsible can update tasks"
  ON public.tarefas_processuais FOR UPDATE
  USING (
    has_role(auth.uid(), 'admin') OR 
    responsavel_id = auth.uid()
  );

-- Only admins can delete tasks
CREATE POLICY "Admins can delete tasks"
  ON public.tarefas_processuais FOR DELETE
  USING (has_role(auth.uid(), 'admin'));

-- Indexes
CREATE INDEX idx_tarefas_processo ON public.tarefas_processuais(processo_id);
CREATE INDEX idx_tarefas_responsavel ON public.tarefas_processuais(responsavel_id);
CREATE INDEX idx_tarefas_status ON public.tarefas_processuais(status);
CREATE INDEX idx_tarefas_prazo ON public.tarefas_processuais(prazo);
CREATE INDEX idx_tarefas_prioridade ON public.tarefas_processuais(prioridade);

CREATE TRIGGER update_tarefas_updated_at
  BEFORE UPDATE ON public.tarefas_processuais
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- =============================================
-- TABELA: PRAZOS PROCESSUAIS
-- =============================================
CREATE TABLE public.prazos_processuais (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  processo_id UUID REFERENCES public.processos(id) ON DELETE CASCADE,
  titulo TEXT NOT NULL,
  descricao TEXT,
  data_prazo DATE NOT NULL,
  tipo_prazo TEXT NOT NULL DEFAULT 'judicial',
  status TEXT NOT NULL DEFAULT 'pendente',
  responsavel_id UUID NOT NULL,
  notificado_7dias BOOLEAN DEFAULT false,
  notificado_3dias BOOLEAN DEFAULT false,
  notificado_vencido BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.prazos_processuais ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can view deadlines"
  ON public.prazos_processuais FOR SELECT
  USING (auth.uid() IS NOT NULL);

CREATE POLICY "Staff can insert deadlines"
  ON public.prazos_processuais FOR INSERT
  WITH CHECK (
    has_role(auth.uid(), 'admin') OR 
    has_role(auth.uid(), 'advogado') OR
    has_role(auth.uid(), 'assistente_juridico')
  );

CREATE POLICY "Admins and responsible can update deadlines"
  ON public.prazos_processuais FOR UPDATE
  USING (
    has_role(auth.uid(), 'admin') OR 
    responsavel_id = auth.uid()
  );

CREATE POLICY "Admins can delete deadlines"
  ON public.prazos_processuais FOR DELETE
  USING (has_role(auth.uid(), 'admin'));

CREATE INDEX idx_prazos_processo ON public.prazos_processuais(processo_id);
CREATE INDEX idx_prazos_data ON public.prazos_processuais(data_prazo);
CREATE INDEX idx_prazos_responsavel ON public.prazos_processuais(responsavel_id);

CREATE TRIGGER update_prazos_updated_at
  BEFORE UPDATE ON public.prazos_processuais
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- =============================================
-- TABELA: TEMPLATES DE TAREFAS
-- =============================================
CREATE TABLE public.task_templates (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  tipo_processo tipo_processo NOT NULL,
  titulo_tarefa TEXT NOT NULL,
  descricao_tarefa TEXT,
  tipo_tarefa TEXT,
  ordem INTEGER DEFAULT 0,
  prazo_dias INTEGER DEFAULT 7,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.task_templates ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can view templates"
  ON public.task_templates FOR SELECT
  USING (auth.uid() IS NOT NULL);

CREATE POLICY "Admins can insert templates"
  ON public.task_templates FOR INSERT
  WITH CHECK (has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can update templates"
  ON public.task_templates FOR UPDATE
  USING (has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can delete templates"
  ON public.task_templates FOR DELETE
  USING (has_role(auth.uid(), 'admin'));

-- =============================================
-- TABELA: CONFIGURAÇÃO SGP (ADVBOX)
-- =============================================
CREATE TABLE public.sgp_config (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  sgp_nome TEXT NOT NULL DEFAULT 'advbox',
  api_url TEXT,
  api_token TEXT,
  ativo BOOLEAN DEFAULT false,
  ultima_sincronizacao TIMESTAMPTZ,
  status_sincronizacao TEXT DEFAULT 'inativo',
  erro_mensagem TEXT,
  intervalo_sincronizacao INTEGER DEFAULT 360,
  created_by UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.sgp_config ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can view SGP config"
  ON public.sgp_config FOR SELECT
  USING (has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can insert SGP config"
  ON public.sgp_config FOR INSERT
  WITH CHECK (has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can update SGP config"
  ON public.sgp_config FOR UPDATE
  USING (has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can delete SGP config"
  ON public.sgp_config FOR DELETE
  USING (has_role(auth.uid(), 'admin'));

CREATE TRIGGER update_sgp_config_updated_at
  BEFORE UPDATE ON public.sgp_config
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- =============================================
-- SEED: TEMPLATES DE TAREFAS PADRÃO
-- =============================================
INSERT INTO public.task_templates (tipo_processo, titulo_tarefa, descricao_tarefa, tipo_tarefa, ordem, prazo_dias) VALUES
  ('civel', 'Análise Inicial do Caso', 'Analisar documentos e fatos apresentados pelo cliente', 'analise_inicial', 1, 3),
  ('civel', 'Elaboração de Petição Inicial', 'Redigir a petição inicial com base na análise', 'peticao', 2, 7),
  ('civel', 'Protocolo da Petição', 'Protocolar a petição no sistema do tribunal', 'diligencia', 3, 2),
  ('trabalhista', 'Análise Documental', 'Analisar CTPS, contracheques e documentos trabalhistas', 'analise_inicial', 1, 3),
  ('trabalhista', 'Cálculo de Verbas', 'Calcular verbas rescisórias e demais créditos', 'analise_inicial', 2, 5),
  ('trabalhista', 'Elaboração da Reclamação', 'Redigir a reclamação trabalhista', 'peticao', 3, 7),
  ('previdenciario', 'Análise de Benefício', 'Analisar tipo de benefício e requisitos', 'analise_inicial', 1, 3),
  ('previdenciario', 'Levantamento Documental', 'Reunir documentos médicos e previdenciários', 'diligencia', 2, 10),
  ('previdenciario', 'Requerimento Administrativo', 'Preparar e protocolar requerimento ao INSS', 'peticao', 3, 7),
  ('familia', 'Análise da Situação Familiar', 'Analisar contexto e documentos da família', 'analise_inicial', 1, 3),
  ('familia', 'Elaboração de Petição', 'Redigir petição conforme tipo de ação familiar', 'peticao', 2, 7),
  ('criminal', 'Análise do Inquérito', 'Analisar inquérito policial e provas', 'analise_inicial', 1, 2),
  ('criminal', 'Elaboração de Defesa', 'Preparar peça de defesa criminal', 'peticao', 2, 5);
