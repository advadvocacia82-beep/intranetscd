-- Trigger function: bloqueia UPDATE/INSERT que defina advbox_id inválido (<=0 ou não inteiro)
CREATE OR REPLACE FUNCTION public.advbox_map_validate_id()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  -- NULL é permitido apenas no INSERT inicial (stub) ou se a linha já era NULL
  IF NEW.advbox_id IS NOT NULL THEN
    IF NEW.advbox_id <= 0 THEN
      RAISE EXCEPTION 'advbox_id deve ser um inteiro positivo (recebido: %)', NEW.advbox_id
        USING ERRCODE = 'check_violation';
    END IF;
  ELSE
    -- Bloqueia UPDATE que tenta voltar para NULL após já ter sido preenchido
    IF TG_OP = 'UPDATE' AND OLD.advbox_id IS NOT NULL THEN
      RAISE EXCEPTION 'advbox_id é obrigatório: não é permitido remover um mapeamento já preenchido'
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;

  -- Trim do nome
  NEW.nome := btrim(coalesce(NEW.nome, ''));
  IF NEW.nome = '' THEN
    RAISE EXCEPTION 'nome é obrigatório' USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END;
$$;

-- Aplica em todas as 4 tabelas
DO $$
DECLARE t TEXT;
BEGIN
  FOR t IN SELECT unnest(ARRAY[
    'advbox_categories_map',
    'advbox_cost_centers_map',
    'advbox_bank_accounts_map',
    'advbox_users_map'
  ]) LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_%1$s_validate_id ON public.%1$s;', t);
    EXECUTE format(
      'CREATE TRIGGER trg_%1$s_validate_id BEFORE INSERT OR UPDATE ON public.%1$s
       FOR EACH ROW EXECUTE FUNCTION public.advbox_map_validate_id();',
      t
    );
  END LOOP;
END $$;