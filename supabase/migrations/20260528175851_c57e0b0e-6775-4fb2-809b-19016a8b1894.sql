CREATE OR REPLACE VIEW public.v_fin_duplicatas_reais
WITH (security_invoker = true) AS
SELECT
  tipo,
  descricao,
  valor,
  data_vencimento,
  COUNT(*)                                        AS duplicatas,
  array_agg(id ORDER BY created_at)               AS ids,
  array_agg(advbox_transaction_id ORDER BY created_at) AS advbox_ids,
  array_agg(origem ORDER BY created_at)           AS origens
FROM public.fin_lancamentos
GROUP BY tipo, descricao, valor, data_vencimento
HAVING COUNT(*) > 1
   AND COUNT(DISTINCT COALESCE(advbox_transaction_id, '')) <= 1
ORDER BY COUNT(*) DESC, data_vencimento DESC;

GRANT SELECT ON public.v_fin_duplicatas_reais TO authenticated;
GRANT SELECT ON public.v_fin_duplicatas_reais TO service_role;