
-- ============================================
-- WhatsApp Service Center - Complete Schema
-- ============================================

-- 1. whatsapp_conversations
CREATE TABLE public.whatsapp_conversations (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid NOT NULL,
  contact_phone text NOT NULL,
  contact_name text,
  contact_lid text,
  last_message_at timestamptz,
  unread_count int NOT NULL DEFAULT 0,
  lead_id uuid,
  channel text NOT NULL DEFAULT 'whatsapp',
  channel_user_id text,
  channel_page_id text,
  profile_picture_url text,
  ai_disabled boolean NOT NULL DEFAULT false,
  is_favorite boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.whatsapp_conversations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own conversations" ON public.whatsapp_conversations
  FOR SELECT USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Users can insert own conversations" ON public.whatsapp_conversations
  FOR INSERT WITH CHECK (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Users can update own conversations" ON public.whatsapp_conversations
  FOR UPDATE USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Users can delete own conversations" ON public.whatsapp_conversations
  FOR DELETE USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));

CREATE TRIGGER update_whatsapp_conversations_updated_at
  BEFORE UPDATE ON public.whatsapp_conversations
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 2. whatsapp_messages
CREATE TABLE public.whatsapp_messages (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  conversation_id uuid NOT NULL REFERENCES public.whatsapp_conversations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  message_type text NOT NULL DEFAULT 'text',
  content text NOT NULL DEFAULT '',
  is_from_contact boolean NOT NULL DEFAULT true,
  is_ai_response boolean NOT NULL DEFAULT false,
  zapi_message_id text,
  status text NOT NULL DEFAULT 'sent',
  channel text,
  channel_message_id text,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.whatsapp_messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view messages from own conversations" ON public.whatsapp_messages
  FOR SELECT USING (
    auth.uid() = user_id OR public.has_role(auth.uid(), 'admin') OR
    EXISTS (SELECT 1 FROM public.whatsapp_conversations c WHERE c.id = conversation_id AND c.user_id = auth.uid())
  );
CREATE POLICY "Users can insert messages" ON public.whatsapp_messages
  FOR INSERT WITH CHECK (
    auth.uid() = user_id OR public.has_role(auth.uid(), 'admin') OR
    EXISTS (SELECT 1 FROM public.whatsapp_conversations c WHERE c.id = conversation_id AND c.user_id = auth.uid())
  );
CREATE POLICY "Users can update own messages" ON public.whatsapp_messages
  FOR UPDATE USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Users can delete own messages" ON public.whatsapp_messages
  FOR DELETE USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));

CREATE UNIQUE INDEX whatsapp_messages_zapi_id_idx ON public.whatsapp_messages(zapi_message_id) WHERE zapi_message_id IS NOT NULL;

-- 3. whatsapp_contacts
CREATE TABLE public.whatsapp_contacts (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid NOT NULL,
  phone text NOT NULL,
  name text,
  lid text,
  email text,
  tags text[] NOT NULL DEFAULT '{}',
  notes text,
  bot_disabled boolean NOT NULL DEFAULT false,
  profile_picture_url text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.whatsapp_contacts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own contacts" ON public.whatsapp_contacts
  FOR SELECT USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Users can insert own contacts" ON public.whatsapp_contacts
  FOR INSERT WITH CHECK (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Users can update own contacts" ON public.whatsapp_contacts
  FOR UPDATE USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Users can delete own contacts" ON public.whatsapp_contacts
  FOR DELETE USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));

CREATE TRIGGER update_whatsapp_contacts_updated_at
  BEFORE UPDATE ON public.whatsapp_contacts
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 4. ai_assistant_config
CREATE TABLE public.ai_assistant_config (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid NOT NULL UNIQUE,
  agent_name text NOT NULL DEFAULT 'Assistente',
  is_active boolean NOT NULL DEFAULT false,
  purpose text NOT NULL DEFAULT 'vendas',
  communication_style text NOT NULL DEFAULT 'formal',
  company_name text,
  company_description text,
  behavior_prompt text,
  restrict_topics boolean NOT NULL DEFAULT false,
  use_emojis boolean NOT NULL DEFAULT true,
  sign_agent_name boolean NOT NULL DEFAULT false,
  split_long_messages boolean NOT NULL DEFAULT true,
  allow_reminders boolean NOT NULL DEFAULT true,
  smart_training_search boolean NOT NULL DEFAULT true,
  voice_response_enabled boolean NOT NULL DEFAULT false,
  elevenlabs_voice_id text,
  elevenlabs_enabled boolean NOT NULL DEFAULT false,
  response_delay_seconds int NOT NULL DEFAULT 2,
  show_typing_indicator boolean NOT NULL DEFAULT true,
  inactivity_timeout_minutes int,
  inactivity_action text,
  inactivity_message text,
  website_url text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.ai_assistant_config ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own ai config" ON public.ai_assistant_config
  FOR SELECT USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Users can insert own ai config" ON public.ai_assistant_config
  FOR INSERT WITH CHECK (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Users can update own ai config" ON public.ai_assistant_config
  FOR UPDATE USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));

