
-- Auto-assign 'cliente' role for portal clients so RLS on client_messages/documents works.
CREATE OR REPLACE FUNCTION public.portal_cliente_grant_role()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.user_id IS NOT NULL THEN
    INSERT INTO public.user_roles (user_id, role)
    VALUES (NEW.user_id, 'cliente'::app_role)
    ON CONFLICT (user_id, role) DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_portal_cliente_grant_role ON public.portal_clientes;
CREATE TRIGGER trg_portal_cliente_grant_role
AFTER INSERT OR UPDATE OF user_id ON public.portal_clientes
FOR EACH ROW EXECUTE FUNCTION public.portal_cliente_grant_role();

-- Backfill existing portal clients
INSERT INTO public.user_roles (user_id, role)
SELECT user_id, 'cliente'::app_role
FROM public.portal_clientes
WHERE user_id IS NOT NULL
ON CONFLICT (user_id, role) DO NOTHING;
