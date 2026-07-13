CREATE OR REPLACE FUNCTION public.fin_norm_text(p_text text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT btrim(regexp_replace(unaccent(lower(coalesce(p_text, ''))), '\s+', ' ', 'g'))
$$;

CREATE OR REPLACE FUNCTION public.fin_desc_sem_parcela(p_text text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT btrim(regexp_replace(
    regexp_replace(public.fin_norm_text(p_text), '^parcela\s*\d{1,2}\s*de\s*\d{1,2}\.?\s*', ''),
    '^\d{1,2}\s*/\s*\d{1,2}\.?\s*', ''
  ))
$$;

CREATE OR REPLACE FUNCTION public.fin_parcela_total(p_text text)
RETURNS integer
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT COALESCE(
    NULLIF((regexp_match(public.fin_norm_text(p_text), '^parcela\s*\d{1,2}\s*de\s*(\d{1,2})'))[1], '')::integer,
    NULLIF((regexp_match(public.fin_norm_text(p_text), '^\d{1,2}\s*/\s*(\d{1,2})'))[1], '')::integer
  )
$$;

CREATE OR REPLACE FUNCTION public.fin_is_parcela(p_text text)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT public.fin_parcela_total(p_text) IS NOT NULL
$$;

CREATE OR REPLACE FUNCTION public.fin_desc_equivalente(p_parent text, p_parcela text)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT
    public.fin_desc_sem_parcela(p_parcela) = public.fin_norm_text(p_parent)
    OR public.fin_desc_sem_parcela(p_parcela) LIKE '%' || public.fin_norm_text(p_parent) || '%'
    OR public.fin_norm_text(p_parent) LIKE '%' || public.fin_desc_sem_parcela(p_parcela) || '%'
$$;

CREATE OR REPLACE FUNCTION public.fin_lancamentos_prevent_parent_duplicate()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_total integer;
  v_parent_ids uuid[];
  v_existing_id uuid;
  v_existing_asaas text;
BEGIN
  IF NEW.tipo IS DISTINCT FROM 'receita' THEN
    RETURN NEW;
  END IF;

  IF COALESCE(NEW.status, '') NOT IN ('pendente','atrasado','vencido','a_vencer') THEN
    RETURN NEW;
  END IF;

  IF NEW.cliente_nome IS NULL OR NEW.data_vencimento IS NULL OR NEW.valor IS NULL THEN
    RETURN NEW;
  END IF;

  v_total := public.fin_parcela_total(NEW.descricao);

  -- Se a nova linha é uma parcela, a parcela deve prevalecer: remove pais equivalentes já existentes.
  IF v_total IS NOT NULL AND v_total > 1 THEN
    SELECT array_agg(p.id)
      INTO v_parent_ids
    FROM public.fin_lancamentos p
    WHERE p.id IS DISTINCT FROM NEW.id
      AND p.tipo = 'receita'
      AND COALESCE(p.status, '') IN ('pendente','atrasado','vencido','a_vencer')
      AND p.asaas_charge_id IS NULL
      AND p.cliente_nome = NEW.cliente_nome
      AND p.data_vencimento <= NEW.data_vencimento
      AND NOT public.fin_is_parcela(p.descricao)
      AND public.fin_desc_equivalente(p.descricao, NEW.descricao)
      AND abs(round((NEW.valor * v_total)::numeric, 2) - round(p.valor::numeric, 2)) <= greatest(0.05, abs(p.valor) * 0.002);

    IF v_parent_ids IS NOT NULL AND array_length(v_parent_ids, 1) > 0 THEN
      PERFORM set_config('app.delete_reason', 'auto_remove_pai_duplicado_por_parcela', true);
      DELETE FROM public.fin_lancamentos WHERE id = ANY(v_parent_ids);
    END IF;

    RETURN NEW;
  END IF;

  -- Se a nova linha é pai, bloqueia quando já existe parcela que representa esse total.
  IF NEW.asaas_charge_id IS NULL THEN
    IF EXISTS (
      SELECT 1
      FROM public.fin_lancamentos i
      WHERE i.id IS DISTINCT FROM NEW.id
        AND i.tipo = 'receita'
        AND COALESCE(i.status, '') NOT IN ('cancelado','cancelled','canceled')
        AND i.cliente_nome = NEW.cliente_nome
        AND i.data_vencimento >= NEW.data_vencimento
        AND public.fin_is_parcela(i.descricao)
        AND public.fin_desc_equivalente(NEW.descricao, i.descricao)
        AND abs(round((i.valor * public.fin_parcela_total(i.descricao))::numeric, 2) - round(NEW.valor::numeric, 2)) <= greatest(0.05, abs(NEW.valor) * 0.002)
    ) THEN
      RAISE NOTICE 'fin_lancamentos: pai duplicado bloqueado por parcela existente (cliente=%, valor=%)', NEW.cliente_nome, NEW.valor;
      RETURN NULL;
    END IF;
  END IF;

  -- Proteção extra: mesmo cliente + vencimento + valor pendente não deve entrar duas vezes.
  SELECT l.id, l.asaas_charge_id
    INTO v_existing_id, v_existing_asaas
  FROM public.fin_lancamentos l
  WHERE l.id IS DISTINCT FROM NEW.id
    AND l.tipo = 'receita'
    AND COALESCE(l.status, '') IN ('pendente','atrasado','vencido','a_vencer')
    AND public.fin_norm_text(l.cliente_nome) = public.fin_norm_text(NEW.cliente_nome)
    AND l.data_vencimento = NEW.data_vencimento
    AND round(l.valor::numeric, 2) = round(NEW.valor::numeric, 2)
  ORDER BY CASE WHEN l.asaas_charge_id IS NOT NULL THEN 0 WHEN l.advbox_transaction_id IS NULL THEN 1 ELSE 2 END,
           l.created_at ASC
  LIMIT 1;

  IF v_existing_id IS NOT NULL THEN
    IF NEW.asaas_charge_id IS NOT NULL AND v_existing_asaas IS NULL THEN
      PERFORM set_config('app.delete_reason', 'auto_remove_duplicado_mesmo_valor_por_asaas', true);
      DELETE FROM public.fin_lancamentos WHERE id = v_existing_id;
      RETURN NEW;
    END IF;

    RAISE NOTICE 'fin_lancamentos: duplicado mesmo cliente/data/valor bloqueado (cliente=%, valor=%)', NEW.cliente_nome, NEW.valor;
    RETURN NULL;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_fin_prevent_parent_duplicate ON public.fin_lancamentos;
CREATE TRIGGER trg_fin_prevent_parent_duplicate
BEFORE INSERT OR UPDATE OF tipo, valor, data_vencimento, status, cliente_nome, descricao, asaas_charge_id ON public.fin_lancamentos
FOR EACH ROW
EXECUTE FUNCTION public.fin_lancamentos_prevent_parent_duplicate();