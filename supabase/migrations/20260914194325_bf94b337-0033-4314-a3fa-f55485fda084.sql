
-- 1. Perfis visíveis para a equipe aprovada (leitura)
CREATE POLICY "Aprovados podem ver perfis da equipe"
ON public.profiles
FOR SELECT
TO authenticated
USING (public.is_approved(auth.uid()) AND approved = true);

-- 2. Inclusão automática de novos aprovados nos grupos internos existentes
CREATE OR REPLACE FUNCTION public.internal_add_approved_to_groups()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.approved = true AND (TG_OP = 'INSERT' OR COALESCE(OLD.approved, false) = false) THEN
    INSERT INTO public.conversation_participants (conversation_id, user_id)
    SELECT c.id, NEW.user_id
    FROM public.conversations c
    WHERE c.is_group = true
      AND NOT EXISTS (
        SELECT 1 FROM public.conversation_participants p
        WHERE p.conversation_id = c.id AND p.user_id = NEW.user_id
      );
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_internal_add_approved_to_groups ON public.profiles;
CREATE TRIGGER trg_internal_add_approved_to_groups
AFTER INSERT OR UPDATE OF approved ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.internal_add_approved_to_groups();
