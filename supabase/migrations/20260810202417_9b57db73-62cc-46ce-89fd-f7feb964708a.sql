CREATE OR REPLACE FUNCTION public.fin_lancamentos_block_valor_total()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_qtd integer;
  v_ativos integer;
  v_soma numeric;
  v_max numeric;
BEGIN
  IF NEW.asaas_charge_id IS NOT NULL
     OR NEW.tipo <> 'receita'
     OR NEW.cliente_nome IS NULL
     OR COALESCE(NEW.valor, 0) <= 0
     OR public.fin_norm_text(NEW.descricao) = '' THEN
    RETURN NEW;
  END IF;

  SELECT g.qtd, g.ativos, g.soma, g.maior
    INTO v_qtd, v_ativos, v_soma, v_max
  FROM (
    SELECT
      a.raw_payload->>'installment' AS installment_id,
      COUNT(*) AS qtd,
      COUNT(*) FILTER (
        WHERE UPPER(COALESCE(a.status, '')) NOT IN
          ('DELETED','CANCELLED','CANCELED','REFUNDED','CHARGEBACK')
      ) AS ativos,
      SUM(a.value) AS soma,
      MAX(a.value) AS maior,
      public.fin_desc_sem_parcela(MIN(a.description)) AS descricao_base
    FROM public.asaas_charges a
    WHERE a.raw_payload->>'installment' IS NOT NULL
      AND public.fin_norm_text(a.customer_name) = public.fin_norm_text(NEW.cliente_nome)
    GROUP BY a.raw_payload->>'installment'
    HAVING COUNT(*) >= 2
       AND ABS(SUM(a.value) - NEW.valor) <= 0.05
       AND MAX(a.value) < NEW.valor
  ) g
  WHERE public.fin_desc_equivalente(NEW.descricao, g.descricao_base)
  ORDER BY g.ativos DESC, g.qtd DESC
  LIMIT 1;

  IF COALESCE(v_qtd, 0) >= 2 AND COALESCE(v_ativos, 0) > 0 THEN
    RAISE EXCEPTION 'Valor % corresponde ao TOTAL das % parcelas reais do Asaas de %. Grave somente cada parcela.',
      NEW.valor, v_qtd, NEW.cliente_nome
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.fin_neutralizar_totais_parcelamento()
RETURNS TABLE(totais_marcados integer, fantasmas_marcados integer)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_totais integer := 0;
  v_fantasmas integer := 0;
BEGIN
  WITH grupos_asaas AS (
    SELECT
      a.raw_payload->>'installment' AS installment_id,
      public.fin_norm_text(a.customer_name) AS cliente_chave,
      public.fin_desc_sem_parcela(MIN(a.description)) AS descricao_base,
      COUNT(*) AS qtd_parcelas,
      COUNT(*) FILTER (
        WHERE UPPER(COALESCE(a.status, '')) NOT IN
          ('DELETED','CANCELLED','CANCELED','REFUNDED','CHARGEBACK')
      ) AS parcelas_ativas,
      SUM(a.value) AS soma_parcelas,
      MAX(a.value) AS maior_parcela
    FROM public.asaas_charges a
    WHERE a.raw_payload->>'installment' IS NOT NULL
    GROUP BY a.raw_payload->>'installment', public.fin_norm_text(a.customer_name)
    HAVING COUNT(*) >= 2
  ), candidatos AS (
    SELECT DISTINCT ON (p.id)
      p.id, p.advbox_transaction_id, p.cliente_nome, p.valor, p.data_vencimento
    FROM public.fin_lancamentos p
    JOIN grupos_asaas g
      ON g.cliente_chave = public.fin_norm_text(p.cliente_nome)
     AND g.cliente_chave <> ''
     AND g.parcelas_ativas > 0
     AND ABS(g.soma_parcelas - p.valor) <= 0.05
     AND g.maior_parcela < p.valor
     AND public.fin_norm_text(p.descricao) <> ''
     AND public.fin_desc_equivalente(p.descricao, g.descricao_base)
    WHERE p.deleted_at IS NULL
      AND p.tipo = 'receita'
      AND p.asaas_charge_id IS NULL
      AND p.valor > 0
    ORDER BY p.id, g.parcelas_ativas DESC, g.qtd_parcelas DESC
  ), marcados AS (
    UPDATE public.fin_lancamentos l
       SET deleted_at = now(),
           status = 'cancelado',
           deleted_reason = 'valor total do parcelamento (parcelas reais Asaas existentes)',
           updated_at = now()
      FROM candidatos c
     WHERE l.id = c.id
    RETURNING c.advbox_transaction_id, c.cliente_nome, c.valor, c.data_vencimento, l.id
  ), registrados AS (
    INSERT INTO public.fin_sync_exclusions
      (source, external_id, reason, cliente_nome, valor, data_referencia, lancamento_id)
    SELECT 'advbox', m.advbox_transaction_id,
           'valor total do parcelamento', m.cliente_nome, m.valor, m.data_vencimento, m.id
      FROM marcados m
     WHERE m.advbox_transaction_id IS NOT NULL
    ON CONFLICT (source, external_id) DO NOTHING
    RETURNING 1
  )
  SELECT COUNT(*) INTO v_totais FROM marcados;

  UPDATE public.fin_lancamentos
     SET deleted_at = now(),
         status = 'cancelado',
         deleted_reason = 'lançamento Asaas sem cobrança vinculada (fantasma)',
         updated_at = now()
   WHERE deleted_at IS NULL
     AND origem = 'asaas'
     AND asaas_charge_id IS NULL;
  GET DIAGNOSTICS v_fantasmas = ROW_COUNT;

  RETURN QUERY SELECT v_totais, v_fantasmas;
