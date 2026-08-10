CREATE OR REPLACE FUNCTION public.fin_nome_cliente_invalido(p text)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT p IS NULL
      OR btrim(p) = ''
      OR lower(btrim(p)) = ANY (ARRAY['—','-','–','null','n/a','na','vazio',
            'cliente não identificado','cliente nao identificado',
            'cliente em identificação','cliente em identificacao',
            'cliente desconhecido','sem cliente','sem vínculo','sem vinculo'])
      OR btrim(p) ~* '^(cus_|customer_|pay_)[0-9a-z]+$'
      OR btrim(p) ~* 'escrit[oó]rio\s+sueli'
      OR btrim(p) ~* '^matriz\b.*sueli'
      OR btrim(p) ~* '^sueli\s+pereira\s+dias$'
$$;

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
  v_escritorio int := 0;
  v_status int := 0;
  v_pendentes int := 0;
BEGIN
  -- 0) nome do escritório nunca permanece gravado como cliente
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

  -- 1b) cobrança sem nome, mas cliente Asaas em cache
  UPDATE fin_lancamentos l
     SET cliente_nome = cu.name, updated_at = now()
    FROM asaas_charges c
    JOIN asaas_customers cu ON cu.asaas_id = c.asaas_customer_id
   WHERE l.asaas_charge_id = c.asaas_id
     AND l.deleted_at IS NULL
     AND COALESCE(l.cliente_nome_manual, false) = false
     AND fin_nome_cliente_invalido(l.cliente_nome)
     AND NOT fin_nome_cliente_invalido(cu.name);

  -- 2) SEGUNDA FONTE: cliente do ADVBox
  UPDATE fin_lancamentos l
     SET cliente_nome = ac.name, updated_at = now()
    FROM advbox_clients ac
   WHERE ac.advbox_id = COALESCE(l.cliente_advbox_id, l.advbox_customer_id)
     AND l.deleted_at IS NULL
     AND COALESCE(l.cliente_nome_manual, false) = false
     AND fin_nome_cliente_invalido(l.cliente_nome)
     AND NOT fin_nome_cliente_invalido(ac.name);
  GET DIAGNOSTICS v_advbox_cli = ROW_COUNT;

  -- 3) TERCEIRA FONTE: movimentação bruta do ADVBox (campo name)
  UPDATE fin_lancamentos l
     SET cliente_nome = btrim(s.advbox_data->>'name'), updated_at = now()
    FROM advbox_financial_sync s
   WHERE s.advbox_transaction_id = l.advbox_transaction_id
     AND l.deleted_at IS NULL
     AND COALESCE(l.cliente_nome_manual, false) = false
     AND fin_nome_cliente_invalido(l.cliente_nome)
     AND NOT fin_nome_cliente_invalido(s.advbox_data->>'name');
  GET DIAGNOSTICS v_advbox_tx = ROW_COUNT;

  -- 4) QUARTA FONTE: processo do ADVBox
  UPDATE fin_lancamentos l
     SET cliente_nome = al.customer_name, updated_at = now()
    FROM advbox_lawsuits al
   WHERE al.advbox_id = l.lawsuit_advbox_id
     AND l.deleted_at IS NULL
     AND COALESCE(l.cliente_nome_manual, false) = false
     AND fin_nome_cliente_invalido(l.cliente_nome)
     AND NOT fin_nome_cliente_invalido(al.customer_name);
  GET DIAGNOSTICS v_advbox_law = ROW_COUNT;

  -- 5) despesas internas: contraparte real (funcionário/beneficiário/responsável)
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

  -- 6) boletos já pagos no Asaas que continuavam pendentes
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
    'status_corrigidos', v_status,
    'pendentes', v_pendentes,
    'executado_em', now()
  );
END;
$$;

REVOKE ALL ON FUNCTION public.fin_conferencia_clientes() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.fin_conferencia_clientes() TO authenticated, service_role;

-- Agendamento automático a cada 2 horas
SELECT cron.unschedule('fin-conferencia-clientes')
 WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'fin-conferencia-clientes');

SELECT cron.schedule('fin-conferencia-clientes', '0 */2 * * *',
  $$SELECT public.fin_conferencia_clientes();$$);