CREATE TRIGGER update_ai_assistant_config_updated_at
  BEFORE UPDATE ON public.ai_assistant_config
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 5. ai_training_documents
CREATE TABLE public.ai_training_documents (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid NOT NULL,
  title text NOT NULL,
  content text NOT NULL DEFAULT '',
  content_type text NOT NULL DEFAULT 'text',
  file_name text,
  file_url text,
  status text NOT NULL DEFAULT 'trained',
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.ai_training_documents ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own training docs" ON public.ai_training_documents
  FOR SELECT USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Users can insert own training docs" ON public.ai_training_documents
  FOR INSERT WITH CHECK (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Users can update own training docs" ON public.ai_training_documents
  FOR UPDATE USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Users can delete own training docs" ON public.ai_training_documents
  FOR DELETE USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));

-- 6. ai_intents
CREATE TABLE public.ai_intents (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid NOT NULL,
  intent_name text NOT NULL,
  description text,
  trigger_phrases text[] NOT NULL DEFAULT '{}',
  action_type text NOT NULL DEFAULT 'message',
  action_value text NOT NULL DEFAULT '',
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.ai_intents ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own intents" ON public.ai_intents
  FOR SELECT USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Users can insert own intents" ON public.ai_intents
  FOR INSERT WITH CHECK (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Users can update own intents" ON public.ai_intents
  FOR UPDATE USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Users can delete own intents" ON public.ai_intents
  FOR DELETE USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));

-- 7. message_templates
CREATE TABLE public.message_templates (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid NOT NULL,
  name text NOT NULL,
  content text,
  template_type text NOT NULL DEFAULT 'whatsapp',
  category text NOT NULL DEFAULT 'geral',
  file_type text NOT NULL DEFAULT 'text',
  file_url text,
  file_name text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.message_templates ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own templates" ON public.message_templates
  FOR SELECT USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Users can insert own templates" ON public.message_templates
  FOR INSERT WITH CHECK (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Users can update own templates" ON public.message_templates
  FOR UPDATE USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Users can delete own templates" ON public.message_templates
  FOR DELETE USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));

CREATE TRIGGER update_message_templates_updated_at
  BEFORE UPDATE ON public.message_templates
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 8. quick_responses
CREATE TABLE public.quick_responses (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid NOT NULL,
  shortcut text NOT NULL,
  content text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.quick_responses ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own quick responses" ON public.quick_responses
  FOR SELECT USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Users can insert own quick responses" ON public.quick_responses
  FOR INSERT WITH CHECK (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Users can update own quick responses" ON public.quick_responses
  FOR UPDATE USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Users can delete own quick responses" ON public.quick_responses
  FOR DELETE USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));

-- 9. scheduled_messages
CREATE TABLE public.scheduled_messages (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid NOT NULL,
  conversation_id uuid NOT NULL REFERENCES public.whatsapp_conversations(id) ON DELETE CASCADE,
  content text NOT NULL,
  scheduled_at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  sent_at timestamptz,
  error_message text,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.scheduled_messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own scheduled messages" ON public.scheduled_messages
  FOR SELECT USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Users can insert own scheduled messages" ON public.scheduled_messages
  FOR INSERT WITH CHECK (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Users can update own scheduled messages" ON public.scheduled_messages
  FOR UPDATE USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Users can delete own scheduled messages" ON public.scheduled_messages
  FOR DELETE USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));

-- 10. conversation_assignees
CREATE TABLE public.conversation_assignees (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  conversation_id uuid NOT NULL REFERENCES public.whatsapp_conversations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  user_name text NOT NULL,
  assigned_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.conversation_assignees ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view assignees" ON public.conversation_assignees
  FOR SELECT USING (public.has_role(auth.uid(), 'admin') OR
    EXISTS (SELECT 1 FROM public.whatsapp_conversations c WHERE c.id = conversation_id AND c.user_id = auth.uid())
  );
CREATE POLICY "Users can insert assignees" ON public.conversation_assignees
  FOR INSERT WITH CHECK (public.has_role(auth.uid(), 'admin') OR
    EXISTS (SELECT 1 FROM public.whatsapp_conversations c WHERE c.id = conversation_id AND c.user_id = auth.uid())
  );
CREATE POLICY "Users can delete assignees" ON public.conversation_assignees
  FOR DELETE USING (public.has_role(auth.uid(), 'admin') OR
    EXISTS (SELECT 1 FROM public.whatsapp_conversations c WHERE c.id = conversation_id AND c.user_id = auth.uid())
  );

-- Enable Realtime
ALTER PUBLICATION supabase_realtime ADD TABLE public.whatsapp_messages;
ALTER PUBLICATION supabase_realtime ADD TABLE public.whatsapp_conversations;
