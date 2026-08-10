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
  WITH candidatos AS (
    SELECT p.id, p.advbox_transaction_id, p.cliente_nome, p.valor, p.data_vencimento,
           SUM(f.valor) AS soma_parcelas,
           COUNT(*) AS qtd_parcelas,
           MAX(f.valor) AS maior_parcela
    FROM public.fin_lancamentos p
    JOIN public.fin_lancamentos f
      ON f.deleted_at IS NULL
     AND f.asaas_charge_id IS NOT NULL
     AND f.status <> 'cancelado'
     AND f.tipo = p.tipo
     AND public.fin_norm_text(f.cliente_nome) = public.fin_norm_text(p.cliente_nome)
     AND public.fin_is_parcela(f.descricao)
     AND public.fin_desc_sem_parcela(f.descricao) <> ''
     AND public.fin_norm_text(p.descricao) <> ''
     AND public.fin_desc_equivalente(p.descricao, f.descricao)
    WHERE p.deleted_at IS NULL
      AND p.asaas_charge_id IS NULL
      AND p.cliente_nome IS NOT NULL
      AND p.valor > 0
    GROUP BY p.id, p.advbox_transaction_id, p.cliente_nome, p.valor, p.data_vencimento
    HAVING COUNT(*) >= 2
       AND ABS(SUM(f.valor) - p.valor) <= 0.05
       AND MAX(f.valor) < p.valor
  ), marcados AS (
    UPDATE public.fin_lancamentos l
       SET deleted_at = now(),
           deleted_reason = 'valor total do parcelamento (parcelas Asaas existentes)'
      FROM candidatos c
     WHERE l.id = c.id
    RETURNING c.advbox_transaction_id, c.cliente_nome, c.valor, c.data_vencimento, l.id
  ), registrados AS (
    INSERT INTO public.fin_sync_exclusions (source, external_id, reason, cliente_nome, valor, data_referencia, lancamento_id)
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
         deleted_reason = 'lançamento Asaas sem cobrança vinculada (fantasma)'
   WHERE deleted_at IS NULL
     AND origem = 'asaas'
     AND asaas_charge_id IS NULL;
  GET DIAGNOSTICS v_fantasmas = ROW_COUNT;

  RETURN QUERY SELECT v_totais, v_fantasmas;
END;
$$;

CREATE OR REPLACE FUNCTION public.fin_lancamentos_block_valor_total()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_soma numeric;
  v_qtd integer;
  v_max numeric;
BEGIN
  IF NEW.asaas_charge_id IS NOT NULL
     OR NEW.cliente_nome IS NULL
     OR COALESCE(NEW.valor,0) <= 0
     OR public.fin_norm_text(NEW.descricao) = '' THEN
    RETURN NEW;
  END IF;

  SELECT SUM(f.valor), COUNT(*), MAX(f.valor)
    INTO v_soma, v_qtd, v_max
  FROM public.fin_lancamentos f
  WHERE f.deleted_at IS NULL
    AND f.asaas_charge_id IS NOT NULL
    AND f.status <> 'cancelado'
    AND f.tipo = NEW.tipo
    AND public.fin_norm_text(f.cliente_nome) = public.fin_norm_text(NEW.cliente_nome)
    AND public.fin_is_parcela(f.descricao)
    AND public.fin_desc_sem_parcela(f.descricao) <> ''
    AND public.fin_desc_equivalente(NEW.descricao, f.descricao);

  IF COALESCE(v_qtd,0) >= 2 AND ABS(COALESCE(v_soma,0) - NEW.valor) <= 0.05 AND v_max < NEW.valor THEN
    RAISE EXCEPTION 'Valor % corresponde ao TOTAL das % parcelas já cadastradas de %. Lance apenas o valor da parcela do mês.',
      NEW.valor, v_qtd, NEW.cliente_nome
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END;
$$;

SELECT * FROM public.fin_neutralizar_totais_parcelamento();