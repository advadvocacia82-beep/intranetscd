-- Drop legacy assistant tables (Phase 1 simple version) so we can rebuild with richer schema
DROP TABLE IF EXISTS public.ai_assistant_messages CASCADE;
DROP TABLE IF EXISTS public.ai_assistant_conversations CASCADE;

-- Conversations
CREATE TABLE public.ai_conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL DEFAULT 'Nova conversa',
  model TEXT NOT NULL DEFAULT 'google/gemini-2.5-flash',
  pinned BOOLEAN NOT NULL DEFAULT false,
  last_message_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_ai_conversations_user ON public.ai_conversations(user_id, last_message_at DESC);

ALTER TABLE public.ai_conversations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own conversations"
  ON public.ai_conversations FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE TRIGGER trg_ai_conversations_updated
  BEFORE UPDATE ON public.ai_conversations
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Messages
CREATE TABLE public.ai_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL REFERENCES public.ai_conversations(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('user','assistant','system')),
  content TEXT NOT NULL DEFAULT '',
  attachments JSONB NOT NULL DEFAULT '[]'::jsonb,
  images JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_ai_messages_conv ON public.ai_messages(conversation_id, created_at);

ALTER TABLE public.ai_messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users access messages from own conversations"
  ON public.ai_messages FOR ALL
  USING (EXISTS (
    SELECT 1 FROM public.ai_conversations c
    WHERE c.id = ai_messages.conversation_id AND c.user_id = auth.uid()
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.ai_conversations c
    WHERE c.id = ai_messages.conversation_id AND c.user_id = auth.uid()
  ));

-- Prompt templates (shared library)
CREATE TABLE public.ai_prompt_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  category TEXT NOT NULL,
  prompt TEXT NOT NULL,
  description TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.ai_prompt_templates ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone authenticated can read active templates"
  ON public.ai_prompt_templates FOR SELECT
  TO authenticated
  USING (is_active = true OR public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins manage templates"
  ON public.ai_prompt_templates FOR ALL
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE TRIGGER trg_ai_templates_updated
  BEFORE UPDATE ON public.ai_prompt_templates
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Favorites
CREATE TABLE public.ai_message_favorites (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  message_id UUID,
  conversation_id UUID REFERENCES public.ai_conversations(id) ON DELETE SET NULL,
  content TEXT NOT NULL,
  model TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_ai_favorites_user ON public.ai_message_favorites(user_id, created_at DESC);

ALTER TABLE public.ai_message_favorites ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own favorites"
  ON public.ai_message_favorites FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Seed templates
INSERT INTO public.ai_prompt_templates (title, category, description, prompt) VALUES
('Petição Inicial - Benefício INSS','Petição','Estrutura padrão para petição inicial de benefício previdenciário','Elabore uma petição inicial completa para concessão de benefício previdenciário (auxílio-doença/aposentadoria por invalidez) com base nos seguintes dados do cliente: [DESCREVA O CASO]. Inclua qualificação, fatos, fundamentos jurídicos, jurisprudência aplicável e pedidos.'),
('Contestação Trabalhista','Petição','Modelo de contestação para reclamação trabalhista','Redija uma contestação completa para a seguinte reclamação trabalhista: [DESCREVA OS PEDIDOS DA INICIAL]. Aborde preliminares, mérito ponto a ponto, fundamentação legal e pedidos finais.'),
('Parecer Jurídico','Parecer','Parecer técnico estruturado','Elabore parecer jurídico sobre o seguinte caso: [DESCREVA]. Estrutura: (1) Relatório dos fatos, (2) Questões jurídicas, (3) Análise legal e jurisprudencial, (4) Conclusão objetiva.'),
('Contrato de Honorários','Contrato','Minuta padrão de contrato de honorários advocatícios','Gere uma minuta de contrato de honorários advocatícios para a seguinte ação: [DESCREVA TIPO DE AÇÃO E VALOR ESTIMADO]. Inclua cláusulas de objeto, honorários (fixos + êxito), despesas, foro e rescisão.'),
('Recurso de Apelação','Recurso','Estrutura de razões de apelação cível','Redija razões de apelação cível contra a sentença a seguir: [DESCREVA SENTENÇA E PONTOS DE INSURGÊNCIA]. Inclua síntese dos fatos, preliminares se cabíveis, mérito e pedidos.'),
('Resumo Técnico de Processo','Resumo','Resumo executivo de andamentos processuais','Faça um resumo técnico do seguinte processo, traduzindo o juridiquês para o cliente leigo: [COLE OS ANDAMENTOS]. Use linguagem clara, indique status atual, próximos passos e prazos relevantes.');