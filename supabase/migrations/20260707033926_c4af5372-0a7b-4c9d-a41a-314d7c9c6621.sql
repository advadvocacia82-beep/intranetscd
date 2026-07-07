
-- Fix sync function to atomically handle payment status + payment_date, including RECEIVED_IN_CASH and reversions.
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
    WHEN UPPER(COALESCE(ac.status,'')) IN ('REFUNDED','CANCELLED','DELETED','CHARGEBACK') THEN 'cancelado'
    ELSE 'pendente'
  END;

  -- Atomicidade: se está pago, garante data_pagamento; se não está pago, zera data_pagamento
  IF is_pago THEN
    data_pag_alvo := COALESCE(ac.payment_date, ac.client_payment_date, CURRENT_DATE);
  ELSE
    data_pag_alvo := NULL;
  END IF;

  nome_alvo := NULLIF(NULLIF(btrim(coalesce(ac.customer_name,'')), ''), '—');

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

  -- Warn if inconsistent state slips through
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

-- Limpeza dos 2 registros já inconsistentes:
-- 1) cancelado com data_pagamento -> limpa data_pagamento
UPDATE public.fin_lancamentos
   SET data_pagamento = NULL, updated_at = now()
 WHERE status = 'cancelado' AND data_pagamento IS NOT NULL;

-- 2) manual pago sem data_pagamento -> usa created_at (fallback)
UPDATE public.fin_lancamentos
   SET data_pagamento = COALESCE(data_pagamento, data_vencimento, created_at::date), updated_at = now()
 WHERE status IN ('recebido','pago') AND data_pagamento IS NULL;

-- Re-sincroniza asaas_charges pagas cujos lançamentos ainda estão em aberto (defesa em profundidade)
DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT c.id FROM public.asaas_charges c
    JOIN public.fin_lancamentos l ON l.asaas_charge_id = c.asaas_id
    WHERE UPPER(c.status) IN ('RECEIVED','CONFIRMED','RECEIVED_IN_CASH')
      AND l.status IN ('pendente','atrasado','vencido','a_vencer')
  LOOP
    PERFORM public.sync_asaas_charge_to_fin_lancamento(r.id);
  END LOOP;
END $$;
