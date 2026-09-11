CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_kind text := 'colaborador';
  v_full_name text;
BEGIN
  IF COALESCE(NEW.raw_user_meta_data->>'user_kind', NEW.raw_user_meta_data->>'tipo') = 'cliente'
     OR (NEW.raw_user_meta_data->>'portal_cliente') IN ('true','1')
     OR EXISTS (SELECT 1 FROM public.portal_clientes c WHERE c.user_id = NEW.id)
  THEN
    v_kind := 'cliente';
  END IF;

  v_full_name := COALESCE(
    NULLIF(BTRIM(NEW.raw_user_meta_data->>'full_name'), ''),
    NULLIF(BTRIM(NEW.raw_user_meta_data->>'name'), ''),
    NULLIF(BTRIM(NEW.raw_user_meta_data->>'display_name'), ''),
    NULLIF(split_part(COALESCE(NEW.email, ''), '@', 1), '')
  );

  INSERT INTO public.profiles (
    user_id, full_name, birth_date, join_date, phone, cpf, cep, address,
    address_number, complement, neighborhood, city, state, approved, user_kind
  ) VALUES (
    NEW.id, v_full_name,
    NULLIF(NEW.raw_user_meta_data->>'birth_date', '')::date,
    NULLIF(NEW.raw_user_meta_data->>'join_date', '')::date,
    NULLIF(NEW.raw_user_meta_data->>'phone', ''),
    NULLIF(NEW.raw_user_meta_data->>'cpf', ''),
    NULLIF(NEW.raw_user_meta_data->>'cep', ''),
    NULLIF(NEW.raw_user_meta_data->>'address', ''),
    NULLIF(NEW.raw_user_meta_data->>'address_number', ''),
    NULLIF(NEW.raw_user_meta_data->>'complement', ''),
    NULLIF(NEW.raw_user_meta_data->>'neighborhood', ''),
    NULLIF(NEW.raw_user_meta_data->>'city', ''),
    NULLIF(NEW.raw_user_meta_data->>'state', ''),
    CASE WHEN lower(COALESCE(NEW.email, '')) = 'suelip.dias123@gmail.com' THEN true ELSE false END,
    v_kind
  )
  ON CONFLICT (user_id) DO UPDATE SET
    full_name = COALESCE(NULLIF(public.profiles.full_name, ''), EXCLUDED.full_name),
    updated_at = now();

  IF lower(COALESCE(NEW.email, '')) = 'suelip.dias123@gmail.com' THEN
    INSERT INTO public.user_roles (user_id, role)
    VALUES (NEW.id, 'admin')
    ON CONFLICT (user_id, role) DO NOTHING;
  END IF;

  RETURN NEW;
END;
$$;

UPDATE public.whatsapp_conversations
SET contact_phone = NULL,
    updated_at = now()
WHERE sector = 'atendimento'
  AND COALESCE(is_group, false) = false
  AND NULLIF(contact_lid, '') IS NOT NULL
  AND contact_phone = contact_lid
  AND length(regexp_replace(contact_lid, '[^0-9]', '', 'g')) > 13;
