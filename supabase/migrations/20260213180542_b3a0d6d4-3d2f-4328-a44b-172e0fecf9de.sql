
-- Central de Integrações
CREATE TABLE public.integracoes (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  nome TEXT NOT NULL,
  tipo TEXT NOT NULL DEFAULT 'api', -- api, webhook, oauth
  descricao TEXT,
  status TEXT NOT NULL DEFAULT 'inativo', -- ativo, inativo, erro
  config JSONB DEFAULT '{}'::jsonb,
  ultima_sincronizacao TIMESTAMP WITH TIME ZONE,
  erro_mensagem TEXT,
  created_by UUID NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.integracoes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Auth users can view integracoes" ON public.integracoes FOR SELECT USING (auth.uid() IS NOT NULL);
CREATE POLICY "Admins can insert integracoes" ON public.integracoes FOR INSERT WITH CHECK (has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Admins can update integracoes" ON public.integracoes FOR UPDATE USING (has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Admins can delete integracoes" ON public.integracoes FOR DELETE USING (has_role(auth.uid(), 'admin'::app_role));

-- Logs de sincronização
CREATE TABLE public.integracao_logs (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  integracao_id UUID NOT NULL REFERENCES public.integracoes(id) ON DELETE CASCADE,
  tipo TEXT NOT NULL DEFAULT 'info', -- info, warning, error, success
  mensagem TEXT NOT NULL,
  detalhes JSONB,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.integracao_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Auth users can view integracao_logs" ON public.integracao_logs FOR SELECT USING (auth.uid() IS NOT NULL);
CREATE POLICY "System can insert integracao_logs" ON public.integracao_logs FOR INSERT WITH CHECK (auth.uid() IS NOT NULL);

-- Redes Sociais - Contas
CREATE TABLE public.social_contas (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  plataforma TEXT NOT NULL, -- facebook, linkedin, instagram
  nome_conta TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'conectado',
  config JSONB DEFAULT '{}'::jsonb,
  created_by UUID NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.social_contas ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Auth users can view social_contas" ON public.social_contas FOR SELECT USING (auth.uid() IS NOT NULL);
CREATE POLICY "Admins can manage social_contas" ON public.social_contas FOR ALL USING (has_role(auth.uid(), 'admin'::app_role));

-- Redes Sociais - Posts
CREATE TABLE public.social_posts (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  conta_id UUID REFERENCES public.social_contas(id) ON DELETE SET NULL,
  conteudo TEXT NOT NULL,
  midia_url TEXT,
  data_agendamento TIMESTAMP WITH TIME ZONE,
  status TEXT NOT NULL DEFAULT 'rascunho', -- rascunho, agendado, publicado, erro
  created_by UUID NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.social_posts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Auth users can view social_posts" ON public.social_posts FOR SELECT USING (auth.uid() IS NOT NULL);
CREATE POLICY "Staff can insert social_posts" ON public.social_posts FOR INSERT WITH CHECK (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'advogado'::app_role) OR has_role(auth.uid(), 'administrativo'::app_role));
CREATE POLICY "Staff can update social_posts" ON public.social_posts FOR UPDATE USING (has_role(auth.uid(), 'admin'::app_role) OR created_by = auth.uid());
CREATE POLICY "Admins can delete social_posts" ON public.social_posts FOR DELETE USING (has_role(auth.uid(), 'admin'::app_role));

-- Redes Sociais - Menções
CREATE TABLE public.social_mencoes (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  plataforma TEXT NOT NULL,
  autor TEXT NOT NULL,
  conteudo TEXT NOT NULL,
  url TEXT,
  data_mencao TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  status TEXT NOT NULL DEFAULT 'nova', -- nova, lida, convertida
  lead_convertido BOOLEAN DEFAULT false,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.social_mencoes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Auth users can view social_mencoes" ON public.social_mencoes FOR SELECT USING (auth.uid() IS NOT NULL);
CREATE POLICY "System can insert social_mencoes" ON public.social_mencoes FOR INSERT WITH CHECK (auth.uid() IS NOT NULL);
CREATE POLICY "Staff can update social_mencoes" ON public.social_mencoes FOR UPDATE USING (auth.uid() IS NOT NULL);

-- E-mail Marketing - Segmentos
CREATE TABLE public.email_segmentos (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  nome TEXT NOT NULL,
  criterios JSONB DEFAULT '{}'::jsonb,
  total_contatos INTEGER DEFAULT 0,
  created_by UUID NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.email_segmentos ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Auth users can view email_segmentos" ON public.email_segmentos FOR SELECT USING (auth.uid() IS NOT NULL);
CREATE POLICY "Staff can manage email_segmentos" ON public.email_segmentos FOR ALL USING (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'administrativo'::app_role));

-- E-mail Marketing - Campanhas
CREATE TABLE public.email_campanhas (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  nome TEXT NOT NULL,
  assunto TEXT NOT NULL,
  conteudo_html TEXT,
  segmento_id UUID REFERENCES public.email_segmentos(id) ON DELETE SET NULL,
  data_agendamento TIMESTAMP WITH TIME ZONE,
  status TEXT NOT NULL DEFAULT 'rascunho', -- rascunho, agendada, enviada, cancelada
  metricas JSONB DEFAULT '{"enviados":0,"abertos":0,"cliques":0,"bounces":0}'::jsonb,
  created_by UUID NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.email_campanhas ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Auth users can view email_campanhas" ON public.email_campanhas FOR SELECT USING (auth.uid() IS NOT NULL);
CREATE POLICY "Staff can insert email_campanhas" ON public.email_campanhas FOR INSERT WITH CHECK (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'administrativo'::app_role));
CREATE POLICY "Staff can update email_campanhas" ON public.email_campanhas FOR UPDATE USING (has_role(auth.uid(), 'admin'::app_role) OR created_by = auth.uid());
CREATE POLICY "Admins can delete email_campanhas" ON public.email_campanhas FOR DELETE USING (has_role(auth.uid(), 'admin'::app_role));

-- Assinatura Eletrônica - Solicitações
CREATE TABLE public.assinatura_solicitacoes (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  documento_nome TEXT NOT NULL,
  documento_url TEXT NOT NULL,
  signatarios JSONB NOT NULL DEFAULT '[]'::jsonb, -- [{nome, email, status, assinado_em}]
  status TEXT NOT NULL DEFAULT 'enviado', -- enviado, visualizado, parcialmente_assinado, assinado, recusado, expirado
  documento_assinado_url TEXT,
  data_expiracao TIMESTAMP WITH TIME ZONE,
  created_by UUID NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.assinatura_solicitacoes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Auth users can view assinatura_solicitacoes" ON public.assinatura_solicitacoes FOR SELECT USING (auth.uid() IS NOT NULL);
CREATE POLICY "Staff can insert assinatura_solicitacoes" ON public.assinatura_solicitacoes FOR INSERT WITH CHECK (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'advogado'::app_role));
CREATE POLICY "Staff can update assinatura_solicitacoes" ON public.assinatura_solicitacoes FOR UPDATE USING (has_role(auth.uid(), 'admin'::app_role) OR created_by = auth.uid());
CREATE POLICY "Admins can delete assinatura_solicitacoes" ON public.assinatura_solicitacoes FOR DELETE USING (has_role(auth.uid(), 'admin'::app_role));

-- Triggers for updated_at
CREATE TRIGGER update_integracoes_updated_at BEFORE UPDATE ON public.integracoes FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER update_social_contas_updated_at BEFORE UPDATE ON public.social_contas FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER update_social_posts_updated_at BEFORE UPDATE ON public.social_posts FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER update_email_segmentos_updated_at BEFORE UPDATE ON public.email_segmentos FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER update_email_campanhas_updated_at BEFORE UPDATE ON public.email_campanhas FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER update_assinatura_solicitacoes_updated_at BEFORE UPDATE ON public.assinatura_solicitacoes FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
