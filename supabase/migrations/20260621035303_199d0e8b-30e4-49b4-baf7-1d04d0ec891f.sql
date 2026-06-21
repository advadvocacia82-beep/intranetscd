
DROP VIEW IF EXISTS public.fin_view_unificada CASCADE;

CREATE VIEW public.fin_view_unificada AS
SELECT
  l.id,
  l.tipo,
  l.valor::numeric(14,2) AS valor,
  l.data_vencimento,
  l.data_pagamento,
  l.status,
  l.categoria,
  l.cliente_nome,
  l.processo_id,
  l.conta_origem_id,
  l.advbox_transaction_id,
  l.descricao,
  l.origem,
  l.created_by,
  l.created_at,
  l.updated_at,
  l.competencia,
  l.forma_pagamento,
  l.juros_percent,
  l.multa_percent,
  l.valor_juros,
  l.repetir_meses,
  l.pendente_sync_advbox,
  l.asaas_charge_id,
  l.centro_custo_id,
  l.parent_lancamento_id,
  l.observacoes,
  l.sync_error,
  l.sync_attempted_at,
  l.advbox_customer_id,
  l.advbox_cost_center_id,
  l.advbox_category_id,
  l.subtipo_receita,
  l.subtipo_despesa,
  l.reembolsavel,
  l.cliente_advbox_id,
  l.lawsuit_advbox_id,
  l.anexo_urls,
  l.sigilo,
  l.reembolsado_em,
  l.funcionario_nome,
  CASE
    WHEN l.origem = 'asaas' THEN 'cobranca_pagamento'
    WHEN l.origem = ANY (ARRAY['advbox','import_planilha_2026_04','import_planilha_2026_04_completo']) THEN 'transacao_advbox'
    ELSE 'lancamento'
  END AS fonte,
  COALESCE(l.data_pagamento, l.data_vencimento) AS data
FROM public.fin_lancamentos l

UNION ALL

SELECT
  ac.id,
  'receita'::text AS tipo,
  ac.value::numeric(14,2) AS valor,
  ac.due_date AS data_vencimento,
  ac.payment_date AS data_pagamento,
  CASE
    WHEN ac.status IN ('RECEIVED','CONFIRMED') THEN 'pago'
    WHEN ac.status IN ('REFUNDED','CANCELLED','DELETED') THEN 'cancelado'
    ELSE 'pendente'
  END AS status,
  NULL::text AS categoria,
  ac.customer_name AS cliente_nome,
  NULL::text AS processo_id,
  NULL::uuid AS conta_origem_id,
  NULL::text AS advbox_transaction_id,
  COALESCE(ac.description, 'Cobrança Asaas ' || ac.asaas_id) AS descricao,
  'asaas'::text AS origem,
  NULL::uuid AS created_by,
  ac.created_at,
  ac.updated_at,
  date_trunc('month', COALESCE(ac.payment_date, ac.due_date))::date AS competencia,
  ac.billing_type AS forma_pagamento,
  NULL::numeric AS juros_percent,
  NULL::numeric AS multa_percent,
  NULL::numeric AS valor_juros,
  NULL::integer AS repetir_meses,
  false AS pendente_sync_advbox,
  ac.asaas_id AS asaas_charge_id,
  NULL::uuid AS centro_custo_id,
  NULL::uuid AS parent_lancamento_id,
  NULL::text AS observacoes,
  NULL::text AS sync_error,
  NULL::timestamptz AS sync_attempted_at,
  NULL::bigint AS advbox_customer_id,
  NULL::bigint AS advbox_cost_center_id,
  NULL::bigint AS advbox_category_id,
  NULL::text AS subtipo_receita,
  NULL::text AS subtipo_despesa,
  false AS reembolsavel,
  NULL::integer AS cliente_advbox_id,
  NULL::integer AS lawsuit_advbox_id,
  NULL::text[] AS anexo_urls,
  false AS sigilo,
  NULL::timestamptz AS reembolsado_em,
  NULL::text AS funcionario_nome,
  'cobranca_pagamento'::text AS fonte,
  COALESCE(ac.payment_date, ac.due_date) AS data
FROM public.asaas_charges ac
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos l
  WHERE l.asaas_charge_id = ac.asaas_id
);

GRANT SELECT ON public.fin_view_unificada TO authenticated;
GRANT SELECT ON public.fin_view_unificada TO service_role;
