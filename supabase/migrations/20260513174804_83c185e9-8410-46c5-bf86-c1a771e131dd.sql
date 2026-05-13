-- Sprint 3: notifications table + notify_whatsapp_note_mentions RPC

CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  type text NOT NULL,
  title text NOT NULL,
  body text,
  link text,
  metadata jsonb DEFAULT '{}'::jsonb,
  is_read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_notifications_user_unread
  ON public.notifications(user_id, is_read, created_at DESC);

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname='notif_select_own' AND tablename='notifications') THEN
    CREATE POLICY "notif_select_own" ON public.notifications
      FOR SELECT TO authenticated USING (user_id = auth.uid());
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname='notif_update_own' AND tablename='notifications') THEN
    CREATE POLICY "notif_update_own" ON public.notifications
      FOR UPDATE TO authenticated USING (user_id = auth.uid());
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname='notif_delete_own' AND tablename='notifications') THEN
    CREATE POLICY "notif_delete_own" ON public.notifications
      FOR DELETE TO authenticated USING (user_id = auth.uid());
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname='notif_insert_approved' AND tablename='notifications') THEN
    CREATE POLICY "notif_insert_approved" ON public.notifications
      FOR INSERT TO authenticated WITH CHECK (public.is_approved(auth.uid()));
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.notify_whatsapp_note_mentions(
  p_conversation_id uuid,
  p_contact_phone text,
  p_contact_name text,
  p_note_excerpt text,
  p_mentioned_user_ids uuid[]
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid uuid;
  inserted_count integer := 0;
  caller_name text;
BEGIN
  IF p_mentioned_user_ids IS NULL OR array_length(p_mentioned_user_ids, 1) IS NULL THEN
    RETURN 0;
  END IF;

  SELECT full_name INTO caller_name FROM public.profiles WHERE user_id = auth.uid();

  FOREACH uid IN ARRAY p_mentioned_user_ids LOOP
    IF uid = auth.uid() THEN
      CONTINUE;
    END IF;
    INSERT INTO public.notifications (user_id, type, title, body, link, metadata)
    VALUES (
      uid,
      'whatsapp_mention',
      COALESCE(caller_name, 'Alguém') || ' mencionou você na nota de ' || COALESCE(p_contact_name, p_contact_phone),
      p_note_excerpt,
      '/whatsapp',
      jsonb_build_object(
        'conversation_id', p_conversation_id,
        'contact_phone', p_contact_phone,
        'contact_name', p_contact_name,
        'mentioned_by', auth.uid()
      )
    );
    inserted_count := inserted_count + 1;
  END LOOP;

  RETURN inserted_count;
END;
$$;