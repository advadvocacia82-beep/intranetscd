CREATE OR REPLACE FUNCTION public.fin_conferencia_clientes()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_asaas int := 0;
  v_advbox_cli int := 0;
  v_advbox_law int := 0;
  v_advbox_tx int := 0;
  v_funcionario int := 0;
  v_descricao int := 0;
  v_escritorio int := 0;
  v_status int := 0;
  v_pendentes int := 0;
BEGIN
  -- 0) nome do escritório / placeholder nunca permanece gravado
  UPDATE fin_lancamentos l
     SET cliente_nome = NULL
   WHERE l.deleted_at IS NULL
     AND COALESCE(l.cliente_nome_manual, false) = false
     AND l.cliente_nome IS NOT NULL
     AND fin_nome_cliente_invalido(l.cliente_nome);
  GET DIAGNOSTICS v_escritorio = ROW_COUNT;

  -- 1) FONTE PRIMÁRIA: cobrança do Asaas
  UPDATE fin_lancamentos l
     SET cliente_nome = c.customer_name, updated_at = now()
    FROM asaas_charges c
   WHERE l.asaas_charge_id = c.asaas_id
     AND l.deleted_at IS NULL
     AND COALESCE(l.cliente_nome_manual, false) = false
     AND fin_nome_cliente_invalido(l.cliente_nome)
     AND NOT fin_nome_cliente_invalido(c.customer_name);
  GET DIAGNOSTICS v_asaas = ROW_COUNT;

  UPDATE fin_lancamentos l
     SET cliente_nome = cu.name, updated_at = now()
    FROM asaas_charges c
    JOIN asaas_customers cu ON cu.asaas_id = c.asaas_customer_id
   WHERE l.asaas_charge_id = c.asaas_id
     AND l.deleted_at IS NULL
     AND COALESCE(l.cliente_nome_manual, false) = false
     AND fin_nome_cliente_invalido(l.cliente_nome)
     AND NOT fin_nome_cliente_invalido(cu.name);

  -- 2) cliente do ADVBox
  UPDATE fin_lancamentos l
     SET cliente_nome = ac.name, updated_at = now()
    FROM advbox_clients ac
   WHERE ac.advbox_id = COALESCE(l.cliente_advbox_id, l.advbox_customer_id)
     AND l.deleted_at IS NULL
     AND COALESCE(l.cliente_nome_manual, false) = false
     AND fin_nome_cliente_invalido(l.cliente_nome)
     AND NOT fin_nome_cliente_invalido(ac.name);
  GET DIAGNOSTICS v_advbox_cli = ROW_COUNT;

  -- 3) movimentação bruta do ADVBox
  UPDATE fin_lancamentos l
     SET cliente_nome = btrim(s.advbox_data->>'name'), updated_at = now()
    FROM advbox_financial_sync s
   WHERE s.advbox_transaction_id = l.advbox_transaction_id
     AND l.deleted_at IS NULL
     AND COALESCE(l.cliente_nome_manual, false) = false
     AND fin_nome_cliente_invalido(l.cliente_nome)
     AND NOT fin_nome_cliente_invalido(s.advbox_data->>'name');
  GET DIAGNOSTICS v_advbox_tx = ROW_COUNT;

  -- 4) processo do ADVBox (vínculo direto ou processo_id numérico)
  UPDATE fin_lancamentos l
     SET cliente_nome = al.customer_name, updated_at = now()
    FROM advbox_lawsuits al
   WHERE al.advbox_id = COALESCE(l.lawsuit_advbox_id,
                                 CASE WHEN l.processo_id ~ '^[0-9]+$' THEN l.processo_id::bigint END)
     AND l.deleted_at IS NULL
     AND COALESCE(l.cliente_nome_manual, false) = false
     AND fin_nome_cliente_invalido(l.cliente_nome)
     AND NOT fin_nome_cliente_invalido(al.customer_name);
  GET DIAGNOSTICS v_advbox_law = ROW_COUNT;

  -- 5) contraparte real de despesas internas
  UPDATE fin_lancamentos l
     SET cliente_nome = btrim(COALESCE(NULLIF(btrim(l.funcionario_nome), ''),
                                       NULLIF(btrim(l.beneficiario), ''),
                                       NULLIF(btrim(l.responsavel), ''))),
         updated_at = now()
   WHERE l.deleted_at IS NULL
     AND COALESCE(l.cliente_nome_manual, false) = false
     AND fin_nome_cliente_invalido(l.cliente_nome)
     AND NOT fin_nome_cliente_invalido(
           COALESCE(NULLIF(btrim(l.funcionario_nome), ''),
                    NULLIF(btrim(l.beneficiario), ''),
                    NULLIF(btrim(l.responsavel), '')));
  GET DIAGNOSTICS v_funcionario = ROW_COUNT;

  -- 6) nome do cliente reconhecido dentro da descrição (ADVBox + Asaas)
  WITH nomes AS (
    SELECT DISTINCT btrim(name) AS nome
      FROM (SELECT name FROM advbox_clients
            UNION ALL SELECT name FROM asaas_customers) x
     WHERE name IS NOT NULL
       AND NOT fin_nome_cliente_invalido(name)
       AND array_length(regexp_split_to_array(btrim(name), '\s+'), 1) >= 2
       AND length(btrim(name)) >= 10
  ), alvos AS (
    SELECT l.id, l.descricao
      FROM fin_lancamentos l
     WHERE l.deleted_at IS NULL
       AND COALESCE(l.cliente_nome_manual, false) = false
       AND fin_nome_cliente_invalido(l.cliente_nome)
       AND l.descricao IS NOT NULL
  ), matches AS (
    SELECT a.id, n.nome,
           row_number() OVER (PARTITION BY a.id ORDER BY length(n.nome) DESC) AS rn
      FROM alvos a
      JOIN nomes n
        ON upper(unaccent(a.descricao)) LIKE '%' || upper(unaccent(n.nome)) || '%'
  )
  UPDATE fin_lancamentos l
     SET cliente_nome = m.nome, updated_at = now()
    FROM matches m
   WHERE m.rn = 1 AND l.id = m.id;
  GET DIAGNOSTICS v_descricao = ROW_COUNT;

  -- 7) boletos já pagos no Asaas que continuavam pendentes
  UPDATE fin_lancamentos l
     SET status = 'recebido',
         data_pagamento = COALESCE(l.data_pagamento, c.payment_date, CURRENT_DATE),
         updated_at = now()
    FROM asaas_charges c
   WHERE l.asaas_charge_id = c.asaas_id
     AND l.deleted_at IS NULL
     AND c.status IN ('RECEIVED','CONFIRMED','RECEIVED_IN_CASH')
     AND l.status IN ('pendente','atrasado','vencido','a_vencer');
  GET DIAGNOSTICS v_status = ROW_COUNT;

  SELECT count(*) INTO v_pendentes
    FROM fin_lancamentos l
   WHERE l.deleted_at IS NULL
     AND fin_nome_cliente_invalido(l.cliente_nome);

  RETURN jsonb_build_object(
    'escritorio_removidos', v_escritorio,
    'resolvidos_asaas', v_asaas,
    'resolvidos_advbox_cliente', v_advbox_cli,
    'resolvidos_advbox_movimentacao', v_advbox_tx,
    'resolvidos_advbox_processo', v_advbox_law,
    'resolvidos_contraparte', v_funcionario,
    'resolvidos_descricao', v_descricao,
    'status_corrigidos', v_status,
    'pendentes', v_pendentes,
    'executado_em', now()
  );
END;
$$;

REVOKE ALL ON FUNCTION public.fin_conferencia_clientes() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.fin_conferencia_clientes() TO authenticated, service_role;