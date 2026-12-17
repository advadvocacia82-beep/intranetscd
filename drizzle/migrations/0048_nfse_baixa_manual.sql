-- NFS-e por baixa manual da intranet (pagamento recebido fora do Asaas).
-- Começa DESLIGADO (incluir_baixas_manuais = false). Só acrescenta colunas, funções e um gatilho
-- que nunca impede a gravação do lançamento. Nenhuma nota, cobrança ou lançamento existente é alterado.

ALTER TABLE public.fin_notas_config
  ADD COLUMN IF NOT EXISTS incluir_baixas_manuais boolean NOT NULL DEFAULT false;

ALTER TABLE public.fin_notas_fiscais
  ADD COLUMN IF NOT EXISTS lancamento_id uuid,
  ADD COLUMN IF NOT EXISTS enviar_apos timestamptz,
  ADD COLUMN IF NOT EXISTS baixa_por uuid,
  ADD COLUMN IF NOT EXISTS baixa_em timestamptz,
  ADD COLUMN IF NOT EXISTS processando_em timestamptz,
  ADD COLUMN IF NOT EXISTS tentativas integer NOT NULL DEFAULT 0;

-- Uma única nota ativa por cobrança e por lançamento. "REMOVIDA_DA_FILA" (baixa desfeita antes do envio)
-- não ocupa a cobrança, por isso o índice da cobrança é recriado com a lista nova.
CREATE UNIQUE INDEX IF NOT EXISTS fin_notas_fiscais_payment_ativa_v2 ON public.fin_notas_fiscais (asaas_payment_id)
  WHERE asaas_payment_id IS NOT NULL AND status <> ALL (ARRAY['CANCELED','ERROR','FALHA_ENVIO','REMOVIDA_DA_FILA']);
DROP INDEX IF EXISTS public.fin_notas_fiscais_payment_ativa;
CREATE UNIQUE INDEX IF NOT EXISTS fin_notas_fiscais_lancamento_ativa ON public.fin_notas_fiscais (lancamento_id)
  WHERE lancamento_id IS NOT NULL AND status <> ALL (ARRAY['CANCELED','ERROR','FALHA_ENVIO','REMOVIDA_DA_FILA']);
CREATE INDEX IF NOT EXISTS fin_notas_fiscais_fila_baixa ON public.fin_notas_fiscais (enviar_apos) WHERE status = 'AGENDADA_BAIXA';

-- Tira da fila a nota agendada de um lançamento/cobrança cuja baixa foi desfeita.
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
  RETURN n;
END $$;

