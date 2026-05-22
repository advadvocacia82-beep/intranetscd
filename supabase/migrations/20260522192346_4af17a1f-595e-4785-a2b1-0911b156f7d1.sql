CREATE OR REPLACE FUNCTION public.get_drive_connection_status(_user_id uuid DEFAULT NULL)
 RETURNS TABLE(connected boolean, email text, folder_id text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_uid uuid := COALESCE(_user_id, auth.uid());
BEGIN
  IF v_uid IS NULL OR NOT public.is_approved(v_uid) THEN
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
$function$;