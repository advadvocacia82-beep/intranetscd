DROP VIEW IF EXISTS public.fin_view_unificada;

CREATE VIEW public.fin_view_unificada
WITH (security_invoker = true)
AS
SELECT
  l.*,
  CASE
    WHEN l.origem = 'asaas' THEN 'cobranca_pagamento'
    WHEN l.origem IN ('advbox','import_planilha_2026_04','import_planilha_2026_04_completo') THEN 'transacao_advbox'
    ELSE 'lancamento'
  END AS fonte,
  COALESCE(l.data_pagamento, l.data_vencimento) AS data
FROM public.fin_lancamentos l;

GRANT SELECT ON public.fin_view_unificada TO authenticated;
GRANT SELECT ON public.fin_view_unificada TO service_role;