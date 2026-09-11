CREATE OR REPLACE FUNCTION public.internal_unread_counts()
RETURNS TABLE(conversation_id uuid, unread_count bigint)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT cp.conversation_id, count(m.id)::bigint
  FROM public.conversation_participants cp
  JOIN public.messages m
    ON m.conversation_id = cp.conversation_id
   AND m.sender_id <> auth.uid()
   AND m.created_at > COALESCE(cp.last_read_at, '1970-01-01'::timestamptz)
  WHERE cp.user_id = auth.uid()
  GROUP BY cp.conversation_id;
$$;
REVOKE ALL ON FUNCTION public.internal_unread_counts() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.internal_unread_counts() TO authenticated;
GRANT EXECUTE ON FUNCTION public.internal_unread_counts() TO service_role;