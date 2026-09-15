CREATE OR REPLACE FUNCTION public.whatsapp_merge_conversations_by_id(p_source uuid, p_target uuid, p_reason text DEFAULT 'dedup_automatico'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_source public.whatsapp_conversations;
  v_target public.whatsapp_conversations;
  v_moved integer := 0;
  v_instance text;
BEGIN
  IF p_source IS NULL OR p_target IS NULL OR p_source = p_target THEN
    RETURN jsonb_build_object('ok', false, 'error', 'ids_invalidos');
  END IF;

  SELECT * INTO v_source FROM public.whatsapp_conversations WHERE id = p_source;
  SELECT * INTO v_target FROM public.whatsapp_conversations WHERE id = p_target;
  IF v_source.id IS NULL OR v_target.id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'conversa_inexistente');
  END IF;
  IF v_source.sector IS DISTINCT FROM v_target.sector THEN
    RETURN jsonb_build_object('ok', false, 'error', 'setores_diferentes');
  END IF;

  UPDATE public.whatsapp_messages m
  SET conversation_id = p_target
  WHERE m.conversation_id = p_source
    AND NOT EXISTS (
      SELECT 1 FROM public.whatsapp_messages t
      WHERE t.conversation_id = p_target
        AND t.zapi_message_id IS NOT NULL
        AND t.zapi_message_id = m.zapi_message_id
    );
  GET DIAGNOSTICS v_moved = ROW_COUNT;

  -- Só herda a instância quando isso não colide com outra conversa do mesmo
  -- telefone/setor (evita violar uq_wa_conversations_instance_phone_sector).
  v_instance := COALESCE(v_target.zapi_instance_id, v_source.zapi_instance_id);
  IF v_instance IS DISTINCT FROM v_target.zapi_instance_id AND EXISTS (
    SELECT 1 FROM public.whatsapp_conversations c
    WHERE c.id <> p_target
      AND c.sector = v_target.sector
      AND c.contact_phone = v_target.contact_phone
      AND c.zapi_instance_id = v_instance
  ) THEN
    v_instance := v_target.zapi_instance_id;
  END IF;

  UPDATE public.whatsapp_conversations t
  SET contact_name = COALESCE(
        NULLIF(CASE WHEN t.contact_name ~ '^[0-9]{11,}$' THEN NULL ELSE t.contact_name END, ''),
        NULLIF(CASE WHEN v_source.contact_name ~ '^[0-9]{11,}$' THEN NULL ELSE v_source.contact_name END, '')
      ),
      profile_picture_url = COALESCE(t.profile_picture_url, v_source.profile_picture_url),
      contact_lid = COALESCE(t.contact_lid, v_source.contact_lid),
      zapi_instance_id = v_instance,
      unread_count = COALESCE(t.unread_count, 0) + COALESCE(v_source.unread_count, 0),
      last_message_at = GREATEST(COALESCE(t.last_message_at, v_source.last_message_at), COALESCE(v_source.last_message_at, t.last_message_at)),
      last_message = CASE
        WHEN COALESCE(v_source.last_message_at, '-infinity'::timestamptz) > COALESCE(t.last_message_at, '-infinity'::timestamptz)
          THEN COALESCE(v_source.last_message, t.last_message)
        ELSE t.last_message END,
      updated_at = now()
  WHERE t.id = p_target;

  UPDATE public.whatsapp_conversations
  SET hidden_due_to_merge = true,
      merged_into_id = p_target,
      merge_reason = p_reason,
      merged_at = now(),
      unread_count = 0,
      updated_at = now()
  WHERE id = p_source;

  RETURN jsonb_build_object('ok', true, 'moved', v_moved, 'target', p_target);
END;
$function$;