-- Agenda a nota de uma baixa manual (envio à prefeitura 30 minutos depois).
-- p_previa = true: chamada ANTES de a baixa ser gravada (funções do servidor que marcam a cobrança
-- como recebida em dinheiro), para a confirmação do Asaas nunca emitir uma segunda nota.
CREATE OR REPLACE FUNCTION public.nfse_agendar_baixa_manual(
  p_lancamento_id uuid, p_payment_id text, p_user_id uuid, p_valor numeric DEFAULT NULL, p_previa boolean DEFAULT false)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  cfg public.fin_notas_config%ROWTYPE;
  l record; c record;
  v_payment text := p_payment_id; v_valor numeric := p_valor; v_nome text; v_customer text; v_quem text; v_id uuid;
  v_apos timestamptz := now() + interval '30 minutes';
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
    RETURN nao || jsonb_build_object('motivo', 'Já existe nota fiscal para este recebimento.');
  END IF;

  BEGIN
    INSERT INTO public.fin_notas_fiscais (
      asaas_payment_id, asaas_customer_id, customer_name, origem, status, valor, data_efetiva,
      descricao_servico, observacoes, municipal_service_code, municipal_service_id, municipal_service_name, impostos,
      criado_por, lancamento_id, enviar_apos, baixa_por, baixa_em)
    VALUES (
      v_payment, v_customer, v_nome, 'baixa_manual', 'AGENDADA_BAIXA', v_valor, (now() AT TIME ZONE 'America/Fortaleza')::date,
      cfg.descricao_padrao, cfg.observacoes_padrao, nullif(btrim(cfg.municipal_service_code), ''), nullif(btrim(cfg.municipal_service_id), ''),
      cfg.municipal_service_name, cfg.impostos, p_user_id, p_lancamento_id, v_apos, p_user_id, now())
    RETURNING id INTO v_id;
  EXCEPTION WHEN unique_violation THEN
    RETURN nao || jsonb_build_object('motivo', 'Já existe nota fiscal para este recebimento.');
  END;

  SELECT full_name INTO v_quem FROM public.profiles WHERE user_id = p_user_id OR id = p_user_id LIMIT 1;
  INSERT INTO public.fin_notas_fiscais_eventos (nota_id, tipo, status_novo, mensagem, detalhes, user_id)
  VALUES (v_id, 'BAIXA_MANUAL_REGISTRADA', 'AGENDADA_BAIXA',
    format('Baixa manual por %s. Envio à prefeitura previsto para %s.', coalesce(nullif(btrim(v_quem), ''), 'usuário da intranet'),
      to_char(v_apos AT TIME ZONE 'America/Fortaleza', 'DD/MM/YYYY HH24:MI')),
    jsonb_build_object('lancamento_id', p_lancamento_id, 'payment', v_payment, 'valor', v_valor), p_user_id);

  RETURN jsonb_build_object('agendada', true, 'nota_id', v_id, 'enviar_apos', v_apos);
END $$;

-- Gatilho do lançamento: baixa dada por uma pessoa na intranet agenda a nota; baixa desfeita
-- (status voltou, lançamento excluído) tira a nota da fila. Erros aqui nunca bloqueiam o lançamento.
CREATE OR REPLACE FUNCTION public.fin_lancamentos_nfse_baixa()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  BEGIN
    IF TG_OP = 'DELETE' THEN
      IF OLD.tipo = 'receita' THEN
        PERFORM public.nfse_remover_da_fila(OLD.id, NULL, auth.uid(), 'O lançamento foi excluído antes do envio da nota.');
      END IF;
      RETURN OLD;
    END IF;
    IF NEW.tipo = 'receita' THEN
      IF (OLD.status IN ('pago', 'recebido') AND NEW.status NOT IN ('pago', 'recebido'))
         OR (OLD.deleted_at IS NULL AND NEW.deleted_at IS NOT NULL) THEN
        PERFORM public.nfse_remover_da_fila(NEW.id, NULL, auth.uid(), 'A baixa foi desfeita antes do envio da nota.');
      ELSIF NEW.status IN ('pago', 'recebido') AND OLD.status NOT IN ('pago', 'recebido')
            AND NEW.deleted_at IS NULL AND auth.uid() IS NOT NULL THEN
        PERFORM public.nfse_agendar_baixa_manual(NEW.id, NULL, auth.uid());
      END IF;
    END IF;
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING '[nfse baixa manual] %', SQLERRM;
  END;
  RETURN COALESCE(NEW, OLD);
END $$;

DROP TRIGGER IF EXISTS trg_fin_lancamentos_nfse_baixa ON public.fin_lancamentos;
CREATE TRIGGER trg_fin_lancamentos_nfse_baixa
  AFTER UPDATE OF status, deleted_at OR DELETE ON public.fin_lancamentos
  FOR EACH ROW EXECUTE FUNCTION public.fin_lancamentos_nfse_baixa();

REVOKE ALL ON FUNCTION public.nfse_remover_da_fila(uuid, text, uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.nfse_agendar_baixa_manual(uuid, text, uuid, numeric, boolean) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.fin_lancamentos_nfse_baixa() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.nfse_remover_da_fila(uuid, text, uuid, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.nfse_agendar_baixa_manual(uuid, text, uuid, numeric, boolean) TO service_role;
