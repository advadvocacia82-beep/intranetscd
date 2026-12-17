-- NFS-e por baixa manual: emissão NA HORA (sem a espera de 30 minutos).
-- Baixa desfeita DEPOIS da emissão nunca cancela a nota: só marca para aparecer em "Precisam de atenção".
-- Só acrescenta uma coluna e troca duas funções; nenhuma nota, cobrança ou lançamento existente é alterado.

ALTER TABLE public.fin_notas_fiscais
  ADD COLUMN IF NOT EXISTS baixa_desfeita_em timestamptz;

-- Baixa desfeita: a nota que ainda não saiu deixa a fila; a que já saiu só recebe o aviso.
CREATE OR REPLACE FUNCTION public.nfse_remover_da_fila(p_lancamento_id uuid, p_payment_id text, p_user_id uuid, p_motivo text)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r record; n integer := 0;
BEGIN
  IF p_lancamento_id IS NULL AND p_payment_id IS NULL THEN RETURN 0; END IF;
  FOR r IN
    UPDATE public.fin_notas_fiscais
       SET status = 'REMOVIDA_DA_FILA', erro = p_motivo, processando_em = NULL, updated_at = now()
     WHERE status = 'AGENDADA_BAIXA'
       AND ((p_lancamento_id IS NOT NULL AND lancamento_id = p_lancamento_id)
         OR (p_payment_id IS NOT NULL AND asaas_payment_id = p_payment_id))
    RETURNING id
  LOOP
    INSERT INTO public.fin_notas_fiscais_eventos (nota_id, tipo, status_anterior, status_novo, mensagem, user_id)
    VALUES (r.id, 'BAIXA_DESFEITA', 'AGENDADA_BAIXA', 'REMOVIDA_DA_FILA', p_motivo, p_user_id);
    n := n + 1;
  END LOOP;
  FOR r IN
    UPDATE public.fin_notas_fiscais
       SET baixa_desfeita_em = now(), updated_at = now()
     WHERE origem = 'baixa_manual' AND baixa_desfeita_em IS NULL
       AND status <> ALL (ARRAY['AGENDADA_BAIXA','CANCELED','ERROR','FALHA_ENVIO','REMOVIDA_DA_FILA','PROCESSING_CANCELLATION'])
       AND ((p_lancamento_id IS NOT NULL AND lancamento_id = p_lancamento_id)
         OR (p_payment_id IS NOT NULL AND asaas_payment_id = p_payment_id))
    RETURNING id
  LOOP
    INSERT INTO public.fin_notas_fiscais_eventos (nota_id, tipo, mensagem, user_id)
    VALUES (r.id, 'BAIXA_DESFEITA_APOS_EMISSAO',
      'A baixa deste recebimento foi desfeita depois da emissão. Avalie cancelar a nota; nada foi cancelado sozinho.', p_user_id);
    n := n + 1;
  END LOOP;
  RETURN n;
END $$;

-- Registra a nota de uma baixa manual para emissão imediata.
-- p_previa = true: chamada ANTES de a baixa ser gravada (funções do servidor que marcam a cobrança
-- como recebida em dinheiro), para a confirmação do Asaas nunca emitir uma segunda nota; a nota fica
-- reservada para essa mesma chamada emitir logo depois.
CREATE OR REPLACE FUNCTION public.nfse_agendar_baixa_manual(
  p_lancamento_id uuid, p_payment_id text, p_user_id uuid, p_valor numeric DEFAULT NULL, p_previa boolean DEFAULT false)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  cfg public.fin_notas_config%ROWTYPE;
  l record; c record;
  v_payment text := p_payment_id; v_valor numeric := p_valor; v_nome text; v_customer text; v_quem text; v_id uuid;
  v_apos timestamptz := now();
  nao jsonb := jsonb_build_object('agendada', false);
