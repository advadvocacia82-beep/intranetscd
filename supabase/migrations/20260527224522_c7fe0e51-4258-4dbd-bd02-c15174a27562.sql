
CREATE TABLE IF NOT EXISTS public.fin_audit_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  acao text NOT NULL,
  qty_afetada integer,
  criterio text,
  detalhes jsonb,
  executado_em timestamptz NOT NULL DEFAULT now(),
  executado_por uuid
);

GRANT SELECT ON public.fin_audit_log TO authenticated;
GRANT ALL ON public.fin_audit_log TO service_role;

ALTER TABLE public.fin_audit_log ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "fin_audit_log_select" ON public.fin_audit_log;
CREATE POLICY "fin_audit_log_select" ON public.fin_audit_log
  FOR SELECT TO authenticated
  USING (public.has_financial_access(auth.uid()));

DROP POLICY IF EXISTS "fin_audit_log_insert_admin" ON public.fin_audit_log;
CREATE POLICY "fin_audit_log_insert_admin" ON public.fin_audit_log
  FOR INSERT TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE OR REPLACE VIEW public.fin_view_unificada AS
  SELECT
    l.id,
    CASE
      WHEN l.origem = 'asaas' THEN 'cobranca_pagamento'
      WHEN l.origem IN ('advbox','import_planilha_2026_04','import_planilha_2026_04_completo') THEN 'transacao_advbox'
      ELSE 'lancamento'
    END AS fonte,
    l.tipo,
    l.descricao,
    l.valor,
    COALESCE(l.data_pagamento, l.data_vencimento) AS data,
    l.data_vencimento,
    l.data_pagamento,
    l.status,
    l.categoria,
    l.cliente_nome,
    l.advbox_customer_id,
    l.cliente_advbox_id,
    l.asaas_charge_id,
    l.advbox_transaction_id,
    l.origem,
    l.parent_lancamento_id,
    l.created_at,
    l.updated_at
  FROM public.fin_lancamentos l;

GRANT SELECT ON public.fin_view_unificada TO authenticated;

DROP INDEX IF EXISTS public.idx_fin_lanc_dedupe_manual;
CREATE UNIQUE INDEX idx_fin_lanc_dedupe_manual
  ON public.fin_lancamentos (
    tipo,
    md5(coalesce(descricao,'')),
    valor,
    data_vencimento,
    coalesce(cliente_advbox_id, 0),
    coalesce(advbox_customer_id, 0)
  )
  WHERE descricao IS NOT NULL
    AND btrim(descricao) <> ''
    AND advbox_transaction_id IS NULL
    AND asaas_charge_id IS NULL;
