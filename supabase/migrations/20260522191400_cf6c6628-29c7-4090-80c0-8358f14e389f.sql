
CREATE TABLE IF NOT EXISTS public.system_integrations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider text NOT NULL UNIQUE,
  access_token text,
  refresh_token text,
  expires_at timestamptz,
  folder_id text,
  connected_email text,
  connected_by_user_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.system_integrations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins manage system_integrations" ON public.system_integrations;
CREATE POLICY "Admins manage system_integrations"
ON public.system_integrations
FOR ALL
TO authenticated
USING (public.has_role(auth.uid(), 'admin'))
WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE OR REPLACE TRIGGER trg_system_integrations_updated
BEFORE UPDATE ON public.system_integrations
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE OR REPLACE FUNCTION public.get_drive_connection_status()
RETURNS TABLE(connected boolean, email text, folder_id text)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_approved(auth.uid()) THEN
    RETURN QUERY SELECT false, NULL::text, NULL::text;
    RETURN;
  END IF;
  RETURN QUERY
    SELECT (si.refresh_token IS NOT NULL), si.connected_email, si.folder_id
    FROM public.system_integrations si
    WHERE si.provider = 'google_drive'
    LIMIT 1;
  IF NOT FOUND THEN
    RETURN QUERY SELECT false, NULL::text, NULL::text;
  END IF;
END;
$$;

-- Migra primeira conexão existente (se houver) para a nova tabela global
INSERT INTO public.system_integrations (provider, access_token, refresh_token, expires_at, connected_by_user_id)
SELECT 'google_drive', access_token, refresh_token, expires_at, user_id
FROM public.google_drive_tokens
ORDER BY created_at ASC
LIMIT 1
ON CONFLICT (provider) DO NOTHING;
