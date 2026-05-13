
-- BLOCO 1: whatsapp_tags
CREATE TABLE IF NOT EXISTS public.whatsapp_tags (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  name text NOT NULL,
  color text NOT NULL DEFAULT '#3b82f6',
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.whatsapp_tags ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Approved users can manage tags" ON public.whatsapp_tags;
CREATE POLICY "Approved users can manage tags" ON public.whatsapp_tags
  FOR ALL USING (is_approved(auth.uid())) WITH CHECK (is_approved(auth.uid()));

-- BLOCO 2: whatsapp_contacts
ALTER TABLE public.whatsapp_contacts
  ADD COLUMN IF NOT EXISTS tags text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS chat_summary text;

-- BLOCO 3: assignees
CREATE TABLE IF NOT EXISTS public.whatsapp_conversation_assignees (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES public.whatsapp_conversations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  user_name text NOT NULL,
  assigned_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.whatsapp_conversation_assignees ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Approved users manage assignees" ON public.whatsapp_conversation_assignees;
CREATE POLICY "Approved users manage assignees" ON public.whatsapp_conversation_assignees
  FOR ALL USING (is_approved(auth.uid())) WITH CHECK (is_approved(auth.uid()));
CREATE INDEX IF NOT EXISTS idx_wa_assignees_conv ON public.whatsapp_conversation_assignees(conversation_id);
CREATE INDEX IF NOT EXISTS idx_wa_assignees_user ON public.whatsapp_conversation_assignees(user_id);

-- BLOCO 4: internal notes
CREATE TABLE IF NOT EXISTS public.whatsapp_chat_internal_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES public.whatsapp_conversations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  user_name text NOT NULL DEFAULT '',
  content text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.whatsapp_chat_internal_notes ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Approved users manage notes" ON public.whatsapp_chat_internal_notes;
CREATE POLICY "Approved users manage notes" ON public.whatsapp_chat_internal_notes
  FOR ALL USING (is_approved(auth.uid())) WITH CHECK (is_approved(auth.uid()));
CREATE INDEX IF NOT EXISTS idx_wa_notes_conv ON public.whatsapp_chat_internal_notes(conversation_id, created_at);
DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.whatsapp_chat_internal_notes;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- BLOCO 5: RPC mentions (somente se notifications existir)
DO $mig$ BEGIN
IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='notifications') THEN
  EXECUTE $f$
  CREATE OR REPLACE FUNCTION public.notify_whatsapp_note_mentions(
    _conversation_id uuid, _contact_phone text, _contact_name text,
    _note_excerpt text, _mentioned_user_ids uuid[]
  ) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $body$
  DECLARE _caller uuid := auth.uid(); _caller_name text; _uid uuid; _count integer := 0; _excerpt text;
  BEGIN
    IF _caller IS NULL THEN RAISE EXCEPTION 'not_authenticated'; END IF;
    IF NOT public.is_approved(_caller) THEN RAISE EXCEPTION 'user_not_approved'; END IF;
    IF _mentioned_user_ids IS NULL OR array_length(_mentioned_user_ids, 1) IS NULL THEN RETURN 0; END IF;
    SELECT COALESCE(full_name, 'Alguem') INTO _caller_name FROM public.profiles WHERE user_id = _caller LIMIT 1;
    _excerpt := COALESCE(NULLIF(trim(_note_excerpt), ''), '(sem texto)');
    IF length(_excerpt) > 240 THEN _excerpt := substring(_excerpt FROM 1 FOR 237) || '...'; END IF;
    FOREACH _uid IN ARRAY _mentioned_user_ids LOOP
      IF _uid = _caller THEN CONTINUE; END IF;
      IF NOT public.is_approved(_uid) THEN CONTINUE; END IF;
      INSERT INTO public.notifications (user_id, title, message, type, category, action_url)
      VALUES (_uid, _caller_name || ' mencionou voce em uma nota do WhatsApp',
        'Contato: ' || COALESCE(NULLIF(_contact_name, ''), _contact_phone) || E'\n' || _excerpt,
        'info', 'mensagens', '/whatsapp?conv=' || _conversation_id::text);
      _count := _count + 1;
    END LOOP;
    RETURN _count;
  END; $body$;
  $f$;
  EXECUTE 'GRANT EXECUTE ON FUNCTION public.notify_whatsapp_note_mentions(uuid, text, text, text, uuid[]) TO authenticated';
END IF;
END $mig$;

-- BLOCO 6: agents + ai_config + training + intents
CREATE TABLE IF NOT EXISTS public.whatsapp_agents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL, name text NOT NULL, description text,
  zapi_instance_id text NOT NULL, zapi_token text NOT NULL, zapi_client_token text NOT NULL,
  phone_number text, is_default boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true, webhook_configured boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.whatsapp_agents ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users manage own agents" ON public.whatsapp_agents;
CREATE POLICY "Users manage own agents" ON public.whatsapp_agents
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

ALTER TABLE public.whatsapp_conversations
  ADD COLUMN IF NOT EXISTS agent_id uuid REFERENCES public.whatsapp_agents(id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS public.whatsapp_ai_config (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL, agent_id uuid REFERENCES public.whatsapp_agents(id) ON DELETE SET NULL,
  is_active boolean NOT NULL DEFAULT false, agent_name text NOT NULL DEFAULT 'Assistente',
  purpose text NOT NULL DEFAULT 'atendimento ao cliente', communication_style text NOT NULL DEFAULT 'formal',
  company_name text, company_description text, behavior_prompt text,
  restrict_topics boolean NOT NULL DEFAULT false, use_emojis boolean NOT NULL DEFAULT true,
  sign_agent_name boolean NOT NULL DEFAULT false, split_long_messages boolean NOT NULL DEFAULT true,
  voice_response_enabled boolean NOT NULL DEFAULT false, response_delay_seconds integer NOT NULL DEFAULT 2,
  show_typing_indicator boolean NOT NULL DEFAULT true,
  inactivity_timeout_minutes integer, inactivity_message text, website_url text,
  auto_load_chat_history boolean NOT NULL DEFAULT true,
  include_advbox_context boolean NOT NULL DEFAULT true,
  include_internal_notes boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.whatsapp_ai_config ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users manage own ai config" ON public.whatsapp_ai_config;
CREATE POLICY "Users manage own ai config" ON public.whatsapp_ai_config
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE TABLE IF NOT EXISTS public.whatsapp_ai_training_docs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL, agent_id uuid REFERENCES public.whatsapp_agents(id) ON DELETE SET NULL,
  title text NOT NULL, content text NOT NULL, content_type text NOT NULL DEFAULT 'text',
  category text NOT NULL DEFAULT 'geral', priority text NOT NULL DEFAULT 'normal',
  file_name text, file_url text, status text NOT NULL DEFAULT 'active',
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.whatsapp_ai_training_docs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users manage own training docs" ON public.whatsapp_ai_training_docs;
CREATE POLICY "Users manage own training docs" ON public.whatsapp_ai_training_docs
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE INDEX IF NOT EXISTS idx_wa_ai_docs_category ON public.whatsapp_ai_training_docs(category);

CREATE TABLE IF NOT EXISTS public.whatsapp_ai_intents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL, agent_id uuid REFERENCES public.whatsapp_agents(id) ON DELETE SET NULL,
  intent_name text NOT NULL, trigger_phrases text[] NOT NULL DEFAULT '{}',
  action_type text NOT NULL DEFAULT 'message', action_value text NOT NULL DEFAULT '',
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.whatsapp_ai_intents ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users manage own intents" ON public.whatsapp_ai_intents;
CREATE POLICY "Users manage own intents" ON public.whatsapp_ai_intents
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- BLOCO 7: first contact RPC
CREATE OR REPLACE FUNCTION public.whatsapp_first_contact_conversation_ids()
RETURNS TABLE(conversation_id uuid)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT c.id FROM public.whatsapp_conversations c
  WHERE EXISTS (SELECT 1 FROM public.whatsapp_messages m WHERE m.conversation_id = c.id AND m.is_from_contact = true)
  AND NOT EXISTS (SELECT 1 FROM public.whatsapp_messages m WHERE m.conversation_id = c.id AND m.is_from_contact = false)
  AND public.is_approved(auth.uid());
$$;
GRANT EXECUTE ON FUNCTION public.whatsapp_first_contact_conversation_ids() TO authenticated;

-- BLOCO 8: handoff
ALTER TABLE public.whatsapp_conversations
  ADD COLUMN IF NOT EXISTS conversation_state jsonb NOT NULL DEFAULT '{}'::jsonb;
CREATE INDEX IF NOT EXISTS idx_whatsapp_conversations_conv_state
  ON public.whatsapp_conversations USING gin (conversation_state);
CREATE INDEX IF NOT EXISTS idx_whatsapp_conv_needs_human
  ON public.whatsapp_conversations ((conversation_state->>'handoff_at'))
  WHERE (conversation_state->>'needs_human_attention')::boolean = true;

CREATE TABLE IF NOT EXISTS public.whatsapp_ai_audit_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid REFERENCES public.whatsapp_conversations(id) ON DELETE CASCADE,
  contact_phone text, event_type text NOT NULL DEFAULT 'handoff',
  handoff_reason text, handoff_message text, ai_response_attempted text,
  metadata jsonb DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.whatsapp_ai_audit_log ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "approved_can_view_audit" ON public.whatsapp_ai_audit_log;
CREATE POLICY "approved_can_view_audit" ON public.whatsapp_ai_audit_log
  FOR SELECT TO authenticated USING (public.is_approved(auth.uid()));
DROP POLICY IF EXISTS "service_role_insert_audit" ON public.whatsapp_ai_audit_log;
CREATE POLICY "service_role_insert_audit" ON public.whatsapp_ai_audit_log
  FOR INSERT TO authenticated WITH CHECK (public.is_approved(auth.uid()));
CREATE INDEX IF NOT EXISTS idx_audit_conversation
  ON public.whatsapp_ai_audit_log(conversation_id, created_at DESC);

ALTER TABLE public.whatsapp_messages
  ADD COLUMN IF NOT EXISTS is_ai_response boolean NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION public.clear_handoff_on_human_reply()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.is_from_contact = false AND COALESCE(NEW.is_ai_response, false) = false THEN
    UPDATE public.whatsapp_conversations
    SET conversation_state = COALESCE(conversation_state, '{}'::jsonb)
      || jsonb_build_object('needs_human_attention', false,
           'handoff_resolved_at', to_jsonb(now()),
           'handoff_resolved_by', to_jsonb(NEW.user_id)),
      updated_at = now()
    WHERE id = NEW.conversation_id
      AND (conversation_state->>'needs_human_attention')::boolean = true;
  END IF;
  RETURN NEW;
END; $$;
DROP TRIGGER IF EXISTS trg_clear_handoff_on_human_reply ON public.whatsapp_messages;
CREATE TRIGGER trg_clear_handoff_on_human_reply
AFTER INSERT ON public.whatsapp_messages FOR EACH ROW EXECUTE FUNCTION public.clear_handoff_on_human_reply();

-- STORAGE: whatsapp-training bucket (privado)
INSERT INTO storage.buckets (id, name, public)
VALUES ('whatsapp-training', 'whatsapp-training', false)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Approved users read whatsapp-training" ON storage.objects;
CREATE POLICY "Approved users read whatsapp-training" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'whatsapp-training' AND public.is_approved(auth.uid()));

DROP POLICY IF EXISTS "Approved users insert whatsapp-training" ON storage.objects;
CREATE POLICY "Approved users insert whatsapp-training" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'whatsapp-training' AND public.is_approved(auth.uid()));

DROP POLICY IF EXISTS "Approved users update whatsapp-training" ON storage.objects;
CREATE POLICY "Approved users update whatsapp-training" ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id = 'whatsapp-training' AND public.is_approved(auth.uid()));

DROP POLICY IF EXISTS "Approved users delete whatsapp-training" ON storage.objects;
CREATE POLICY "Approved users delete whatsapp-training" ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'whatsapp-training' AND public.is_approved(auth.uid()));