BEGIN
  SELECT * INTO cfg FROM public.fin_notas_config WHERE id = 1;
  IF NOT FOUND OR NOT cfg.emissao_automatica OR NOT cfg.incluir_baixas_manuais THEN
    RETURN nao || jsonb_build_object('motivo', 'A emissão de nota por baixa manual está desligada.');
  END IF;
  IF coalesce(btrim(cfg.descricao_padrao), '') = ''
     OR (coalesce(btrim(cfg.municipal_service_code), '') = '' AND coalesce(btrim(cfg.municipal_service_id), '') = '') THEN
    RETURN nao || jsonb_build_object('motivo', 'O modelo padrão da nota está incompleto (descrição ou código do serviço).');
  END IF;
  IF p_user_id IS NULL OR public.get_financial_role(p_user_id) NOT IN ('operator', 'manager') THEN
    RETURN nao || jsonb_build_object('motivo', 'Só operador ou gestor financeiro gera nota fiscal ao dar baixa.');
  END IF;

  IF p_lancamento_id IS NOT NULL THEN
    SELECT id, tipo, status, valor, cliente_nome, asaas_charge_id, deleted_at INTO l
      FROM public.fin_lancamentos WHERE id = p_lancamento_id;
    IF NOT FOUND OR l.deleted_at IS NOT NULL THEN
      RETURN nao || jsonb_build_object('motivo', 'Lançamento não encontrado.');
    END IF;
    IF l.tipo <> 'receita' THEN
      RETURN nao || jsonb_build_object('motivo', 'Só recebimentos geram nota fiscal.');
    END IF;
    IF NOT p_previa AND l.status NOT IN ('pago', 'recebido') THEN
      RETURN nao || jsonb_build_object('motivo', 'O lançamento não está pago.');
    END IF;
    v_payment := coalesce(v_payment, l.asaas_charge_id);
    v_valor := coalesce(v_valor, l.valor);
    v_nome := l.cliente_nome;
  END IF;
  IF p_lancamento_id IS NULL AND v_payment IS NULL THEN
    RETURN nao || jsonb_build_object('motivo', 'Informe o lançamento ou a cobrança.');
  END IF;

  IF v_payment IS NOT NULL THEN
    SELECT asaas_customer_id, customer_name, value INTO c FROM public.asaas_charges WHERE asaas_id = v_payment;
    IF FOUND THEN
      v_customer := c.asaas_customer_id;
      v_nome := coalesce(nullif(btrim(v_nome), ''), c.customer_name);
      v_valor := coalesce(v_valor, c.value);
    END IF;
  END IF;
  IF coalesce(v_valor, 0) <= 0 THEN
    RETURN nao || jsonb_build_object('motivo', 'Recebimento sem valor.');
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.fin_notas_fiscais n
     WHERE n.status <> ALL (ARRAY['CANCELED','ERROR','FALHA_ENVIO','REMOVIDA_DA_FILA'])
       AND ((p_lancamento_id IS NOT NULL AND n.lancamento_id = p_lancamento_id)
         OR (v_payment IS NOT NULL AND n.asaas_payment_id = v_payment))
  ) THEN
    -- A baixa voltou a valer: o aviso de "baixa desfeita" da nota já emitida deixa de fazer sentido.
    UPDATE public.fin_notas_fiscais n SET baixa_desfeita_em = NULL, updated_at = now()
     WHERE n.baixa_desfeita_em IS NOT NULL AND n.origem = 'baixa_manual'
       AND n.status <> ALL (ARRAY['CANCELED','ERROR','FALHA_ENVIO','REMOVIDA_DA_FILA'])
       AND ((p_lancamento_id IS NOT NULL AND n.lancamento_id = p_lancamento_id)
         OR (v_payment IS NOT NULL AND n.asaas_payment_id = v_payment));
    RETURN nao || jsonb_build_object('motivo', 'Já existe nota fiscal para este recebimento.');
  END IF;

  BEGIN
    INSERT INTO public.fin_notas_fiscais (
      asaas_payment_id, asaas_customer_id, customer_name, origem, status, valor, data_efetiva,
      descricao_servico, observacoes, municipal_service_code, municipal_service_id, municipal_service_name, impostos,
      criado_por, lancamento_id, enviar_apos, baixa_por, baixa_em, processando_em)
    VALUES (
      v_payment, v_customer, v_nome, 'baixa_manual', 'AGENDADA_BAIXA', v_valor, (now() AT TIME ZONE 'America/Fortaleza')::date,
      cfg.descricao_padrao, cfg.observacoes_padrao, nullif(btrim(cfg.municipal_service_code), ''), nullif(btrim(cfg.municipal_service_id), ''),
      cfg.municipal_service_name, cfg.impostos, p_user_id, p_lancamento_id, v_apos, p_user_id, now(),
      CASE WHEN p_previa THEN now() END)
    RETURNING id INTO v_id;
  EXCEPTION WHEN unique_violation THEN
    RETURN nao || jsonb_build_object('motivo', 'Já existe nota fiscal para este recebimento.');
  END;

  SELECT full_name INTO v_quem FROM public.profiles WHERE user_id = p_user_id OR id = p_user_id LIMIT 1;
  INSERT INTO public.fin_notas_fiscais_eventos (nota_id, tipo, status_novo, mensagem, detalhes, user_id)
  VALUES (v_id, 'BAIXA_MANUAL_REGISTRADA', 'AGENDADA_BAIXA',
    format('Baixa manual por %s. Nota enviada para emissão na hora.', coalesce(nullif(btrim(v_quem), ''), 'usuário da intranet')),
    jsonb_build_object('lancamento_id', p_lancamento_id, 'payment', v_payment, 'valor', v_valor), p_user_id);

  RETURN jsonb_build_object('agendada', true, 'nota_id', v_id, 'enviar_apos', v_apos);
END $$;

REVOKE ALL ON FUNCTION public.nfse_remover_da_fila(uuid, text, uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.nfse_agendar_baixa_manual(uuid, text, uuid, numeric, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.nfse_remover_da_fila(uuid, text, uuid, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.nfse_agendar_baixa_manual(uuid, text, uuid, numeric, boolean) TO service_role;
