
-- View de duplicações lógicas (mesmo cluster mesmo com advbox_transaction_id diferentes)
CREATE OR REPLACE VIEW public.v_fin_duplicacoes_logicas AS
WITH grp AS (
  SELECT
    tipo,
    cliente_nome,
    valor,
    data_vencimento,
    LEFT(COALESCE(descricao,''), 50) AS descricao_key,
    COUNT(*) AS qtd,
    ARRAY_AGG(id ORDER BY created_at) AS ids,
    ARRAY_AGG(advbox_transaction_id ORDER BY created_at) AS advbox_ids,
    MIN(created_at) AS first_created,
    MAX(created_at) AS last_created,
    SUM(valor) AS valor_total
  FROM public.fin_lancamentos
  WHERE cliente_nome IS NOT NULL
    AND valor IS NOT NULL
    AND status <> 'cancelado'
  GROUP BY 1,2,3,4,5
)
SELECT * FROM grp WHERE qtd > 1;

GRANT SELECT ON public.v_fin_duplicacoes_logicas TO authenticated;
GRANT SELECT ON public.v_fin_duplicacoes_logicas TO service_role;

-- RPC: consolida duplicação lógica (mantém 1º id, apaga N-1 extras, loga)
CREATE OR REPLACE FUNCTION public.fin_consolidar_duplicacao(p_ids uuid[])
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_keep uuid;
  v_to_delete uuid[];
  v_deleted int;
BEGIN
  IF NOT public.has_financial_access(auth.uid()) THEN
    RAISE EXCEPTION 'sem_permissao_financeira';
  END IF;
  IF p_ids IS NULL OR array_length(p_ids,1) < 2 THEN
    RAISE EXCEPTION 'necessario_pelo_menos_2_ids';
  END IF;

  -- Mantém o mais antigo pelo created_at
  SELECT id INTO v_keep
  FROM public.fin_lancamentos
  WHERE id = ANY(p_ids)
  ORDER BY created_at ASC
  LIMIT 1;

  v_to_delete := ARRAY(SELECT unnest FROM unnest(p_ids) WHERE unnest <> v_keep);

  DELETE FROM public.fin_lancamentos WHERE id = ANY(v_to_delete);
  GET DIAGNOSTICS v_deleted = ROW_COUNT;

  INSERT INTO public.fin_audit_log(user_id, acao, detalhes)
  VALUES (auth.uid(), 'consolidar_duplicacao_logica',
    jsonb_build_object('kept', v_keep, 'deleted', v_to_delete, 'deleted_count', v_deleted));

  RETURN jsonb_build_object('kept', v_keep, 'deleted_count', v_deleted);
END;
$$;

GRANT EXECUTE ON FUNCTION public.fin_consolidar_duplicacao(uuid[]) TO authenticated;
