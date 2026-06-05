-- FASE 5 FINANCEIRO

ALTER TABLE public.asaas_charges ALTER COLUMN customer_name DROP NOT NULL;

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
BEGIN
  SELECT * INTO ac FROM public.asaas_charges WHERE id = p_charge_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'asaas_charges id % não encontrado', p_charge_id;
  END IF;

  status_alvo := CASE
    WHEN ac.status IN ('RECEIVED', 'CONFIRMED') THEN 'pago'
    WHEN ac.status IN ('REFUNDED', 'CANCELLED', 'DELETED') THEN 'cancelado'
    ELSE 'pendente'
  END;

  nome_alvo := NULLIF(NULLIF(btrim(coalesce(ac.customer_name,'')), ''), '—');

  INSERT INTO public.fin_lancamentos (
    tipo, descricao, valor, status, data_pagamento, data_vencimento,
    origem, asaas_charge_id, cliente_nome, created_at, updated_at
  ) VALUES (
    'receita',
    COALESCE(ac.description, 'Cobrança Asaas ' || ac.asaas_id),
    ac.value,
    status_alvo,
    ac.payment_date,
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
    cliente_nome = EXCLUDED.cliente_nome,
    updated_at = now()
  WHERE public.fin_lancamentos.origem = 'asaas';
END;
$function$;

UPDATE public.fin_lancamentos fl
SET data_vencimento = ac.due_date, updated_at = now()
FROM public.asaas_charges ac
WHERE fl.asaas_charge_id = ac.asaas_id
  AND fl.origem = 'asaas'
  AND fl.data_vencimento IS NULL
  AND ac.due_date IS NOT NULL;

UPDATE public.asaas_charges SET customer_name = NULL WHERE customer_name = '—';
UPDATE public.fin_lancamentos SET cliente_nome = NULL WHERE origem='asaas' AND cliente_nome = '—';