CREATE OR REPLACE FUNCTION public.trg_asaas_charges_clean_name()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  NEW.customer_name := public.fin_clean_customer_name(NEW.customer_name);

  -- Em upserts/syncs, a API pode voltar sem customerName. Nunca apague um nome válido já salvo.
  IF TG_OP = 'UPDATE' AND NEW.customer_name IS NULL THEN
    NEW.customer_name := public.fin_clean_customer_name(OLD.customer_name);
  END IF;

  -- Se ainda não há nome, tenta hidratar pelo cadastro local do cliente Asaas.
  IF NEW.customer_name IS NULL AND NEW.asaas_customer_id IS NOT NULL THEN
    SELECT public.fin_clean_customer_name(name)
      INTO NEW.customer_name
    FROM public.asaas_customers
    WHERE asaas_id = NEW.asaas_customer_id;
  END IF;

  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.sync_asaas_charge_to_fin_lancamento(p_charge_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  ac public.asaas_charges%ROWTYPE;
  status_alvo text;
  nome_alvo text;
  data_pag_alvo date;
  is_pago boolean;
BEGIN
  SELECT * INTO ac FROM public.asaas_charges WHERE id = p_charge_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'asaas_charges id % não encontrado', p_charge_id;
  END IF;

  is_pago := UPPER(COALESCE(ac.status,'')) IN ('RECEIVED','CONFIRMED','RECEIVED_IN_CASH');

  status_alvo := CASE
    WHEN is_pago THEN 'recebido'
    WHEN UPPER(COALESCE(ac.status,'')) IN ('REFUNDED','CANCELLED','CANCELED','DELETED','CHARGEBACK') THEN 'cancelado'
    ELSE 'pendente'
  END;

  -- Atomicidade: se está pago, garante data_pagamento; se não está pago, zera data_pagamento.
  IF is_pago THEN
    data_pag_alvo := COALESCE(ac.payment_date, ac.client_payment_date, CURRENT_DATE);
  ELSE
    data_pag_alvo := NULL;
  END IF;

  -- Nome resiliente: cobrança atual -> cadastro Asaas -> espelho já existente -> cobranças/parcelas irmãs do mesmo cliente.
  nome_alvo := public.fin_clean_customer_name(ac.customer_name);

  IF nome_alvo IS NULL AND ac.asaas_customer_id IS NOT NULL THEN
    SELECT public.fin_clean_customer_name(c.name)
      INTO nome_alvo
    FROM public.asaas_customers c
    WHERE c.asaas_id = ac.asaas_customer_id
    LIMIT 1;
  END IF;

  IF nome_alvo IS NULL THEN
    SELECT public.fin_clean_customer_name(l.cliente_nome)
      INTO nome_alvo
    FROM public.fin_lancamentos l
    WHERE l.asaas_charge_id = ac.asaas_id
      AND public.fin_clean_customer_name(l.cliente_nome) IS NOT NULL
    ORDER BY l.updated_at DESC NULLS LAST, l.created_at DESC NULLS LAST
    LIMIT 1;
  END IF;

  IF nome_alvo IS NULL AND ac.asaas_customer_id IS NOT NULL THEN
    SELECT public.fin_clean_customer_name(COALESCE(l.cliente_nome, c.customer_name))
      INTO nome_alvo
    FROM public.asaas_charges c
    LEFT JOIN public.fin_lancamentos l ON l.asaas_charge_id = c.asaas_id
    WHERE c.asaas_customer_id = ac.asaas_customer_id
      AND public.fin_clean_customer_name(COALESCE(l.cliente_nome, c.customer_name)) IS NOT NULL
    ORDER BY c.created_at ASC
    LIMIT 1;
  END IF;

  INSERT INTO public.fin_lancamentos (
    tipo, descricao, valor, status, data_pagamento, data_vencimento,
    origem, asaas_charge_id, cliente_nome, created_at, updated_at
  ) VALUES (
    'receita',
    COALESCE(ac.description, 'Cobrança Asaas ' || ac.asaas_id),
    ac.value,
    status_alvo,
    data_pag_alvo,
    ac.due_date,
    'asaas',
    ac.asaas_id,
    nome_alvo,
    ac.created_at,
    now()
  )
  ON CONFLICT (asaas_charge_id) WHERE asaas_charge_id IS NOT NULL
  DO UPDATE SET
    status = EXCLUDED.status,
    valor = EXCLUDED.valor,
    data_pagamento = EXCLUDED.data_pagamento,
    data_vencimento = EXCLUDED.data_vencimento,
    descricao = EXCLUDED.descricao,
    cliente_nome = COALESCE(EXCLUDED.cliente_nome, public.fin_lancamentos.cliente_nome),
    updated_at = now()
  WHERE public.fin_lancamentos.origem = 'asaas';

  -- Warn if inconsistent state slips through.
  IF EXISTS (
    SELECT 1 FROM public.fin_lancamentos
    WHERE asaas_charge_id = ac.asaas_id
      AND (
        (data_pagamento IS NOT NULL AND status NOT IN ('recebido','pago'))
        OR (status IN ('recebido','pago') AND data_pagamento IS NULL)
      )
  ) THEN
    RAISE WARNING '[fin-sync] estado inconsistente asaas_charge_id=% status_asaas=% status_alvo=% data_pag_alvo=%',
      ac.asaas_id, ac.status, status_alvo, data_pag_alvo;
  END IF;
END;
$function$;