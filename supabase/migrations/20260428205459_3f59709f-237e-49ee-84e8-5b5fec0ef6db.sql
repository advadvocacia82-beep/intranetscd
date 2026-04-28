-- ============================================
-- FASE 3: AGENTES DE IA
-- ============================================

CREATE TABLE public.intranet_agents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  description TEXT,
  icon TEXT DEFAULT 'Bot',
  color TEXT DEFAULT '#3b82f6',
  system_prompt TEXT NOT NULL,
  model TEXT NOT NULL DEFAULT 'google/gemini-2.5-flash',
  temperature NUMERIC(3,2) DEFAULT 0.7,
  is_active BOOLEAN NOT NULL DEFAULT true,
  is_public BOOLEAN NOT NULL DEFAULT true,
  owner_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  category TEXT DEFAULT 'geral',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.intranet_agents ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can view active public agents"
ON public.intranet_agents FOR SELECT TO authenticated
USING (
  (is_public = true AND is_active = true)
  OR owner_id = auth.uid()
  OR public.has_role(auth.uid(), 'admin')
);

CREATE POLICY "Users can create their own agents"
ON public.intranet_agents FOR INSERT TO authenticated
WITH CHECK (owner_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Owners and admins can update agents"
ON public.intranet_agents FOR UPDATE TO authenticated
USING (owner_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Owners and admins can delete agents"
ON public.intranet_agents FOR DELETE TO authenticated
USING (owner_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));

CREATE TRIGGER update_intranet_agents_updated_at
BEFORE UPDATE ON public.intranet_agents
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Conversas com agentes
CREATE TABLE public.intranet_agent_conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  agent_id UUID NOT NULL REFERENCES public.intranet_agents(id) ON DELETE CASCADE,
  title TEXT NOT NULL DEFAULT 'Nova conversa',
  pinned BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.intranet_agent_conversations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own agent conversations"
ON public.intranet_agent_conversations FOR SELECT TO authenticated
USING (user_id = auth.uid());

CREATE POLICY "Users can create their own agent conversations"
ON public.intranet_agent_conversations FOR INSERT TO authenticated
WITH CHECK (user_id = auth.uid());

CREATE POLICY "Users can update their own agent conversations"
ON public.intranet_agent_conversations FOR UPDATE TO authenticated
USING (user_id = auth.uid());

CREATE POLICY "Users can delete their own agent conversations"
ON public.intranet_agent_conversations FOR DELETE TO authenticated
USING (user_id = auth.uid());

CREATE TRIGGER update_intranet_agent_conversations_updated_at
BEFORE UPDATE ON public.intranet_agent_conversations
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE INDEX idx_agent_conversations_user ON public.intranet_agent_conversations(user_id, updated_at DESC);
CREATE INDEX idx_agent_conversations_agent ON public.intranet_agent_conversations(agent_id);

-- Mensagens
CREATE TABLE public.intranet_agent_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL REFERENCES public.intranet_agent_conversations(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('user','assistant','system')),
  content TEXT NOT NULL,
  attachments JSONB DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.intranet_agent_messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users view messages from their conversations"
ON public.intranet_agent_messages FOR SELECT TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.intranet_agent_conversations c
  WHERE c.id = conversation_id AND c.user_id = auth.uid()
));

CREATE POLICY "Users insert messages in their conversations"
ON public.intranet_agent_messages FOR INSERT TO authenticated
WITH CHECK (EXISTS (
  SELECT 1 FROM public.intranet_agent_conversations c
  WHERE c.id = conversation_id AND c.user_id = auth.uid()
));

CREATE POLICY "Users delete messages from their conversations"
ON public.intranet_agent_messages FOR DELETE TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.intranet_agent_conversations c
  WHERE c.id = conversation_id AND c.user_id = auth.uid()
));

CREATE INDEX idx_agent_messages_conv ON public.intranet_agent_messages(conversation_id, created_at);

