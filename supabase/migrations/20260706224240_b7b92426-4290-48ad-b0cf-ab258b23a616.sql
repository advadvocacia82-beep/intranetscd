
CREATE OR REPLACE VIEW public.v_fin_duplicatas_reais AS
SELECT tipo,
       descricao,
       valor,
       data_vencimento,
       count(*) AS duplicatas,
       array_agg(id ORDER BY created_at) AS ids,
       array_agg(advbox_transaction_id ORDER BY created_at) AS advbox_ids,
       array_agg(origem ORDER BY created_at) AS origens
FROM public.fin_lancamentos
GROUP BY tipo, descricao, valor, data_vencimento
HAVING count(*) > 1
   AND count(DISTINCT COALESCE(advbox_transaction_id, ''::text)) <= 1
   AND count(DISTINCT COALESCE(asaas_charge_id, ''::text)) <= 1
   AND count(DISTINCT COALESCE(cliente_nome, ''::text)) <= 1
ORDER BY count(*) DESC, data_vencimento DESC;
