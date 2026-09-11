CREATE OR REPLACE FUNCTION public.whatsapp_merge_conversations_by_id(
  p_source uuid,
  p_target uuid,
  p_reason text DEFAULT 'dedup_automatico'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_source public.whatsapp_conversations;
  v_target public.whatsapp_conversations;
  v_moved integer := 0;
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
  v_moved := ROW_COUNT_HELPER();

  RETURN jsonb_build_object('ok', true, 'moved', v_moved);
END;
$$;
