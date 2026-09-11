CREATE OR REPLACE FUNCTION public.internal_latest_messages(p_conversation_ids uuid[])
RETURNS SETOF public.messages
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT DISTINCT ON (m.conversation_id) m.*
  FROM public.messages m
  JOIN public.conversation_participants cp
    ON cp.conversation_id = m.conversation_id
   AND cp.user_id = auth.uid()
  WHERE m.conversation_id = ANY(p_conversation_ids)
  ORDER BY m.conversation_id, m.created_at DESC, m.id DESC;
$$;
REVOKE ALL ON FUNCTION public.internal_latest_messages(uuid[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.internal_latest_messages(uuid[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.internal_latest_messages(uuid[]) TO service_role;