END;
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
  data_pag_alvo := CASE WHEN is_pago THEN COALESCE(ac.payment_date, ac.client_payment_date, CURRENT_DATE) ELSE NULL END;
  nome_alvo := public.fin_clean_customer_name(ac.customer_name);

  IF nome_alvo IS NULL AND ac.asaas_customer_id IS NOT NULL THEN
    SELECT public.fin_clean_customer_name(c.name) INTO nome_alvo
    FROM public.asaas_customers c WHERE c.asaas_id = ac.asaas_customer_id LIMIT 1;
  END IF;
  IF nome_alvo IS NULL THEN
    SELECT public.fin_clean_customer_name(l.cliente_nome) INTO nome_alvo
    FROM public.fin_lancamentos l
    WHERE l.asaas_charge_id = ac.asaas_id
      AND public.fin_clean_customer_name(l.cliente_nome) IS NOT NULL
    ORDER BY l.updated_at DESC NULLS LAST, l.created_at DESC NULLS LAST LIMIT 1;
  END IF;
  IF nome_alvo IS NULL AND ac.asaas_customer_id IS NOT NULL THEN
    SELECT public.fin_clean_customer_name(COALESCE(l.cliente_nome, c.customer_name)) INTO nome_alvo
    FROM public.asaas_charges c
    LEFT JOIN public.fin_lancamentos l ON l.asaas_charge_id = c.asaas_id
    WHERE c.asaas_customer_id = ac.asaas_customer_id
      AND public.fin_clean_customer_name(COALESCE(l.cliente_nome, c.customer_name)) IS NOT NULL
    ORDER BY c.created_at ASC LIMIT 1;
  END IF;

  INSERT INTO public.fin_lancamentos (
    tipo, descricao, valor, status, data_pagamento, data_vencimento,
    origem, asaas_charge_id, cliente_nome, created_at, updated_at
  ) VALUES (
    'receita', COALESCE(ac.description, 'Cobrança Asaas ' || ac.asaas_id), ac.value,
    status_alvo, data_pag_alvo, ac.due_date, 'asaas', ac.asaas_id, nome_alvo,
    ac.created_at, now()
  )
  ON CONFLICT (asaas_charge_id) WHERE asaas_charge_id IS NOT NULL
  DO UPDATE SET
    status = EXCLUDED.status,
    valor = EXCLUDED.valor,
    data_pagamento = EXCLUDED.data_pagamento,
    data_vencimento = EXCLUDED.data_vencimento,
    descricao = EXCLUDED.descricao,
    cliente_nome = COALESCE(EXCLUDED.cliente_nome, public.fin_lancamentos.cliente_nome),
    deleted_at = NULL,
    deleted_by = NULL,
    deleted_reason = NULL,
    updated_at = now()
  WHERE public.fin_lancamentos.origem = 'asaas';

  IF ac.raw_payload->>'installment' IS NOT NULL THEN
    PERFORM * FROM public.fin_neutralizar_totais_parcelamento();
  END IF;
END;
$$;

SELECT * FROM public.fin_neutralizar_totais_parcelamento();