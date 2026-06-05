DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_indexes
    WHERE schemaname = 'public'
      AND tablename = 'fin_lancamentos'
      AND indexdef ILIKE 'CREATE UNIQUE INDEX%ON public.fin_lancamentos% (asaas_charge_id)%'
      AND indexdef ILIKE '%WHERE (asaas_charge_id IS NOT NULL)%'
  ) THEN
    CREATE UNIQUE INDEX idx_fin_lancamentos_asaas_charge_id_unique
      ON public.fin_lancamentos (asaas_charge_id)
      WHERE asaas_charge_id IS NOT NULL;
  END IF;
END
$$;

CREATE OR REPLACE FUNCTION public.sync_asaas_charge_to_fin_lancamento(p_charge_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  ac public.asaas_charges%ROWTYPE;
  status_alvo text;
BEGIN
  SELECT *
  INTO ac
  FROM public.asaas_charges
  WHERE id = p_charge_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'asaas_charges id % não encontrado', p_charge_id;
  END IF;

  status_alvo := CASE
    WHEN ac.status IN ('RECEIVED', 'CONFIRMED') THEN 'pago'
    WHEN ac.status IN ('REFUNDED', 'CANCELLED', 'DELETED') THEN 'cancelado'
    ELSE 'pendente'
  END;

  INSERT INTO public.fin_lancamentos (
    tipo,
    descricao,
    valor,
    status,
    data_pagamento,
    origem,
    asaas_charge_id,
    cliente_nome,
    created_at,
    updated_at
  )
  VALUES (
    'receita',
    COALESCE(ac.description, 'Cobrança Asaas ' || ac.asaas_id),
    ac.value,
    status_alvo,
    ac.payment_date,
    'asaas',
    ac.asaas_id,
    ac.customer_name,
    ac.created_at,
    now()
  )
  ON CONFLICT (asaas_charge_id)
  WHERE asaas_charge_id IS NOT NULL
  DO UPDATE SET
    status = EXCLUDED.status,
    valor = EXCLUDED.valor,
    data_pagamento = EXCLUDED.data_pagamento,
    descricao = EXCLUDED.descricao,
    cliente_nome = EXCLUDED.cliente_nome,
    updated_at = now()
  WHERE public.fin_lancamentos.origem = 'asaas';
END;
$$;

CREATE OR REPLACE FUNCTION public.trg_sync_asaas_charge_to_fin()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'UPDATE'
     AND NEW.status IS NOT DISTINCT FROM OLD.status
     AND NEW.payment_date IS NOT DISTINCT FROM OLD.payment_date
     AND NEW.value IS NOT DISTINCT FROM OLD.value THEN
    RETURN NEW;
  END IF;

  PERFORM public.sync_asaas_charge_to_fin_lancamento(NEW.id);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_asaas_charge_to_fin ON public.asaas_charges;

CREATE TRIGGER trg_sync_asaas_charge_to_fin
AFTER INSERT OR UPDATE ON public.asaas_charges
FOR EACH ROW
EXECUTE FUNCTION public.trg_sync_asaas_charge_to_fin();

DO $$
DECLARE
  r record;
  cnt int := 0;
BEGIN
  FOR r IN
    SELECT id
    FROM public.asaas_charges
    WHERE status IN ('RECEIVED', 'CONFIRMED', 'PENDING', 'OVERDUE', 'REFUNDED', 'CANCELLED', 'DELETED')
  LOOP
    PERFORM public.sync_asaas_charge_to_fin_lancamento(r.id);
    cnt := cnt + 1;
  END LOOP;

  RAISE NOTICE 'Backfilled % charges', cnt;
END
$$;