-- Novas colunas em conversas
ALTER TABLE public.whatsapp_conversations
  ADD COLUMN IF NOT EXISTS is_pinned boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS is_archived boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS is_muted_until timestamptz,
  ADD COLUMN IF NOT EXISTS is_new_contact boolean NOT NULL DEFAULT false;

-- Novas colunas em mensagens
ALTER TABLE public.whatsapp_messages
  ADD COLUMN IF NOT EXISTS replied_to_id uuid REFERENCES public.whatsapp_messages(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS is_starred boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS delivered_at timestamptz,
  ADD COLUMN IF NOT EXISTS read_at timestamptz;

CREATE INDEX IF NOT EXISTS idx_wa_messages_replied_to ON public.whatsapp_messages(replied_to_id);
CREATE INDEX IF NOT EXISTS idx_wa_messages_starred ON public.whatsapp_messages(conversation_id) WHERE is_starred = true;

-- Função: mescla conversas duplicadas (mesmo user_id + contact_phone)
CREATE OR REPLACE FUNCTION public.merge_duplicate_conversations(_user_id uuid)
RETURNS TABLE(merged_groups int, deleted_rows int)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  r RECORD;
  master_id uuid;
  dup_ids uuid[];
  total_groups int := 0;
  total_deleted int := 0;
BEGIN
  FOR r IN
    SELECT contact_phone, array_agg(id ORDER BY created_at ASC) AS ids,
           sum(unread_count) AS total_unread,
           max(last_message_at) AS max_lma
    FROM public.whatsapp_conversations
    WHERE user_id = _user_id
      AND contact_phone IS NOT NULL
      AND contact_phone <> ''
    GROUP BY contact_phone
    HAVING count(*) > 1
  LOOP
    master_id := r.ids[1];
    dup_ids := r.ids[2:array_length(r.ids,1)];

    -- Move mensagens das duplicatas para o master
    UPDATE public.whatsapp_messages
       SET conversation_id = master_id
     WHERE conversation_id = ANY(dup_ids);

    -- Move participantes/assignees se existir
    BEGIN
      UPDATE public.whatsapp_conversation_assignees
         SET conversation_id = master_id
       WHERE conversation_id = ANY(dup_ids);
    EXCEPTION WHEN undefined_table THEN NULL;
    END;

    -- Atualiza master com agregados e preserva nome/lid não-nulos
    UPDATE public.whatsapp_conversations m
       SET unread_count = COALESCE(r.total_unread, 0),
           last_message_at = GREATEST(COALESCE(m.last_message_at, r.max_lma), r.max_lma),
           contact_name = COALESCE(m.contact_name,
             (SELECT contact_name FROM public.whatsapp_conversations
                WHERE id = ANY(dup_ids) AND contact_name IS NOT NULL
                ORDER BY updated_at DESC LIMIT 1)),
           contact_lid = COALESCE(m.contact_lid,
             (SELECT contact_lid FROM public.whatsapp_conversations
                WHERE id = ANY(dup_ids) AND contact_lid IS NOT NULL
                ORDER BY updated_at DESC LIMIT 1)),
           profile_picture_url = COALESCE(m.profile_picture_url,
             (SELECT profile_picture_url FROM public.whatsapp_conversations
                WHERE id = ANY(dup_ids) AND profile_picture_url IS NOT NULL
                ORDER BY updated_at DESC LIMIT 1))
     WHERE m.id = master_id;

    -- Deleta duplicatas
    DELETE FROM public.whatsapp_conversations WHERE id = ANY(dup_ids);

    total_groups := total_groups + 1;
    total_deleted := total_deleted + array_length(dup_ids, 1);
  END LOOP;

  RETURN QUERY SELECT total_groups, total_deleted;
END;
$$;

-- Mescla as duplicatas existentes do usuário do Rafael
SELECT * FROM public.merge_duplicate_conversations('39b3c288-87df-46f1-acbb-c833c92b56f2');

-- Índice único para impedir novas duplicações
CREATE UNIQUE INDEX IF NOT EXISTS uq_wa_conversations_user_phone
  ON public.whatsapp_conversations(user_id, contact_phone)
  WHERE contact_phone IS NOT NULL AND contact_phone <> '';