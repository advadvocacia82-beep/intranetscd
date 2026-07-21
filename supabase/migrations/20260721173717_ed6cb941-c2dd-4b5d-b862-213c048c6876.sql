CREATE OR REPLACE FUNCTION public.fin_lancamentos_prevent_parent_duplicate()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_total integer;
  v_parent_ids uuid[];
  v_existing_id uuid;
  v_existing_asaas text;
  v_existing_origem text;
  v_existing_venc date;
  v_msg text;
  v_parcelas_esperadas integer;
  v_parcelas_existentes integer;
  v_soma_parcelas numeric;
BEGIN
  -- Hidratação segura: sincronizações Asaas podem preencher cliente_nome depois.
  -- Não tratar isso como nova duplicidade quando só estamos corrigindo nome de cobrança já vinculada.
  IF TG_OP = 'UPDATE'
     AND NEW.asaas_charge_id IS NOT NULL
     AND OLD.asaas_charge_id IS NOT DISTINCT FROM NEW.asaas_charge_id
     AND OLD.tipo IS NOT DISTINCT FROM NEW.tipo
     AND OLD.valor IS NOT DISTINCT FROM NEW.valor
     AND OLD.data_vencimento IS NOT DISTINCT FROM NEW.data_vencimento
     AND OLD.status IS NOT DISTINCT FROM NEW.status
     AND OLD.descricao IS NOT DISTINCT FROM NEW.descricao
     AND public.fin_clean_customer_name(OLD.cliente_nome) IS NULL
     AND public.fin_clean_customer_name(NEW.cliente_nome) IS NOT NULL
  THEN
    RETURN NEW;
  END IF;

  IF NEW.tipo IS DISTINCT FROM 'receita' THEN
    RETURN NEW;
  END IF;

  IF COALESCE(NEW.status, '') NOT IN ('pendente','atrasado','vencido','a_vencer') THEN
    RETURN NEW;
  END IF;

  IF NEW.cliente_nome IS NULL OR NEW.data_vencimento IS NULL OR NEW.valor IS NULL THEN
    RETURN NEW;
  END IF;

  -- Proteção prioritária: mesmo cliente + vencimento + valor pendente não deve entrar duas vezes.
  SELECT l.id, l.asaas_charge_id, l.origem, l.data_vencimento
    INTO v_existing_id, v_existing_asaas, v_existing_origem, v_existing_venc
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
    ELSIF NEW.asaas_charge_id IS NULL AND v_existing_asaas IS NOT NULL THEN
      v_msg := format(
        'Já existe uma cobrança Asaas pendente para "%s" com vencimento %s e valor R$ %s. Ajuste o valor ou o vencimento para criar um novo lançamento.',
        NEW.cliente_nome, to_char(v_existing_venc, 'DD/MM/YYYY'), to_char(NEW.valor, 'FM999G999G990D00')
      );
      RAISE EXCEPTION '%', v_msg USING ERRCODE = 'unique_violation';
    ELSE
      v_msg := format(
        'Lançamento duplicado: já existe uma receita pendente (origem %s) para "%s" com vencimento %s e valor R$ %s.',
        COALESCE(v_existing_origem, 'desconhecida'), NEW.cliente_nome, to_char(v_existing_venc, 'DD/MM/YYYY'),
        to_char(NEW.valor, 'FM999G999G990D00')
      );
      RAISE EXCEPTION '%', v_msg USING ERRCODE = 'unique_violation';
    END IF;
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
      AND public.fin_norm_text(p.cliente_nome) = public.fin_norm_text(NEW.cliente_nome)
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

  -- Se a nova linha é pai, só bloqueia quando TODAS as parcelas equivalentes já existem.
  IF NEW.asaas_charge_id IS NULL THEN
    SELECT
      COALESCE(max(public.fin_parcela_total(i.descricao)), 0),
      count(*),
      COALESCE(sum(round(i.valor::numeric, 2)), 0)
    INTO v_parcelas_esperadas, v_parcelas_existentes, v_soma_parcelas
    FROM public.fin_lancamentos i
    WHERE i.id IS DISTINCT FROM NEW.id
      AND i.tipo = 'receita'
      AND COALESCE(i.status, '') NOT IN ('cancelado','cancelled','canceled')
      AND public.fin_norm_text(i.cliente_nome) = public.fin_norm_text(NEW.cliente_nome)
      AND i.data_vencimento >= NEW.data_vencimento
      AND public.fin_is_parcela(i.descricao)
      AND public.fin_desc_equivalente(NEW.descricao, i.descricao);

    IF v_parcelas_esperadas > 1
       AND v_parcelas_existentes >= v_parcelas_esperadas
       AND abs(round(v_soma_parcelas::numeric, 2) - round(NEW.valor::numeric, 2)) <= greatest(0.05, abs(NEW.valor) * 0.002)
    THEN
      v_msg := format(
        'Não é possível cadastrar este lançamento pai para "%s": todas as %s parcelas equivalentes já existem e somam R$ %s.',
        NEW.cliente_nome, v_parcelas_esperadas, to_char(v_soma_parcelas, 'FM999G999G990D00')
      );
      RAISE EXCEPTION '%', v_msg USING ERRCODE = 'unique_violation';
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;