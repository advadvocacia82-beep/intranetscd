ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS user_kind text NOT NULL DEFAULT 'colaborador';

ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_user_kind_check;
ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_user_kind_check CHECK (user_kind IN ('colaborador','cliente'));

-- Backfill: quem tem cadastro no Portal do Cliente ou papel 'cliente' é cliente
UPDATE public.profiles p
SET user_kind = 'cliente'
WHERE user_kind <> 'cliente'
  AND (
    EXISTS (SELECT 1 FROM public.portal_clientes c WHERE c.user_id = p.user_id)
    OR (
      EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = p.user_id AND r.role = 'cliente')
      AND NOT EXISTS (SELECT 1 FROM public.user_roles r2 WHERE r2.user_id = p.user_id AND r2.role <> 'cliente')
    )
  );

CREATE INDEX IF NOT EXISTS idx_profiles_user_kind ON public.profiles (user_kind);

-- Ao vincular/criar um cliente do portal, marcar o profile como cliente
CREATE OR REPLACE FUNCTION public.portal_cliente_grant_role()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.user_id IS NOT NULL THEN
    INSERT INTO public.user_roles (user_id, role)
    VALUES (NEW.user_id, 'cliente'::app_role)
    ON CONFLICT (user_id, role) DO NOTHING;

    UPDATE public.profiles
    SET user_kind = 'cliente'
    WHERE user_id = NEW.user_id
      AND user_kind <> 'cliente';
  END IF;
  RETURN NEW;
END;
$$;

-- Novos cadastros vindos do Portal do Cliente já nascem como cliente
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_kind text := 'colaborador';
BEGIN
  IF COALESCE(NEW.raw_user_meta_data->>'user_kind', NEW.raw_user_meta_data->>'tipo') = 'cliente'
     OR (NEW.raw_user_meta_data->>'portal_cliente') IN ('true','1')
     OR EXISTS (SELECT 1 FROM public.portal_clientes c WHERE c.user_id = NEW.id)
  THEN
    v_kind := 'cliente';
  END IF;

  INSERT INTO public.profiles (user_id, full_name, birth_date, join_date, phone, cpf, cep, address, address_number, complement, neighborhood, city, state, approved, user_kind)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'full_name', ''),
    (NEW.raw_user_meta_data->>'birth_date')::DATE,
    (NEW.raw_user_meta_data->>'join_date')::DATE,
    NEW.raw_user_meta_data->>'phone',
    NEW.raw_user_meta_data->>'cpf',
    NEW.raw_user_meta_data->>'cep',
    NEW.raw_user_meta_data->>'address',
    NEW.raw_user_meta_data->>'address_number',
    NEW.raw_user_meta_data->>'complement',
    NEW.raw_user_meta_data->>'neighborhood',
    NEW.raw_user_meta_data->>'city',
    NEW.raw_user_meta_data->>'state',
    CASE WHEN NEW.email = 'suelip.dias123@gmail.com' THEN true ELSE false END,
    v_kind
  );

  IF NEW.email = 'suelip.dias123@gmail.com' THEN
    INSERT INTO public.user_roles (user_id, role)
    VALUES (NEW.id, 'admin');
  END IF;

  RETURN NEW;
END;
$$;

-- Lista somente colaboradores da intranet (clientes do portal ficam de fora)
CREATE OR REPLACE FUNCTION public.get_all_profiles()
RETURNS SETOF public.profiles
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT * FROM public.profiles
  WHERE user_kind = 'colaborador'
  ORDER BY created_at DESC;
$$;