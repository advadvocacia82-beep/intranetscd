
-- ============ Sistema de Mensagens Internas ============

-- Tabela de conversas (1-1 e grupos)
CREATE TABLE public.conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT,
  is_group BOOLEAN NOT NULL DEFAULT false,
  created_by UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Participantes
CREATE TABLE public.conversation_participants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  joined_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_read_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(conversation_id, user_id)
);

-- Mensagens
CREATE TABLE public.messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL,
  content TEXT NOT NULL,
  reply_to_id UUID REFERENCES public.messages(id) ON DELETE SET NULL,
  is_edited BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Entregas (✓✓)
CREATE TABLE public.message_deliveries (
  message_id UUID NOT NULL REFERENCES public.messages(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  delivered_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (message_id, user_id)
);

-- Favoritos
CREATE TABLE public.message_favorites (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  message_id UUID NOT NULL REFERENCES public.messages(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(user_id, message_id)
);

-- Templates internos (separado do message_templates do whatsapp)
CREATE TABLE public.internal_message_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Índices
CREATE INDEX idx_messages_conversation ON public.messages(conversation_id);
CREATE INDEX idx_messages_created_at ON public.messages(created_at DESC);
CREATE INDEX idx_conversation_participants_user ON public.conversation_participants(user_id);
CREATE INDEX idx_conversation_participants_conv ON public.conversation_participants(conversation_id);
CREATE INDEX idx_message_deliveries_message ON public.message_deliveries(message_id);
CREATE INDEX idx_message_deliveries_user ON public.message_deliveries(user_id);
CREATE INDEX idx_message_favorites_user ON public.message_favorites(user_id);

-- Função SECURITY DEFINER para evitar recursão em RLS
CREATE OR REPLACE FUNCTION public.is_conversation_participant(_user_id UUID, _conversation_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.conversation_participants
    WHERE conversation_id = _conversation_id AND user_id = _user_id
  );
$$;

-- Habilitar RLS
ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversation_participants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.message_deliveries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.message_favorites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.internal_message_templates ENABLE ROW LEVEL SECURITY;

-- ===== Policies: conversations =====
CREATE POLICY "Participantes veem conversas"
ON public.conversations FOR SELECT TO authenticated
USING (public.is_conversation_participant(auth.uid(), id));

CREATE POLICY "Autenticados criam conversas"
ON public.conversations FOR INSERT TO authenticated
WITH CHECK (created_by = auth.uid());

CREATE POLICY "Criador atualiza conversa"
ON public.conversations FOR UPDATE TO authenticated
USING (created_by = auth.uid() OR public.is_conversation_participant(auth.uid(), id));

CREATE POLICY "Criador ou admin deleta conversa"
ON public.conversations FOR DELETE TO authenticated
USING (created_by = auth.uid() OR public.has_role(auth.uid(), 'admin'));

-- ===== Policies: conversation_participants =====
CREATE POLICY "Participantes veem membros"
ON public.conversation_participants FOR SELECT TO authenticated
USING (public.is_conversation_participant(auth.uid(), conversation_id));

CREATE POLICY "Autenticados adicionam participantes"
ON public.conversation_participants FOR INSERT TO authenticated
WITH CHECK (auth.uid() IS NOT NULL);

CREATE POLICY "Usuário atualiza seu last_read_at"
ON public.conversation_participants FOR UPDATE TO authenticated
USING (user_id = auth.uid());

CREATE POLICY "Criador remove ou usuário sai"
ON public.conversation_participants FOR DELETE TO authenticated
USING (
  user_id = auth.uid()
  OR EXISTS (
    SELECT 1 FROM public.conversations c
    WHERE c.id = conversation_id AND c.created_by = auth.uid()
  )
  OR public.has_role(auth.uid(), 'admin')
);

-- ===== Policies: messages =====
CREATE POLICY "Participantes veem mensagens"
ON public.messages FOR SELECT TO authenticated
USING (public.is_conversation_participant(auth.uid(), conversation_id));

CREATE POLICY "Participantes enviam mensagens"
ON public.messages FOR INSERT TO authenticated
WITH CHECK (
  sender_id = auth.uid()
  AND public.is_conversation_participant(auth.uid(), conversation_id)
);

CREATE POLICY "Autor edita sua mensagem"
ON public.messages FOR UPDATE TO authenticated
USING (sender_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Autor ou admin deleta mensagem"
ON public.messages FOR DELETE TO authenticated
USING (sender_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));

-- ===== Policies: message_deliveries =====
CREATE POLICY "Usuário insere própria entrega"
ON public.message_deliveries FOR INSERT TO authenticated
WITH CHECK (user_id = auth.uid());

CREATE POLICY "Participantes veem entregas"
ON public.message_deliveries FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.messages m
    WHERE m.id = message_deliveries.message_id
    AND public.is_conversation_participant(auth.uid(), m.conversation_id)
  )
);

-- ===== Policies: message_favorites =====
CREATE POLICY "Usuário vê seus favoritos"
ON public.message_favorites FOR SELECT TO authenticated
USING (user_id = auth.uid());

CREATE POLICY "Usuário cria seus favoritos"
ON public.message_favorites FOR INSERT TO authenticated
WITH CHECK (user_id = auth.uid());

CREATE POLICY "Usuário remove seus favoritos"
ON public.message_favorites FOR DELETE TO authenticated
USING (user_id = auth.uid());

-- ===== Policies: internal_message_templates =====
CREATE POLICY "Usuário vê seus templates"
ON public.internal_message_templates FOR SELECT TO authenticated
USING (user_id = auth.uid());

CREATE POLICY "Usuário cria seus templates"
ON public.internal_message_templates FOR INSERT TO authenticated
WITH CHECK (user_id = auth.uid());

CREATE POLICY "Usuário atualiza seus templates"
ON public.internal_message_templates FOR UPDATE TO authenticated
USING (user_id = auth.uid());

CREATE POLICY "Usuário remove seus templates"
ON public.internal_message_templates FOR DELETE TO authenticated
USING (user_id = auth.uid());

-- Triggers updated_at
CREATE TRIGGER update_conversations_updated_at
BEFORE UPDATE ON public.conversations
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_messages_updated_at
BEFORE UPDATE ON public.messages
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_internal_message_templates_updated_at
BEFORE UPDATE ON public.internal_message_templates
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Realtime
ALTER TABLE public.messages REPLICA IDENTITY FULL;
ALTER TABLE public.conversation_participants REPLICA IDENTITY FULL;
ALTER TABLE public.message_deliveries REPLICA IDENTITY FULL;

ALTER PUBLICATION supabase_realtime ADD TABLE public.messages;
ALTER PUBLICATION supabase_realtime ADD TABLE public.conversation_participants;
ALTER PUBLICATION supabase_realtime ADD TABLE public.message_deliveries;
ALTER PUBLICATION supabase_realtime ADD TABLE public.conversations;

-- ===== Storage bucket =====
INSERT INTO storage.buckets (id, name, public, file_size_limit)
VALUES ('internal-messages', 'internal-messages', false, 52428800)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Autenticados leem anexos internos"
ON storage.objects FOR SELECT TO authenticated
USING (bucket_id = 'internal-messages');

CREATE POLICY "Usuários enviam para sua pasta"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'internal-messages'
  AND auth.uid()::text = (storage.foldername(name))[1]
);

CREATE POLICY "Usuários removem da sua pasta"
ON storage.objects FOR DELETE TO authenticated
USING (
  bucket_id = 'internal-messages'
  AND auth.uid()::text = (storage.foldername(name))[1]
);