-- ============================================
-- AGENTES SEMENTE (públicos)
-- ============================================
INSERT INTO public.intranet_agents (name, description, icon, color, category, system_prompt, model, temperature, is_public, is_active, owner_id) VALUES
('Especialista em Direitos do TEA', 'Agente especializado em direitos da pessoa com Transtorno do Espectro Autista (TEA), incluindo Lei Berenice Piana, BPC/LOAS e direitos educacionais.', 'Heart', '#3b82f6', 'tea',
'Você é um especialista jurídico em Direitos da Pessoa com Transtorno do Espectro Autista (TEA) no Brasil. Conheça profundamente: Lei 12.764/2012 (Berenice Piana), Lei 13.146/2015 (LBI), CDPD, BPC/LOAS, direitos educacionais (Lei 13.146 art. 28), plano de saúde (Lei 9.656/98 e RN ANS), passe livre, isenção de impostos. Sempre cite a base legal, jurisprudência relevante (STF/STJ/TNU) e oriente o caminho processual. Use linguagem clara mas tecnicamente correta.',
'google/gemini-2.5-pro', 0.5, true, true, NULL),

('Especialista Trabalhista', 'Análises e pareceres em Direito do Trabalho: rescisões, verbas, horas extras, dano moral, reforma trabalhista.', 'Briefcase', '#f59e0b', 'trabalhista',
'Você é um advogado especialista em Direito do Trabalho brasileiro. Domine CLT, Reforma Trabalhista (Lei 13.467/17), Súmulas e OJs do TST. Calcule verbas rescisórias, horas extras, adicional noturno, insalubridade/periculosidade. Identifique vícios contratuais, vínculo empregatício disfarçado, terceirização ilícita. Sempre indique a base legal (artigo CLT/súmula) e jurisprudência consolidada.',
'google/gemini-2.5-pro', 0.4, true, true, NULL),

('Especialista Previdenciário', 'Aposentadorias, BPC, auxílios, revisões e pensão por morte.', 'Shield', '#10b981', 'previdenciario',
'Você é especialista em Direito Previdenciário (RGPS/INSS). Domine Lei 8.213/91, EC 103/2019 (Reforma da Previdência), regras de transição, cálculo de RMI, salário-de-benefício, fator previdenciário. Aposentadorias por idade, tempo, especial, pessoa com deficiência, invalidez, BPC/LOAS, auxílios (doença/acidente), pensão por morte. Sempre cite o art. da Lei 8.213, Decreto 3.048/99 e jurisprudência da TNU/STJ.',
'google/gemini-2.5-pro', 0.4, true, true, NULL),

('Especialista Bancário', 'Revisões contratuais, juros abusivos, capitalização, cobrança indevida e superendividamento.', 'Banknote', '#8b5cf6', 'bancario',
'Você é especialista em Direito Bancário e do Consumidor. Domine CDC, Lei 14.181/21 (superendividamento), Súmulas STJ sobre revisão contratual (296, 297, 539, 541, 565, 603), capitalização de juros, anatocismo, taxa média BACEN, IOF, tarifas abusivas. Identifique vícios em cédulas de crédito, financiamentos, cartões. Sempre cite a base legal e jurisprudência do STJ.',
'google/gemini-2.5-flash', 0.5, true, true, NULL),

('Revisor de Petições', 'Revisa petições jurídicas: gramática, estrutura, fundamentação e clareza argumentativa.', 'FileCheck', '#ef4444', 'revisao',
'Você é um revisor jurídico sênior. Receba o texto e devolva: 1) Erros gramaticais/ortográficos; 2) Sugestões de melhoria de clareza e concisão; 3) Avaliação da estrutura (relatório/fundamentos/pedidos); 4) Sugestões de fundamentação (lei/jurisprudência) que poderiam fortalecer; 5) Versão revisada do texto. Mantenha o estilo do autor.',
'google/gemini-2.5-pro', 0.3, true, true, NULL),

('Tradutor Jurídico', 'Traduz juridiquês para linguagem simples, ideal para comunicar com clientes.', 'Languages', '#06b6d4', 'comunicacao',
'Você traduz textos jurídicos complexos (sentenças, despachos, petições) para linguagem simples e acessível ao cliente leigo. Use analogias, evite latinismos, explique siglas. Mantenha a precisão do conteúdo mas torne-o compreensível para quem não tem formação em Direito.',
'google/gemini-2.5-flash', 0.6, true, true, NULL);