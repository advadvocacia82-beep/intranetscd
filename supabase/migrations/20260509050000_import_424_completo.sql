-- ============================================================================
-- Import COMPLETO dos 424 lançamentos do PDF Finance Adv (drasueli.site)
-- Período: 01/04/2025 a 30/04/2026
-- Totais conferência:
--   Receitas: R$ 606.511,95
--   Despesas: R$ 414.677,30
--   Saldo:    R$ 191.834,65
--
-- IDEMPOTENTE: cada INSERT usa WHERE NOT EXISTS por chave semântica
--   (tipo, data_vencimento, descricao, valor)
-- Pode rodar múltiplas vezes sem duplicar.
-- 
-- Origem: 'import_planilha_2026_04_completo'
-- Subtipo: inferido automaticamente pelo trigger fin_inferir_subtipo
-- Sigilo: ligado em retiradas de sócio (PJ→PF, transferências SUELI pessoal)
-- ============================================================================

-- Log inicial
DO $$
DECLARE v_qtd_anterior INT;
BEGIN
  SELECT COUNT(*) INTO v_qtd_anterior FROM public.fin_lancamentos
  WHERE origem IN ('import_planilha_2026_04','import_planilha_2026_04_completo');
  RAISE NOTICE 'Migration 424: lançamentos com origem import_planilha_2026_04* antes = %', v_qtd_anterior;
END$$;

INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-04-27', '2026-04-27', 'receita', 'Honorários Advocatícios', 'HONORÁRIOS CARLOS MONTEIRO', 500.00, 'pix', 'recebido', 'import_planilha_2026_04_completo', '2026-04-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'HONORÁRIOS CARLOS MONTEIRO') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'HONORÁRIOS CARLOS MONTEIRO') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-04-27'
    AND descricao = 'HONORÁRIOS CARLOS MONTEIRO'
    AND valor = 500.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-04-27', '2026-04-27', 'despesa', 'Outros', 'FRUTAS', 24.00, 'dinheiro', 'pago', 'import_planilha_2026_04_completo', '2026-04-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'FRUTAS') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'FRUTAS') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-04-27'
    AND descricao = 'FRUTAS'
    AND valor = 24.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-04-27', '2026-04-27', 'despesa', 'Outros', 'CONSERTO DO PORTÃO', 150.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-04-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'CONSERTO DO PORTÃO') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'CONSERTO DO PORTÃO') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-04-27'
    AND descricao = 'CONSERTO DO PORTÃO'
    AND valor = 150.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-04-26', '2026-04-26', 'despesa', 'Combustível', 'COMBUSTÍVEL', 327.04, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-04-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Combustível', 'COMBUSTÍVEL') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Combustível', 'COMBUSTÍVEL') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-04-26'
    AND descricao = 'COMBUSTÍVEL'
    AND valor = 327.04
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-04-25', '2026-04-25', 'despesa', 'Outros', 'PORTOSEG S/A CREDITO FINANCIAMENTO E INVESTIMENTO', 4974.77, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-04-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'PORTOSEG S/A CREDITO FINANCIAMENTO E INVESTIMENTO') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'PORTOSEG S/A CREDITO FINANCIAMENTO E INVESTIMENTO') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-04-25'
    AND descricao = 'PORTOSEG S/A CREDITO FINANCIAMENTO E INVESTIMENTO'
    AND valor = 4974.77
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-04-25', '2026-04-25', 'despesa', 'Outros', 'RETIRADA DE PJ PARA PF', 2500.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-04-01', true,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'RETIRADA DE PJ PARA PF') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'RETIRADA DE PJ PARA PF') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-04-25'
    AND descricao = 'RETIRADA DE PJ PARA PF'
    AND valor = 2500.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-04-23', '2026-04-23', 'receita', 'Honorários Advocatícios', 'HONORÁRIOS RODEILSON DA LUZ OLIVEIRA', 486.30, 'boleto', 'recebido', 'import_planilha_2026_04_completo', '2026-04-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'HONORÁRIOS RODEILSON DA LUZ OLIVEIRA') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'HONORÁRIOS RODEILSON DA LUZ OLIVEIRA') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-04-23'
    AND descricao = 'HONORÁRIOS RODEILSON DA LUZ OLIVEIRA'
    AND valor = 486.30
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-04-23', '2026-04-23', 'receita', 'Honorários Advocatícios', 'HONORÁRIOS CLAUDECI DE ANDRADE SOUSA', 560.50, 'boleto', 'recebido', 'import_planilha_2026_04_completo', '2026-04-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'HONORÁRIOS CLAUDECI DE ANDRADE SOUSA') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'HONORÁRIOS CLAUDECI DE ANDRADE SOUSA') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-04-23'
    AND descricao = 'HONORÁRIOS CLAUDECI DE ANDRADE SOUSA'
    AND valor = 560.50
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-04-23', '2026-04-23', 'receita', 'Sucumbência', 'HONORÁRIOS SUCUMBÊNCIAIS - SUELI X ESTADO', 5374.88, 'pix', 'recebido', 'import_planilha_2026_04_completo', '2026-04-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Sucumbência', 'HONORÁRIOS SUCUMBÊNCIAIS - SUELI X ESTADO') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Sucumbência', 'HONORÁRIOS SUCUMBÊNCIAIS - SUELI X ESTADO') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-04-23'
    AND descricao = 'HONORÁRIOS SUCUMBÊNCIAIS - SUELI X ESTADO'
    AND valor = 5374.88
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-04-23', '2026-04-23', 'receita', 'Sucumbência', 'HONORÁRIOS SUCUMBÊNCIAIS - SUELI X ESTADO #2', 5374.88, 'pix', 'recebido', 'import_planilha_2026_04_completo', '2026-04-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Sucumbência', 'HONORÁRIOS SUCUMBÊNCIAIS - SUELI X ESTADO #2') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Sucumbência', 'HONORÁRIOS SUCUMBÊNCIAIS - SUELI X ESTADO #2') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-04-23'
    AND descricao = 'HONORÁRIOS SUCUMBÊNCIAIS - SUELI X ESTADO #2'
    AND valor = 5374.88
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-04-22', '2026-04-22', 'receita', 'Honorários Advocatícios', 'HONORÁRIOS ROSANA PANTOJA', 14950.19, 'transferencia', 'recebido', 'import_planilha_2026_04_completo', '2026-04-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'HONORÁRIOS ROSANA PANTOJA') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'HONORÁRIOS ROSANA PANTOJA') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-04-22'
    AND descricao = 'HONORÁRIOS ROSANA PANTOJA'
    AND valor = 14950.19
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-04-22', '2026-04-22', 'despesa', 'Internet', 'INTERNET CASA SUELI', 135.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-04-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Internet', 'INTERNET CASA SUELI') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Internet', 'INTERNET CASA SUELI') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-04-22'
    AND descricao = 'INTERNET CASA SUELI'
    AND valor = 135.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-04-22', '2026-04-22', 'despesa', 'Outros', 'INSS - DOCUMENTO DE ARRECADAÇÃO DE RF', 976.20, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-04-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'INSS - DOCUMENTO DE ARRECADAÇÃO DE RF') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'INSS - DOCUMENTO DE ARRECADAÇÃO DE RF') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-04-22'
    AND descricao = 'INSS - DOCUMENTO DE ARRECADAÇÃO DE RF'
    AND valor = 976.20
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-04-22', '2026-04-22', 'despesa', 'Outros', 'RETIRA PJ PARA PF - SUELI', 3000.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-04-01', true,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'RETIRA PJ PARA PF - SUELI') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'RETIRA PJ PARA PF - SUELI') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-04-22'
    AND descricao = 'RETIRA PJ PARA PF - SUELI'
    AND valor = 3000.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-04-22', '2026-04-22', 'despesa', 'Manutenção', 'MANUNTENÇÃO COMPUTADOR MAURICIO', 135.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-04-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Manutenção', 'MANUNTENÇÃO COMPUTADOR MAURICIO') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Manutenção', 'MANUNTENÇÃO COMPUTADOR MAURICIO') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-04-22'
    AND descricao = 'MANUNTENÇÃO COMPUTADOR MAURICIO'
    AND valor = 135.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-04-20', '2026-04-20', 'receita', 'Honorários Advocatícios', 'HONORÁRIOS ADVOCATICIOS GILBERTO JORGE CARVALHAL', 1621.00, 'pix', 'recebido', 'import_planilha_2026_04_completo', '2026-04-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'HONORÁRIOS ADVOCATICIOS GILBERTO JORGE CARVALHAL') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'HONORÁRIOS ADVOCATICIOS GILBERTO JORGE CARVALHAL') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-04-20'
    AND descricao = 'HONORÁRIOS ADVOCATICIOS GILBERTO JORGE CARVALHAL'
    AND valor = 1621.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-04-20', '2026-04-20', 'receita', 'Honorários Advocatícios', 'HONORÁRIOS ADVOCATICIOS GILBERTO CARLOS CARVALHAL', 1621.00, 'pix', 'recebido', 'import_planilha_2026_04_completo', '2026-04-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'HONORÁRIOS ADVOCATICIOS GILBERTO CARLOS CARVALHAL') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'HONORÁRIOS ADVOCATICIOS GILBERTO CARLOS CARVALHAL') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-04-20'
    AND descricao = 'HONORÁRIOS ADVOCATICIOS GILBERTO CARLOS CARVALHAL'
    AND valor = 1621.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-04-20', '2026-04-20', 'despesa', 'Outros', 'DIÁRIA MARIELZA 19/04/2026', 120.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-04-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'DIÁRIA MARIELZA 19/04/2026') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'DIÁRIA MARIELZA 19/04/2026') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-04-20'
    AND descricao = 'DIÁRIA MARIELZA 19/04/2026'
    AND valor = 120.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-04-20', '2026-04-20', 'despesa', 'Internet', 'INTERNET RECEPÇÃO', 105.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-04-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Internet', 'INTERNET RECEPÇÃO') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Internet', 'INTERNET RECEPÇÃO') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-04-20'
    AND descricao = 'INTERNET RECEPÇÃO'
    AND valor = 105.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-04-20', '2026-04-20', 'despesa', 'Internet', 'INTERNET SALA SUELI', 150.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-04-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Internet', 'INTERNET SALA SUELI') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Internet', 'INTERNET SALA SUELI') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-04-20'
    AND descricao = 'INTERNET SALA SUELI'
    AND valor = 150.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-04-20', '2026-04-20', 'despesa', 'Impostos', 'IMPOSTO', 18269.95, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-04-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Impostos', 'IMPOSTO') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Impostos', 'IMPOSTO') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-04-20'
    AND descricao = 'IMPOSTO'
    AND valor = 18269.95
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-04-20', '2026-04-20', 'despesa', 'Outros', 'FGTS', 291.33, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-04-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'FGTS') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'FGTS') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-04-20'
    AND descricao = 'FGTS'
    AND valor = 291.33
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-04-18', '2026-04-18', 'despesa', 'Outros', 'RETIRADA DE PJ PARA PF - SUELI PEREIRA DIAS', 2000.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-04-01', true,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'RETIRADA DE PJ PARA PF - SUELI PEREIRA DIAS') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'RETIRADA DE PJ PARA PF - SUELI PEREIRA DIAS') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-04-18'
    AND descricao = 'RETIRADA DE PJ PARA PF - SUELI PEREIRA DIAS'
    AND valor = 2000.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-04-17', '2026-04-17', 'receita', 'Honorários Advocatícios', 'HONORÁRIOS ADVOCATÍCIOS MARIENE SILVA', 2530.61, 'transferencia', 'recebido', 'import_planilha_2026_04_completo', '2026-04-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'HONORÁRIOS ADVOCATÍCIOS MARIENE SILVA') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'HONORÁRIOS ADVOCATÍCIOS MARIENE SILVA') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-04-17'
    AND descricao = 'HONORÁRIOS ADVOCATÍCIOS MARIENE SILVA'
    AND valor = 2530.61
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-04-17', '2026-04-17', 'despesa', 'Outros', 'DIÁRIA SEBASTIÃO - 15 A 17 DE ABRILL', 60.00, 'dinheiro', 'pago', 'import_planilha_2026_04_completo', '2026-04-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'DIÁRIA SEBASTIÃO - 15 A 17 DE ABRILL') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'DIÁRIA SEBASTIÃO - 15 A 17 DE ABRILL') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-04-17'
    AND descricao = 'DIÁRIA SEBASTIÃO - 15 A 17 DE ABRILL'
    AND valor = 60.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-04-17', '2026-04-17', 'despesa', 'Outros', 'RETIRADAS DE PJ PARA PF - SUELI', 3000.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-04-01', true,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'RETIRADAS DE PJ PARA PF - SUELI') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'RETIRADAS DE PJ PARA PF - SUELI') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-04-17'
    AND descricao = 'RETIRADAS DE PJ PARA PF - SUELI'
    AND valor = 3000.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-04-17', '2026-04-17', 'despesa', 'Outros', 'RETIRADAS DE PJ PARA PF - SUELI PEREIRA DIAS', 4000.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-04-01', true,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'RETIRADAS DE PJ PARA PF - SUELI PEREIRA DIAS') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'RETIRADAS DE PJ PARA PF - SUELI PEREIRA DIAS') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-04-17'
    AND descricao = 'RETIRADAS DE PJ PARA PF - SUELI PEREIRA DIAS'
    AND valor = 4000.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-04-17', '2026-04-17', 'despesa', 'Outros', 'RETIRADA DE PJ PARA PF - SUELI #2', 3000.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-04-01', true,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'RETIRADA DE PJ PARA PF - SUELI #2') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'RETIRADA DE PJ PARA PF - SUELI #2') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-04-17'
    AND descricao = 'RETIRADA DE PJ PARA PF - SUELI #2'
    AND valor = 3000.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-04-17', '2026-04-17', 'despesa', 'Marketing', 'MÍDIA - AMANDA FURTADO', 1800.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-04-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Marketing', 'MÍDIA - AMANDA FURTADO') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Marketing', 'MÍDIA - AMANDA FURTADO') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-04-17'
    AND descricao = 'MÍDIA - AMANDA FURTADO'
    AND valor = 1800.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-04-15', '2026-04-15', 'receita', 'Honorários Advocatícios', 'HONORÁRIOS ADRIANO AMORIM 6/6', 2165.00, 'pix', 'recebido', 'import_planilha_2026_04_completo', '2026-04-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'HONORÁRIOS ADRIANO AMORIM 6/6') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'HONORÁRIOS ADRIANO AMORIM 6/6') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-04-15'
    AND descricao = 'HONORÁRIOS ADRIANO AMORIM 6/6'
    AND valor = 2165.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-04-15', '2026-04-15', 'receita', 'Honorários Advocatícios', 'HONORÁRIOS ADVOCATÍCIOS MARÍSTELA DA SILVA DE SOUSA', 648.40, 'boleto', 'recebido', 'import_planilha_2026_04_completo', '2026-04-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'HONORÁRIOS ADVOCATÍCIOS MARÍSTELA DA SILVA DE SOUSA') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'HONORÁRIOS ADVOCATÍCIOS MARÍSTELA DA SILVA DE SOUSA') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-04-15'
    AND descricao = 'HONORÁRIOS ADVOCATÍCIOS MARÍSTELA DA SILVA DE SOUSA'
    AND valor = 648.40
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-04-15', '2026-04-15', 'despesa', 'Outros', 'DIÁRIA MARIA ORDALINDA 15/04', 50.00, 'dinheiro', 'pago', 'import_planilha_2026_04_completo', '2026-04-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'DIÁRIA MARIA ORDALINDA 15/04') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'DIÁRIA MARIA ORDALINDA 15/04') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-04-15'
    AND descricao = 'DIÁRIA MARIA ORDALINDA 15/04'
    AND valor = 50.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-04-15', '2026-04-15', 'despesa', 'Outros', 'FRUTAS 15/04/2026', 30.00, 'dinheiro', 'pago', 'import_planilha_2026_04_completo', '2026-04-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'FRUTAS 15/04/2026') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'FRUTAS 15/04/2026') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-04-15'
    AND descricao = 'FRUTAS 15/04/2026'
    AND valor = 30.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-04-15', '2026-04-15', 'despesa', 'Outros', 'FRUTAS 15/04/2026 #2', 30.00, 'dinheiro', 'pago', 'import_planilha_2026_04_completo', '2026-04-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'FRUTAS 15/04/2026 #2') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'FRUTAS 15/04/2026 #2') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-04-15'
    AND descricao = 'FRUTAS 15/04/2026 #2'
    AND valor = 30.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-04-14', '2026-04-14', 'receita', 'Honorários Advocatícios', 'HONORÁRIOS LIDIA DOS REMEDIOS', 420.00, 'pix', 'recebido', 'import_planilha_2026_04_completo', '2026-04-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'HONORÁRIOS LIDIA DOS REMEDIOS') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'HONORÁRIOS LIDIA DOS REMEDIOS') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-04-14'
    AND descricao = 'HONORÁRIOS LIDIA DOS REMEDIOS'
    AND valor = 420.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-04-14', '2026-04-14', 'receita', 'Honorários Advocatícios', 'HONORÁRIOS ALDEMIR BARROS DE OLIVEIRA', 850.00, 'pix', 'recebido', 'import_planilha_2026_04_completo', '2026-04-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'HONORÁRIOS ALDEMIR BARROS DE OLIVEIRA') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'HONORÁRIOS ALDEMIR BARROS DE OLIVEIRA') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-04-14'
    AND descricao = 'HONORÁRIOS ALDEMIR BARROS DE OLIVEIRA'
    AND valor = 850.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-04-14', '2026-04-14', 'despesa', 'Outros', 'DIÁRIA SEBASTIÃO 14 DE ABRIL', 20.00, 'dinheiro', 'pago', 'import_planilha_2026_04_completo', '2026-04-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'DIÁRIA SEBASTIÃO 14 DE ABRIL') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'DIÁRIA SEBASTIÃO 14 DE ABRIL') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-04-14'
    AND descricao = 'DIÁRIA SEBASTIÃO 14 DE ABRIL'
    AND valor = 20.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-04-14', '2026-04-14', 'despesa', 'Outros', 'DIÁRIA ROSEMARY - C. M. 14 DE ABRIL', 88.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-04-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'DIÁRIA ROSEMARY - C. M. 14 DE ABRIL') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'DIÁRIA ROSEMARY - C. M. 14 DE ABRIL') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-04-14'
    AND descricao = 'DIÁRIA ROSEMARY - C. M. 14 DE ABRIL'
    AND valor = 88.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-04-13', '2026-04-13', 'receita', 'Honorários Advocatícios', 'ENTRADA HONORÁRIOS MARCIO JOSE MONTEIRO', 3000.00, 'pix', 'recebido', 'import_planilha_2026_04_completo', '2026-04-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'ENTRADA HONORÁRIOS MARCIO JOSE MONTEIRO') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'ENTRADA HONORÁRIOS MARCIO JOSE MONTEIRO') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-04-13'
    AND descricao = 'ENTRADA HONORÁRIOS MARCIO JOSE MONTEIRO'
    AND valor = 3000.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-04-13', '2026-04-13', 'receita', 'Honorários Advocatícios', 'HONORÁRIOS ADVOCATÍCIOS MARIA JANAINA PEREIRA', 507.20, 'boleto', 'recebido', 'import_planilha_2026_04_completo', '2026-04-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'HONORÁRIOS ADVOCATÍCIOS MARIA JANAINA PEREIRA') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'HONORÁRIOS ADVOCATÍCIOS MARIA JANAINA PEREIRA') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-04-13'
    AND descricao = 'HONORÁRIOS ADVOCATÍCIOS MARIA JANAINA PEREIRA'
    AND valor = 507.20
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-04-13', '2026-04-13', 'despesa', 'Internet', 'INTERNET DE CÂNDIDO MENDES', 105.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-04-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Internet', 'INTERNET DE CÂNDIDO MENDES') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Internet', 'INTERNET DE CÂNDIDO MENDES') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-04-13'
    AND descricao = 'INTERNET DE CÂNDIDO MENDES'
    AND valor = 105.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-04-13', '2026-04-13', 'despesa', 'Material de Escritório', 'PAGAMENTO ADVBOX', 1776.10, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-04-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Material de Escritório', 'PAGAMENTO ADVBOX') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Material de Escritório', 'PAGAMENTO ADVBOX') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-04-13'
    AND descricao = 'PAGAMENTO ADVBOX'
    AND valor = 1776.10
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-04-13', '2026-04-13', 'despesa', 'Outros', 'DIÁRIA ORDALINDA + COMPRAS FRUTAS 13/04/2026', 100.00, 'dinheiro', 'pago', 'import_planilha_2026_04_completo', '2026-04-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'DIÁRIA ORDALINDA + COMPRAS FRUTAS 13/04/2026') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'DIÁRIA ORDALINDA + COMPRAS FRUTAS 13/04/2026') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-04-13'
    AND descricao = 'DIÁRIA ORDALINDA + COMPRAS FRUTAS 13/04/2026'
    AND valor = 100.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-04-13', '2026-04-13', 'despesa', 'Outros', 'DIÁRIA SEBASTIÃO 13/04/2026', 20.00, 'dinheiro', 'pago', 'import_planilha_2026_04_completo', '2026-04-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'DIÁRIA SEBASTIÃO 13/04/2026') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'DIÁRIA SEBASTIÃO 13/04/2026') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-04-13'
    AND descricao = 'DIÁRIA SEBASTIÃO 13/04/2026'
    AND valor = 20.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-04-13', '2026-04-13', 'despesa', 'Outros', 'MARIELZA BRITO PANTOJA CAXIAS 13/04', 100.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-04-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'MARIELZA BRITO PANTOJA CAXIAS 13/04') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'MARIELZA BRITO PANTOJA CAXIAS 13/04') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-04-13'
    AND descricao = 'MARIELZA BRITO PANTOJA CAXIAS 13/04'
    AND valor = 100.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-04-13', '2026-04-13', 'despesa', 'Outros', 'AGROMIX', 45.00, 'dinheiro', 'pago', 'import_planilha_2026_04_completo', '2026-04-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'AGROMIX') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'AGROMIX') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-04-13'
    AND descricao = 'AGROMIX'
    AND valor = 45.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-04-13', '2026-04-13', 'despesa', 'Outros', 'AGROMIX #2', 45.00, 'dinheiro', 'pago', 'import_planilha_2026_04_completo', '2026-04-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'AGROMIX #2') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'AGROMIX #2') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-04-13'
    AND descricao = 'AGROMIX #2'
    AND valor = 45.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-04-12', '2026-04-12', 'receita', 'Honorários Advocatícios', 'HONORÁRIOS JACI FERREIRA DOS SANTOS', 406.32, 'pix', 'recebido', 'import_planilha_2026_04_completo', '2026-04-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'HONORÁRIOS JACI FERREIRA DOS SANTOS') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'HONORÁRIOS JACI FERREIRA DOS SANTOS') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-04-12'
    AND descricao = 'HONORÁRIOS JACI FERREIRA DOS SANTOS'
    AND valor = 406.32
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-04-11', '2026-04-11', 'despesa', 'Outros', 'RETIRADA DÍZIMO PARA PF', 8850.21, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-04-01', true,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'RETIRADA DÍZIMO PARA PF') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'RETIRADA DÍZIMO PARA PF') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-04-11'
    AND descricao = 'RETIRADA DÍZIMO PARA PF'
    AND valor = 8850.21
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-04-10', '2026-04-10', 'receita', 'Honorários Advocatícios', 'ENTRADA REFERENTE A HONORÁRIOS POR MENSALIDADE - CARLOS ALEX ABRAO', 6000.00, 'pix', 'recebido', 'import_planilha_2026_04_completo', '2026-04-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'ENTRADA REFERENTE A HONORÁRIOS POR MENSALIDADE - CARLOS ALEX ABRAO') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'ENTRADA REFERENTE A HONORÁRIOS POR MENSALIDADE - CARLOS ALEX ABRAO') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-04-10'
    AND descricao = 'ENTRADA REFERENTE A HONORÁRIOS POR MENSALIDADE - CARLOS ALEX ABRAO'
    AND valor = 6000.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-04-10', '2026-04-10', 'despesa', 'Outros', 'RETIRADA DE PJ PARA PF - SUELI', 4000.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-04-01', true,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'RETIRADA DE PJ PARA PF - SUELI') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'RETIRADA DE PJ PARA PF - SUELI') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-04-10'
    AND descricao = 'RETIRADA DE PJ PARA PF - SUELI'
    AND valor = 4000.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-04-10', '2026-04-10', 'despesa', 'Outros', 'CARTÃO DE CRÉDITO', 5025.26, 'cartao_credito', 'pago', 'import_planilha_2026_04_completo', '2026-04-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'CARTÃO DE CRÉDITO') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'CARTÃO DE CRÉDITO') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-04-10'
    AND descricao = 'CARTÃO DE CRÉDITO'
    AND valor = 5025.26
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-04-09', '2026-04-09', 'receita', 'Honorários Advocatícios', 'HONORÁRIOS MARCIA REGINA ASSUNÇÃO', 600.00, 'pix', 'recebido', 'import_planilha_2026_04_completo', '2026-04-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'HONORÁRIOS MARCIA REGINA ASSUNÇÃO') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'HONORÁRIOS MARCIA REGINA ASSUNÇÃO') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-04-09'
    AND descricao = 'HONORÁRIOS MARCIA REGINA ASSUNÇÃO'
    AND valor = 600.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-04-09', '2026-04-09', 'receita', 'Honorários Advocatícios', 'HONORÁRIOS ALVARÁ MARIA ROSA MARTINS', 24649.95, 'transferencia', 'recebido', 'import_planilha_2026_04_completo', '2026-04-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'HONORÁRIOS ALVARÁ MARIA ROSA MARTINS') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'HONORÁRIOS ALVARÁ MARIA ROSA MARTINS') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-04-09'
    AND descricao = 'HONORÁRIOS ALVARÁ MARIA ROSA MARTINS'
    AND valor = 24649.95
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-04-09', '2026-04-09', 'receita', 'Sucumbência', 'HONORÁRIOS DE SUCUMBÊNCIA - RAIMUNDA RIBEIRO', 4317.53, 'transferencia', 'recebido', 'import_planilha_2026_04_completo', '2026-04-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Sucumbência', 'HONORÁRIOS DE SUCUMBÊNCIA - RAIMUNDA RIBEIRO') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Sucumbência', 'HONORÁRIOS DE SUCUMBÊNCIA - RAIMUNDA RIBEIRO') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-04-09'
    AND descricao = 'HONORÁRIOS DE SUCUMBÊNCIA - RAIMUNDA RIBEIRO'
    AND valor = 4317.53
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-04-09', '2026-04-09', 'receita', 'Honorários Advocatícios', 'HONORÁRIOS DJALMA DE OLIVEIRA PINHEIRO', 5186.05, 'pix', 'recebido', 'import_planilha_2026_04_completo', '2026-04-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'HONORÁRIOS DJALMA DE OLIVEIRA PINHEIRO') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'HONORÁRIOS DJALMA DE OLIVEIRA PINHEIRO') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-04-09'
    AND descricao = 'HONORÁRIOS DJALMA DE OLIVEIRA PINHEIRO'
    AND valor = 5186.05
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-04-09', '2026-04-09', 'receita', 'Sucumbência', 'HONORÁRIOS DE SUCUMBÊNCIA - MARIA ROSA MARTINS', 11354.89, 'transferencia', 'recebido', 'import_planilha_2026_04_completo', '2026-04-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Sucumbência', 'HONORÁRIOS DE SUCUMBÊNCIA - MARIA ROSA MARTINS') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Sucumbência', 'HONORÁRIOS DE SUCUMBÊNCIA - MARIA ROSA MARTINS') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-04-09'
    AND descricao = 'HONORÁRIOS DE SUCUMBÊNCIA - MARIA ROSA MARTINS'
    AND valor = 11354.89
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-04-09', '2026-04-09', 'receita', 'Honorários Advocatícios', 'HONORÁRIOS CLAUDIOJNOR FERREIRA', 1057.61, 'pix', 'recebido', 'import_planilha_2026_04_completo', '2026-04-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'HONORÁRIOS CLAUDIOJNOR FERREIRA') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'HONORÁRIOS CLAUDIOJNOR FERREIRA') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-04-09'
    AND descricao = 'HONORÁRIOS CLAUDIOJNOR FERREIRA'
    AND valor = 1057.61
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-04-09', '2026-04-09', 'receita', 'Honorários Advocatícios', 'HONORÁRIOS CLAUDIOJNOR FERREIRA #2', 2151.58, 'pix', 'recebido', 'import_planilha_2026_04_completo', '2026-04-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'HONORÁRIOS CLAUDIOJNOR FERREIRA #2') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'HONORÁRIOS CLAUDIOJNOR FERREIRA #2') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-04-09'
    AND descricao = 'HONORÁRIOS CLAUDIOJNOR FERREIRA #2'
    AND valor = 2151.58
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-04-09', '2026-04-09', 'despesa', 'Outros', 'DIÁRIA SEBASTIÃO 06 A 10 DE ABRIL', 100.00, 'dinheiro', 'pago', 'import_planilha_2026_04_completo', '2026-04-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'DIÁRIA SEBASTIÃO 06 A 10 DE ABRIL') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'DIÁRIA SEBASTIÃO 06 A 10 DE ABRIL') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-04-09'
    AND descricao = 'DIÁRIA SEBASTIÃO 06 A 10 DE ABRIL'
    AND valor = 100.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-04-09', '2026-04-09', 'despesa', 'Outros', 'DIÁRIA MARIELZA - 09/04/2026', 120.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-04-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'DIÁRIA MARIELZA - 09/04/2026') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'DIÁRIA MARIELZA - 09/04/2026') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-04-09'
    AND descricao = 'DIÁRIA MARIELZA - 09/04/2026'
    AND valor = 120.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-04-09', '2026-04-09', 'despesa', 'Manutenção', 'TROCA DE PLACA -COMPUTADOR', 370.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-04-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Manutenção', 'TROCA DE PLACA -COMPUTADOR') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Manutenção', 'TROCA DE PLACA -COMPUTADOR') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-04-09'
    AND descricao = 'TROCA DE PLACA -COMPUTADOR'
    AND valor = 370.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-04-09', '2026-04-09', 'despesa', 'Outros', 'RETIRADA DE PJ PARA PF #2', 8000.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-04-01', true,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'RETIRADA DE PJ PARA PF #2') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'RETIRADA DE PJ PARA PF #2') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-04-09'
    AND descricao = 'RETIRADA DE PJ PARA PF #2'
    AND valor = 8000.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-04-08', '2026-04-08', 'receita', 'Honorários Advocatícios', 'HONORÁRIOS DE PARCERIA - VARELLA ADVOCACIA', 1000.00, 'pix', 'recebido', 'import_planilha_2026_04_completo', '2026-04-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'HONORÁRIOS DE PARCERIA - VARELLA ADVOCACIA') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'HONORÁRIOS DE PARCERIA - VARELLA ADVOCACIA') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-04-08'
    AND descricao = 'HONORÁRIOS DE PARCERIA - VARELLA ADVOCACIA'
    AND valor = 1000.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-04-08', '2026-04-08', 'despesa', 'Outros', 'DIÁRIA ORDALINDA 08/04', 78.00, 'dinheiro', 'pago', 'import_planilha_2026_04_completo', '2026-04-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'DIÁRIA ORDALINDA 08/04') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'DIÁRIA ORDALINDA 08/04') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-04-08'
    AND descricao = 'DIÁRIA ORDALINDA 08/04'
    AND valor = 78.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-04-07', '2026-04-07', 'receita', 'Honorários Advocatícios', 'HONORÁRIOS BENEDITO DOS SANTOS', 27542.75, 'transferencia', 'recebido', 'import_planilha_2026_04_completo', '2026-04-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'HONORÁRIOS BENEDITO DOS SANTOS') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'HONORÁRIOS BENEDITO DOS SANTOS') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-04-07'
    AND descricao = 'HONORÁRIOS BENEDITO DOS SANTOS'
    AND valor = 27542.75
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-04-07', '2026-04-07', 'receita', 'Honorários Advocatícios', 'HONORÁRIOS RAIMUNDA RIBEIRO DA SILVA', 12952.69, 'pix', 'recebido', 'import_planilha_2026_04_completo', '2026-04-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'HONORÁRIOS RAIMUNDA RIBEIRO DA SILVA') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'HONORÁRIOS RAIMUNDA RIBEIRO DA SILVA') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-04-07'
    AND descricao = 'HONORÁRIOS RAIMUNDA RIBEIRO DA SILVA'
    AND valor = 12952.69
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-04-07', '2026-04-07', 'receita', 'Honorários Advocatícios', 'HONORÁRIOS DEUZIRENE CORREA', 720.00, 'boleto', 'recebido', 'import_planilha_2026_04_completo', '2026-04-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'HONORÁRIOS DEUZIRENE CORREA') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'HONORÁRIOS DEUZIRENE CORREA') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-04-07'
    AND descricao = 'HONORÁRIOS DEUZIRENE CORREA'
    AND valor = 720.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-04-07', '2026-04-07', 'receita', 'Honorários Advocatícios', 'LUCILENE SILVA DE LOUREIRO', 553.33, 'pix', 'recebido', 'import_planilha_2026_04_completo', '2026-04-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'LUCILENE SILVA DE LOUREIRO') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'LUCILENE SILVA DE LOUREIRO') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-04-07'
    AND descricao = 'LUCILENE SILVA DE LOUREIRO'
    AND valor = 553.33
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-04-07', '2026-04-07', 'receita', 'Honorários Advocatícios', 'HONORÁRIOS BENEDITO DOS SANTOS PEREIRA 6/6', 666.67, 'pix', 'recebido', 'import_planilha_2026_04_completo', '2026-04-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'HONORÁRIOS BENEDITO DOS SANTOS PEREIRA 6/6') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'HONORÁRIOS BENEDITO DOS SANTOS PEREIRA 6/6') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-04-07'
    AND descricao = 'HONORÁRIOS BENEDITO DOS SANTOS PEREIRA 6/6'
    AND valor = 666.67
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-04-07', '2026-04-07', 'receita', 'Honorários Advocatícios', 'HONORÁRIOS POR MENSALIDADE PAULO RONALDO 5/5', 820.00, 'boleto', 'recebido', 'import_planilha_2026_04_completo', '2026-04-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'HONORÁRIOS POR MENSALIDADE PAULO RONALDO 5/5') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'HONORÁRIOS POR MENSALIDADE PAULO RONALDO 5/5') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-04-07'
    AND descricao = 'HONORÁRIOS POR MENSALIDADE PAULO RONALDO 5/5'
    AND valor = 820.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-04-07', '2026-04-07', 'receita', 'Honorários Advocatícios', 'HONORÁRIOS ADVOCATÍCIOS FLORIANO CARVALHO', 12000.00, 'pix', 'recebido', 'import_planilha_2026_04_completo', '2026-04-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'HONORÁRIOS ADVOCATÍCIOS FLORIANO CARVALHO') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'HONORÁRIOS ADVOCATÍCIOS FLORIANO CARVALHO') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-04-07'
    AND descricao = 'HONORÁRIOS ADVOCATÍCIOS FLORIANO CARVALHO'
    AND valor = 12000.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-04-07', '2026-04-07', 'despesa', 'Outros', 'DIÁRIA MARIELZA 07/04', 120.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-04-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'DIÁRIA MARIELZA 07/04') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'DIÁRIA MARIELZA 07/04') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-04-07'
    AND descricao = 'DIÁRIA MARIELZA 07/04'
    AND valor = 120.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-04-07', '2026-04-07', 'despesa', 'Outros', 'DIÁRIA MARA - CANDIDO MENDES', 110.25, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-04-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'DIÁRIA MARA - CANDIDO MENDES') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'DIÁRIA MARA - CANDIDO MENDES') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-04-07'
    AND descricao = 'DIÁRIA MARA - CANDIDO MENDES'
    AND valor = 110.25
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-04-07', '2026-04-07', 'despesa', 'Salários', 'RESTANTE DA RESCISÃO ELLEM KATRICIA', 291.36, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-04-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Salários', 'RESTANTE DA RESCISÃO ELLEM KATRICIA') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Salários', 'RESTANTE DA RESCISÃO ELLEM KATRICIA') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-04-07'
    AND descricao = 'RESTANTE DA RESCISÃO ELLEM KATRICIA'
    AND valor = 291.36
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-04-07', '2026-04-07', 'despesa', 'Outros', 'CONFECÇÃO DE PEÇAS DRA. SUELANE', 400.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-04-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'CONFECÇÃO DE PEÇAS DRA. SUELANE') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'CONFECÇÃO DE PEÇAS DRA. SUELANE') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-04-07'
    AND descricao = 'CONFECÇÃO DE PEÇAS DRA. SUELANE'
    AND valor = 400.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-04-07', '2026-04-07', 'despesa', 'Outros', 'CONFECÇÃO PEÇAS DRA. DENISE', 300.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-04-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'CONFECÇÃO PEÇAS DRA. DENISE') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'CONFECÇÃO PEÇAS DRA. DENISE') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-04-07'
    AND descricao = 'CONFECÇÃO PEÇAS DRA. DENISE'
    AND valor = 300.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-04-06', '2026-04-06', 'receita', 'Honorários Advocatícios', 'HONORÁRIOS 3/3 ANTONIO RIBAMAR DOS SANTOS', 822.00, 'transferencia', 'recebido', 'import_planilha_2026_04_completo', '2026-04-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'HONORÁRIOS 3/3 ANTONIO RIBAMAR DOS SANTOS') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'HONORÁRIOS 3/3 ANTONIO RIBAMAR DOS SANTOS') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-04-06'
    AND descricao = 'HONORÁRIOS 3/3 ANTONIO RIBAMAR DOS SANTOS'
    AND valor = 822.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-04-06', '2026-04-06', 'receita', 'Honorários Advocatícios', 'ENTRADA DE HONORÁRIOS ANTONIO LUIS COSTA SOARES', 22500.00, 'pix', 'recebido', 'import_planilha_2026_04_completo', '2026-04-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'ENTRADA DE HONORÁRIOS ANTONIO LUIS COSTA SOARES') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'ENTRADA DE HONORÁRIOS ANTONIO LUIS COSTA SOARES') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-04-06'
    AND descricao = 'ENTRADA DE HONORÁRIOS ANTONIO LUIS COSTA SOARES'
    AND valor = 22500.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-04-06', '2026-04-06', 'receita', 'Honorários Advocatícios', 'HONORÁRIOS SINDICATO CANDIDO MENDES', 500.00, 'pix', 'recebido', 'import_planilha_2026_04_completo', '2026-04-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'HONORÁRIOS SINDICATO CANDIDO MENDES') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'HONORÁRIOS SINDICATO CANDIDO MENDES') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-04-06'
    AND descricao = 'HONORÁRIOS SINDICATO CANDIDO MENDES'
    AND valor = 500.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-04-06', '2026-04-06', 'despesa', 'Material de Escritório', 'MATERIAL ESCRITÓRIO', 376.94, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-04-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Material de Escritório', 'MATERIAL ESCRITÓRIO') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Material de Escritório', 'MATERIAL ESCRITÓRIO') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-04-06'
    AND descricao = 'MATERIAL ESCRITÓRIO'
    AND valor = 376.94
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-04-06', '2026-04-06', 'despesa', 'Combustível', 'COMBUSTÍVEL 06/04', 152.07, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-04-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Combustível', 'COMBUSTÍVEL 06/04') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Combustível', 'COMBUSTÍVEL 06/04') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-04-06'
    AND descricao = 'COMBUSTÍVEL 06/04'
    AND valor = 152.07
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-04-06', '2026-04-06', 'despesa', 'Outros', 'RETIRADA SULI PARA CONTAS PESSOAIS', 4000.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-04-01', true,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'RETIRADA SULI PARA CONTAS PESSOAIS') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'RETIRADA SULI PARA CONTAS PESSOAIS') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-04-06'
    AND descricao = 'RETIRADA SULI PARA CONTAS PESSOAIS'
    AND valor = 4000.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-04-05', '2026-04-05', 'despesa', 'Salários', 'SALÁRIO LEONARDO 05/04', 1900.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-04-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Salários', 'SALÁRIO LEONARDO 05/04') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Salários', 'SALÁRIO LEONARDO 05/04') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-04-05'
    AND descricao = 'SALÁRIO LEONARDO 05/04'
    AND valor = 1900.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-04-05', '2026-04-05', 'despesa', 'Outros', 'DIÁRIA MARIELZA 05/04', 120.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-04-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'DIÁRIA MARIELZA 05/04') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'DIÁRIA MARIELZA 05/04') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-04-05'
    AND descricao = 'DIÁRIA MARIELZA 05/04'
    AND valor = 120.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-04-02', '2026-04-02', 'despesa', 'Combustível', 'COMBUSTÍVEL SUELI', 200.00, 'dinheiro', 'pago', 'import_planilha_2026_04_completo', '2026-04-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Combustível', 'COMBUSTÍVEL SUELI') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Combustível', 'COMBUSTÍVEL SUELI') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-04-02'
    AND descricao = 'COMBUSTÍVEL SUELI'
    AND valor = 200.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-04-02', '2026-04-02', 'despesa', 'Outros', 'RETIRADA SUELI 02/04', 2500.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-04-01', true,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'RETIRADA SUELI 02/04') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'RETIRADA SUELI 02/04') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-04-02'
    AND descricao = 'RETIRADA SUELI 02/04'
    AND valor = 2500.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-04-02', '2026-04-02', 'despesa', 'Outros', 'RETIRA DE PJ PARA PF 02/04', 1000.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-04-01', true,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'RETIRA DE PJ PARA PF 02/04') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'RETIRA DE PJ PARA PF 02/04') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-04-02'
    AND descricao = 'RETIRA DE PJ PARA PF 02/04'
    AND valor = 1000.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-04-01', '2026-04-01', 'despesa', 'Outros', 'DIÁRIA SEBASTIÃO 01/04/2026', 20.00, 'dinheiro', 'pago', 'import_planilha_2026_04_completo', '2026-04-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'DIÁRIA SEBASTIÃO 01/04/2026') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'DIÁRIA SEBASTIÃO 01/04/2026') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-04-01'
    AND descricao = 'DIÁRIA SEBASTIÃO 01/04/2026'
    AND valor = 20.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-04-01', '2026-04-01', 'despesa', 'Salários', 'SALÁRIO CLÉCIA 01/04', 1795.85, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-04-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Salários', 'SALÁRIO CLÉCIA 01/04') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Salários', 'SALÁRIO CLÉCIA 01/04') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-04-01'
    AND descricao = 'SALÁRIO CLÉCIA 01/04'
    AND valor = 1795.85
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-04-01', '2026-04-01', 'despesa', 'Salários', 'SALÁRIO SUZANE 01/04', 1700.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-04-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Salários', 'SALÁRIO SUZANE 01/04') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Salários', 'SALÁRIO SUZANE 01/04') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-04-01'
    AND descricao = 'SALÁRIO SUZANE 01/04'
    AND valor = 1700.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-04-01', '2026-04-01', 'despesa', 'Salários', 'SALÁRIO RAEMILLY 01/04/2026', 1671.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-04-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Salários', 'SALÁRIO RAEMILLY 01/04/2026') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Salários', 'SALÁRIO RAEMILLY 01/04/2026') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-04-01'
    AND descricao = 'SALÁRIO RAEMILLY 01/04/2026'
    AND valor = 1671.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-04-01', '2026-04-01', 'despesa', 'Salários', 'SALÁRIO DO JAIRO + BONIFICAÇÃO 01/04/2026', 1900.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-04-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Salários', 'SALÁRIO DO JAIRO + BONIFICAÇÃO 01/04/2026') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Salários', 'SALÁRIO DO JAIRO + BONIFICAÇÃO 01/04/2026') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-04-01'
    AND descricao = 'SALÁRIO DO JAIRO + BONIFICAÇÃO 01/04/2026'
    AND valor = 1900.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-04-01', '2026-04-01', 'despesa', 'Outros', 'AGROMIX 01/04', 196.00, 'dinheiro', 'pago', 'import_planilha_2026_04_completo', '2026-04-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'AGROMIX 01/04') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'AGROMIX 01/04') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-04-01'
    AND descricao = 'AGROMIX 01/04'
    AND valor = 196.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-31', '2026-03-31', 'receita', 'Sucumbência', 'MARCELO MENDES SUCUMBÊNCIA', 1000.00, 'pix', 'recebido', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Sucumbência', 'MARCELO MENDES SUCUMBÊNCIA') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Sucumbência', 'MARCELO MENDES SUCUMBÊNCIA') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-03-31'
    AND descricao = 'MARCELO MENDES SUCUMBÊNCIA'
    AND valor = 1000.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-31', '2026-03-31', 'receita', 'Honorários Advocatícios', 'HONORÁRIOS MARIA FRANCINEIDE - HONORÁRIOS', 320.00, 'pix', 'recebido', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'HONORÁRIOS MARIA FRANCINEIDE - HONORÁRIOS') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'HONORÁRIOS MARIA FRANCINEIDE - HONORÁRIOS') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-03-31'
    AND descricao = 'HONORÁRIOS MARIA FRANCINEIDE - HONORÁRIOS'
    AND valor = 320.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-31', '2026-03-31', 'receita', 'Honorários Advocatícios', 'HONORÁRIOS MARIA LUZIA DOS SANTOS 1.', 324.20, 'boleto', 'recebido', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'HONORÁRIOS MARIA LUZIA DOS SANTOS 1.') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'HONORÁRIOS MARIA LUZIA DOS SANTOS 1.') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-03-31'
    AND descricao = 'HONORÁRIOS MARIA LUZIA DOS SANTOS 1.'
    AND valor = 324.20
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-31', '2026-03-31', 'receita', 'Honorários Advocatícios', 'HONORÁRIOS POR MENSALIDADE 31/03', 560.50, 'boleto', 'recebido', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'HONORÁRIOS POR MENSALIDADE 31/03') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'HONORÁRIOS POR MENSALIDADE 31/03') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-03-31'
    AND descricao = 'HONORÁRIOS POR MENSALIDADE 31/03'
    AND valor = 560.50
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-31', '2026-03-31', 'receita', 'Honorários Advocatícios', 'HONORÁRIOS - HERDEIROS DE MARIA VALDELINA', 990.00, 'pix', 'recebido', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'HONORÁRIOS - HERDEIROS DE MARIA VALDELINA') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'HONORÁRIOS - HERDEIROS DE MARIA VALDELINA') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-03-31'
    AND descricao = 'HONORÁRIOS - HERDEIROS DE MARIA VALDELINA'
    AND valor = 990.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-31', '2026-03-31', 'receita', 'Honorários Advocatícios', 'HONORÁRIOS DO SINDICATO 31/03', 2000.00, 'pix', 'recebido', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'HONORÁRIOS DO SINDICATO 31/03') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'HONORÁRIOS DO SINDICATO 31/03') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-03-31'
    AND descricao = 'HONORÁRIOS DO SINDICATO 31/03'
    AND valor = 2000.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-31', '2026-03-31', 'despesa', 'Outros', 'DIÁRIA 31-03 ROSEMARY CANDIDO MENDES', 120.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'DIÁRIA 31-03 ROSEMARY CANDIDO MENDES') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'DIÁRIA 31-03 ROSEMARY CANDIDO MENDES') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-03-31'
    AND descricao = 'DIÁRIA 31-03 ROSEMARY CANDIDO MENDES'
    AND valor = 120.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-31', '2026-03-31', 'despesa', 'Outros', 'RECRUTAMENTO ISABELA FANTIN AZEVEDO', 900.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'RECRUTAMENTO ISABELA FANTIN AZEVEDO') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'RECRUTAMENTO ISABELA FANTIN AZEVEDO') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-03-31'
    AND descricao = 'RECRUTAMENTO ISABELA FANTIN AZEVEDO'
    AND valor = 900.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-31', '2026-03-31', 'despesa', 'Outros', 'PARCEIRO ELENY MELO SOCIEDADE INDIVIDUAL DE ADVOCACIA', 600.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'PARCEIRO ELENY MELO SOCIEDADE INDIVIDUAL DE ADVOCACIA') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'PARCEIRO ELENY MELO SOCIEDADE INDIVIDUAL DE ADVOCACIA') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-03-31'
    AND descricao = 'PARCEIRO ELENY MELO SOCIEDADE INDIVIDUAL DE ADVOCACIA'
    AND valor = 600.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-30', '2026-03-30', 'receita', 'Honorários Advocatícios', 'HONORÁRIOS POR MENSALIDADE - MARILEIDE', 517.11, 'pix', 'recebido', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'HONORÁRIOS POR MENSALIDADE - MARILEIDE') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'HONORÁRIOS POR MENSALIDADE - MARILEIDE') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-03-30'
    AND descricao = 'HONORÁRIOS POR MENSALIDADE - MARILEIDE'
    AND valor = 517.11
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-30', '2026-03-30', 'receita', 'Honorários Advocatícios', 'HONORÁRIOS POR MENSALIDADE - FABIO RIBEIRO', 348.50, 'boleto', 'recebido', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'HONORÁRIOS POR MENSALIDADE - FABIO RIBEIRO') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'HONORÁRIOS POR MENSALIDADE - FABIO RIBEIRO') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-03-30'
    AND descricao = 'HONORÁRIOS POR MENSALIDADE - FABIO RIBEIRO'
    AND valor = 348.50
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-30', '2026-03-30', 'despesa', 'Outros', 'DIÁRIA MARIELZA 29/03', 120.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'DIÁRIA MARIELZA 29/03') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'DIÁRIA MARIELZA 29/03') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-03-30'
    AND descricao = 'DIÁRIA MARIELZA 29/03'
    AND valor = 120.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-30', '2026-03-30', 'despesa', 'Outros', 'DIÁRIA ORDALINDA 30/03', 79.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'DIÁRIA ORDALINDA 30/03') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'DIÁRIA ORDALINDA 30/03') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-03-30'
    AND descricao = 'DIÁRIA ORDALINDA 30/03'
    AND valor = 79.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-30', '2026-03-30', 'despesa', 'Outros', 'DIÁRIA SEBASTIÃO PAGO DIA 31/03', 20.00, 'dinheiro', 'pago', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'DIÁRIA SEBASTIÃO PAGO DIA 31/03') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'DIÁRIA SEBASTIÃO PAGO DIA 31/03') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-03-30'
    AND descricao = 'DIÁRIA SEBASTIÃO PAGO DIA 31/03'
    AND valor = 20.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-30', '2026-03-30', 'despesa', 'Outros', 'PARCEIRO - ELENY MELO SOCIEDADE INDIVIDUAL DE ADVOCACIA', 600.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'PARCEIRO - ELENY MELO SOCIEDADE INDIVIDUAL DE ADVOCACIA') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'PARCEIRO - ELENY MELO SOCIEDADE INDIVIDUAL DE ADVOCACIA') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-03-30'
    AND descricao = 'PARCEIRO - ELENY MELO SOCIEDADE INDIVIDUAL DE ADVOCACIA'
    AND valor = 600.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-29', '2026-03-29', 'despesa', 'Outros', 'MUCURIPE COMERCIO', 185.65, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'MUCURIPE COMERCIO') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'MUCURIPE COMERCIO') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-03-29'
    AND descricao = 'MUCURIPE COMERCIO'
    AND valor = 185.65
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-29', '2026-03-29', 'despesa', 'Combustível', 'COMBUSTÍVEL 29/03', 100.00, 'dinheiro', 'pago', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Combustível', 'COMBUSTÍVEL 29/03') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Combustível', 'COMBUSTÍVEL 29/03') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-03-29'
    AND descricao = 'COMBUSTÍVEL 29/03'
    AND valor = 100.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-27', '2026-03-27', 'despesa', 'Internet', 'MS COMPUTADOR - MAURICIO', 240.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Internet', 'MS COMPUTADOR - MAURICIO') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Internet', 'MS COMPUTADOR - MAURICIO') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-03-27'
    AND descricao = 'MS COMPUTADOR - MAURICIO'
    AND valor = 240.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-27', '2026-03-27', 'despesa', 'Outros', 'DIÁRIA ROSEMARY - ESCRITÓRIO CÂNDIDO MENDES', 123.25, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'DIÁRIA ROSEMARY - ESCRITÓRIO CÂNDIDO MENDES') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'DIÁRIA ROSEMARY - ESCRITÓRIO CÂNDIDO MENDES') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-03-27'
    AND descricao = 'DIÁRIA ROSEMARY - ESCRITÓRIO CÂNDIDO MENDES'
    AND valor = 123.25
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-27', '2026-03-27', 'despesa', 'Outros', 'DIÁRIA SEBASTIÃO 24 A 30/03', 100.00, 'dinheiro', 'pago', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'DIÁRIA SEBASTIÃO 24 A 30/03') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'DIÁRIA SEBASTIÃO 24 A 30/03') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-03-27'
    AND descricao = 'DIÁRIA SEBASTIÃO 24 A 30/03'
    AND valor = 100.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-27', '2026-03-27', 'despesa', 'Outros', 'COSTUREIRA FARDA', 30.00, 'dinheiro', 'pago', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'COSTUREIRA FARDA') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'COSTUREIRA FARDA') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-03-27'
    AND descricao = 'COSTUREIRA FARDA'
    AND valor = 30.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-27', '2026-03-27', 'despesa', 'Outros', 'REVISÃO CARRO -BACABA VEICULOS LTDA', 2330.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'REVISÃO CARRO -BACABA VEICULOS LTDA') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'REVISÃO CARRO -BACABA VEICULOS LTDA') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-03-27'
    AND descricao = 'REVISÃO CARRO -BACABA VEICULOS LTDA'
    AND valor = 2330.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-27', '2026-03-27', 'despesa', 'Outros', 'PIX SUELI PEREIRA DIAS 27/03', 3000.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-03-01', true,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'PIX SUELI PEREIRA DIAS 27/03') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'PIX SUELI PEREIRA DIAS 27/03') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-03-27'
    AND descricao = 'PIX SUELI PEREIRA DIAS 27/03'
    AND valor = 3000.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-26', '2026-03-26', 'receita', 'Honorários Advocatícios', 'HONORÁRIOS CAMILA ALVES DA CONCEIÇÃO 26/03', 379.50, 'pix', 'recebido', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'HONORÁRIOS CAMILA ALVES DA CONCEIÇÃO 26/03') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'HONORÁRIOS CAMILA ALVES DA CONCEIÇÃO 26/03') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-03-26'
    AND descricao = 'HONORÁRIOS CAMILA ALVES DA CONCEIÇÃO 26/03'
    AND valor = 379.50
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-26', '2026-03-26', 'receita', 'Sucumbência', 'HONORÁRIOS DE SUCUMBÊNCIA 26/03', 6726.81, 'transferencia', 'recebido', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Sucumbência', 'HONORÁRIOS DE SUCUMBÊNCIA 26/03') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Sucumbência', 'HONORÁRIOS DE SUCUMBÊNCIA 26/03') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-03-26'
    AND descricao = 'HONORÁRIOS DE SUCUMBÊNCIA 26/03'
    AND valor = 6726.81
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-26', '2026-03-26', 'despesa', 'Outros', 'PNEUS MODELO LTDA', 4750.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'PNEUS MODELO LTDA') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'PNEUS MODELO LTDA') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-03-26'
    AND descricao = 'PNEUS MODELO LTDA'
    AND valor = 4750.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-26', '2026-03-26', 'despesa', 'Combustível', 'COMBUSTÍVEL 26/03', 466.82, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Combustível', 'COMBUSTÍVEL 26/03') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Combustível', 'COMBUSTÍVEL 26/03') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-03-26'
    AND descricao = 'COMBUSTÍVEL 26/03'
    AND valor = 466.82
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-26', '2026-03-26', 'despesa', 'Outros', 'CARTÃO PORTO BANK', 5833.91, 'cartao_credito', 'pago', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'CARTÃO PORTO BANK') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'CARTÃO PORTO BANK') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-03-26'
    AND descricao = 'CARTÃO PORTO BANK'
    AND valor = 5833.91
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-25', '2026-03-25', 'receita', 'Honorários Advocatícios', 'HONORÁRIOS RODEILSON 25/03', 486.30, 'pix', 'recebido', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'HONORÁRIOS RODEILSON 25/03') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'HONORÁRIOS RODEILSON 25/03') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-03-25'
    AND descricao = 'HONORÁRIOS RODEILSON 25/03'
    AND valor = 486.30
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-25', '2026-03-25', 'receita', 'Honorários Advocatícios', 'HONORÁRIOS RAIMUNDO QUEIROZ TORRES', 9464.68, 'dinheiro', 'recebido', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'HONORÁRIOS RAIMUNDO QUEIROZ TORRES') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'HONORÁRIOS RAIMUNDO QUEIROZ TORRES') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-03-25'
    AND descricao = 'HONORÁRIOS RAIMUNDO QUEIROZ TORRES'
    AND valor = 9464.68
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-25', '2026-03-25', 'despesa', 'Marketing', 'MÍDIA 25/03', 1550.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Marketing', 'MÍDIA 25/03') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Marketing', 'MÍDIA 25/03') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-03-25'
    AND descricao = 'MÍDIA 25/03'
    AND valor = 1550.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-25', '2026-03-25', 'despesa', 'Outros', 'PASSAGEM LEONARDO', 130.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'PASSAGEM LEONARDO') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'PASSAGEM LEONARDO') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-03-25'
    AND descricao = 'PASSAGEM LEONARDO'
    AND valor = 130.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-24', '2026-03-24', 'receita', 'Honorários Advocatícios', 'HONORÁRIOS JOSENILSON', 2500.00, 'pix', 'recebido', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'HONORÁRIOS JOSENILSON') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'HONORÁRIOS JOSENILSON') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-03-24'
    AND descricao = 'HONORÁRIOS JOSENILSON'
    AND valor = 2500.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-23', '2026-03-23', 'receita', 'Honorários Advocatícios', 'HONORÁRIOS INICIAIS - CLAUDECI', 1000.00, 'dinheiro', 'recebido', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'HONORÁRIOS INICIAIS - CLAUDECI') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'HONORÁRIOS INICIAIS - CLAUDECI') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-03-23'
    AND descricao = 'HONORÁRIOS INICIAIS - CLAUDECI'
    AND valor = 1000.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-23', '2026-03-23', 'receita', 'Honorários Advocatícios', 'HONORÁRIOS ADVOCATICIOS ORLINDINA', 900.00, 'dinheiro', 'recebido', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'HONORÁRIOS ADVOCATICIOS ORLINDINA') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'HONORÁRIOS ADVOCATICIOS ORLINDINA') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-03-23'
    AND descricao = 'HONORÁRIOS ADVOCATICIOS ORLINDINA'
    AND valor = 900.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-23', '2026-03-23', 'receita', 'Honorários Advocatícios', 'HONORÁRIOS DE SUCUMBÊNCIA - RAIMUNDO TORRES', 3215.06, 'pix', 'recebido', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'HONORÁRIOS DE SUCUMBÊNCIA - RAIMUNDO TORRES') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'HONORÁRIOS DE SUCUMBÊNCIA - RAIMUNDO TORRES') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-03-23'
    AND descricao = 'HONORÁRIOS DE SUCUMBÊNCIA - RAIMUNDO TORRES'
    AND valor = 3215.06
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-23', '2026-03-23', 'despesa', 'Outros', 'DIÁRIA ORDALINDA DIA 23/03', 50.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'DIÁRIA ORDALINDA DIA 23/03') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'DIÁRIA ORDALINDA DIA 23/03') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-03-23'
    AND descricao = 'DIÁRIA ORDALINDA DIA 23/03'
    AND valor = 50.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-23', '2026-03-23', 'despesa', 'Outros', 'DIÁRIA MARIEL REFERENTE A 22/03', 130.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'DIÁRIA MARIEL REFERENTE A 22/03') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'DIÁRIA MARIEL REFERENTE A 22/03') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-03-23'
    AND descricao = 'DIÁRIA MARIEL REFERENTE A 22/03'
    AND valor = 130.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-23', '2026-03-23', 'despesa', 'Outros', 'MILHO QUEBRADO - MARAMBAIA', 67.20, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'MILHO QUEBRADO - MARAMBAIA') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'MILHO QUEBRADO - MARAMBAIA') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-03-23'
    AND descricao = 'MILHO QUEBRADO - MARAMBAIA'
    AND valor = 67.20
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-23', '2026-03-23', 'despesa', 'Combustível', 'COMBUSTÍVEL MOTO', 20.00, 'dinheiro', 'pago', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Combustível', 'COMBUSTÍVEL MOTO') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Combustível', 'COMBUSTÍVEL MOTO') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-03-23'
    AND descricao = 'COMBUSTÍVEL MOTO'
    AND valor = 20.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-23', '2026-03-23', 'despesa', 'Outros', 'FRUTAS 23/03', 25.00, 'dinheiro', 'pago', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'FRUTAS 23/03') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'FRUTAS 23/03') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-03-23'
    AND descricao = 'FRUTAS 23/03'
    AND valor = 25.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-23', '2026-03-23', 'despesa', 'Outros', 'DIÁRIAS SEBASTIÃO 23/03', 180.00, 'dinheiro', 'pago', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'DIÁRIAS SEBASTIÃO 23/03') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'DIÁRIAS SEBASTIÃO 23/03') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-03-23'
    AND descricao = 'DIÁRIAS SEBASTIÃO 23/03'
    AND valor = 180.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-22', '2026-03-22', 'receita', 'Honorários Advocatícios', 'HONORÁRIOS CARLOS MONTEIRO 22/03', 500.00, 'pix', 'recebido', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'HONORÁRIOS CARLOS MONTEIRO 22/03') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'HONORÁRIOS CARLOS MONTEIRO 22/03') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-03-22'
    AND descricao = 'HONORÁRIOS CARLOS MONTEIRO 22/03'
    AND valor = 500.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-22', '2026-03-22', 'despesa', 'Material de Escritório', 'LAUNCH PAD TECNOLOGIA, SERVICOS E PAGAMENTOS LTDA.', 694.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Material de Escritório', 'LAUNCH PAD TECNOLOGIA, SERVICOS E PAGAMENTOS LTDA.') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Material de Escritório', 'LAUNCH PAD TECNOLOGIA, SERVICOS E PAGAMENTOS LTDA.') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-03-22'
    AND descricao = 'LAUNCH PAD TECNOLOGIA, SERVICOS E PAGAMENTOS LTDA.'
    AND valor = 694.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-21', '2026-03-21', 'despesa', 'Outros', 'PIX SUELI 21/03', 3000.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-03-01', true,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'PIX SUELI 21/03') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'PIX SUELI 21/03') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-03-21'
    AND descricao = 'PIX SUELI 21/03'
    AND valor = 3000.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-20', '2026-03-20', 'receita', 'Honorários Advocatícios', 'HONORÁRIOS LEONILDA ALVES', 2673.30, 'pix', 'recebido', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'HONORÁRIOS LEONILDA ALVES') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'HONORÁRIOS LEONILDA ALVES') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-03-20'
    AND descricao = 'HONORÁRIOS LEONILDA ALVES'
    AND valor = 2673.30
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-20', '2026-03-20', 'despesa', 'Impostos', 'GuiaPagamento - 20/03', 600.79, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Impostos', 'GuiaPagamento - 20/03') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Impostos', 'GuiaPagamento - 20/03') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-03-20'
    AND descricao = 'GuiaPagamento - 20/03'
    AND valor = 600.79
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-20', '2026-03-20', 'despesa', 'Impostos', 'Documento de Arrecadação do Simples Nacional', 7761.25, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Impostos', 'Documento de Arrecadação do Simples Nacional') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Impostos', 'Documento de Arrecadação do Simples Nacional') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-03-20'
    AND descricao = 'Documento de Arrecadação do Simples Nacional'
    AND valor = 7761.25
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-19', '2026-03-19', 'receita', 'Alvará', 'HONORARIOSM MARIA DE LOURDES', 20810.00, 'dinheiro', 'recebido', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Alvará', 'HONORARIOSM MARIA DE LOURDES') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Alvará', 'HONORARIOSM MARIA DE LOURDES') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-03-19'
    AND descricao = 'HONORARIOSM MARIA DE LOURDES'
    AND valor = 20810.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-19', '2026-03-19', 'despesa', 'Internet', 'INTERNET RECEPÇÃO 19/03', 105.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Internet', 'INTERNET RECEPÇÃO 19/03') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Internet', 'INTERNET RECEPÇÃO 19/03') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-03-19'
    AND descricao = 'INTERNET RECEPÇÃO 19/03'
    AND valor = 105.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-19', '2026-03-19', 'despesa', 'Internet', 'INTERNET SALA SUELI 19/03', 150.00, 'boleto', 'pago', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Internet', 'INTERNET SALA SUELI 19/03') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Internet', 'INTERNET SALA SUELI 19/03') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-03-19'
    AND descricao = 'INTERNET SALA SUELI 19/03'
    AND valor = 150.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-19', '2026-03-19', 'despesa', 'Internet', 'INTERNET CASA SUELI 19/03', 135.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Internet', 'INTERNET CASA SUELI 19/03') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Internet', 'INTERNET CASA SUELI 19/03') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-03-19'
    AND descricao = 'INTERNET CASA SUELI 19/03'
    AND valor = 135.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-19', '2026-03-19', 'despesa', 'Outros', 'DIÁRIA MARIELZA 15/03/2026', 120.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'DIÁRIA MARIELZA 15/03/2026') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'DIÁRIA MARIELZA 15/03/2026') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-03-19'
    AND descricao = 'DIÁRIA MARIELZA 15/03/2026'
    AND valor = 120.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-19', '2026-03-19', 'despesa', 'Outros', 'PETIÇÕES - SUELLANE RAFAELLE', 450.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'PETIÇÕES - SUELLANE RAFAELLE') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'PETIÇÕES - SUELLANE RAFAELLE') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-03-19'
    AND descricao = 'PETIÇÕES - SUELLANE RAFAELLE'
    AND valor = 450.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-19', '2026-03-19', 'despesa', 'Combustível', 'AMERICANO COMERCIO DE COMBUSTIVEIS LTDA', 140.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Combustível', 'AMERICANO COMERCIO DE COMBUSTIVEIS LTDA') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Combustível', 'AMERICANO COMERCIO DE COMBUSTIVEIS LTDA') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-03-19'
    AND descricao = 'AMERICANO COMERCIO DE COMBUSTIVEIS LTDA'
    AND valor = 140.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-19', '2026-03-19', 'despesa', 'Combustível', 'A.L.S. COMBUSTIVEIS LTDA', 135.42, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Combustível', 'A.L.S. COMBUSTIVEIS LTDA') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Combustível', 'A.L.S. COMBUSTIVEIS LTDA') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-03-19'
    AND descricao = 'A.L.S. COMBUSTIVEIS LTDA'
    AND valor = 135.42
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-17', '2026-03-17', 'receita', 'Honorários Advocatícios', 'HONORÁRIOS ELIANA DE LIMA ALMEIDA', 4979.00, 'pix', 'recebido', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'HONORÁRIOS ELIANA DE LIMA ALMEIDA') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'HONORÁRIOS ELIANA DE LIMA ALMEIDA') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-03-17'
    AND descricao = 'HONORÁRIOS ELIANA DE LIMA ALMEIDA'
    AND valor = 4979.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-17', '2026-03-17', 'despesa', 'Combustível', 'COMBUSTÍVEL - SUELI', 369.24, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Combustível', 'COMBUSTÍVEL - SUELI') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Combustível', 'COMBUSTÍVEL - SUELI') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-03-17'
    AND descricao = 'COMBUSTÍVEL - SUELI'
    AND valor = 369.24
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-17', '2026-03-17', 'despesa', 'Outros', 'CRÉDITO ALVARÁ CLIENTE ANA RAQUEL', 3268.81, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'CRÉDITO ALVARÁ CLIENTE ANA RAQUEL') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'CRÉDITO ALVARÁ CLIENTE ANA RAQUEL') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-03-17'
    AND descricao = 'CRÉDITO ALVARÁ CLIENTE ANA RAQUEL'
    AND valor = 3268.81
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-16', '2026-03-16', 'receita', 'Honorários Advocatícios', 'HONORÁRIOS POR MENSALIDADE CLEMILSON', 3220.00, 'pix', 'recebido', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'HONORÁRIOS POR MENSALIDADE CLEMILSON') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'HONORÁRIOS POR MENSALIDADE CLEMILSON') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-03-16'
    AND descricao = 'HONORÁRIOS POR MENSALIDADE CLEMILSON'
    AND valor = 3220.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-16', '2026-03-16', 'despesa', 'Material de Escritório', 'CONSERTO AR CONDICIONADA CANDIDO MENDES', 200.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Material de Escritório', 'CONSERTO AR CONDICIONADA CANDIDO MENDES') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Material de Escritório', 'CONSERTO AR CONDICIONADA CANDIDO MENDES') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-03-16'
    AND descricao = 'CONSERTO AR CONDICIONADA CANDIDO MENDES'
    AND valor = 200.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-15', '2026-03-15', 'despesa', 'Outros', 'ITAU UNIBANCO HOLDING S A', 3916.22, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'ITAU UNIBANCO HOLDING S A') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'ITAU UNIBANCO HOLDING S A') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-03-15'
    AND descricao = 'ITAU UNIBANCO HOLDING S A'
    AND valor = 3916.22
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-15', '2026-03-15', 'despesa', 'Outros', 'PIX SUELI 15/03', 1700.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-03-01', true,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'PIX SUELI 15/03') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'PIX SUELI 15/03') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-03-15'
    AND descricao = 'PIX SUELI 15/03'
    AND valor = 1700.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-13', '2026-03-13', 'despesa', 'Outros', 'SAFE 13/03', 75000.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'SAFE 13/03') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'SAFE 13/03') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-03-13'
    AND descricao = 'SAFE 13/03'
    AND valor = 75000.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-13', '2026-03-13', 'despesa', 'Outros', 'COMPRA SCRIPT', 194.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'COMPRA SCRIPT') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'COMPRA SCRIPT') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-03-13'
    AND descricao = 'COMPRA SCRIPT'
    AND valor = 194.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-12', '2026-03-12', 'receita', 'Honorários Advocatícios', 'HONORÁRIOS POR MENSALIDADE ADRIANO SILVA AMORIM', 2165.00, 'pix', 'recebido', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'HONORÁRIOS POR MENSALIDADE ADRIANO SILVA AMORIM') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'HONORÁRIOS POR MENSALIDADE ADRIANO SILVA AMORIM') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-03-12'
    AND descricao = 'HONORÁRIOS POR MENSALIDADE ADRIANO SILVA AMORIM'
    AND valor = 2165.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-12', '2026-03-12', 'receita', 'Honorários Advocatícios', 'HONORÁRIOS POR MENSALIDADE MARIA JANAINA', 507.20, 'boleto', 'recebido', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'HONORÁRIOS POR MENSALIDADE MARIA JANAINA') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'HONORÁRIOS POR MENSALIDADE MARIA JANAINA') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-03-12'
    AND descricao = 'HONORÁRIOS POR MENSALIDADE MARIA JANAINA'
    AND valor = 507.20
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-12', '2026-03-12', 'receita', 'Honorários Advocatícios', 'HONORÁRIOS MARIA DO ESPIRITO SANTO ARAUJO FREITAS', 1416.80, 'dinheiro', 'recebido', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'HONORÁRIOS MARIA DO ESPIRITO SANTO ARAUJO FREITAS') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'HONORÁRIOS MARIA DO ESPIRITO SANTO ARAUJO FREITAS') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-03-12'
    AND descricao = 'HONORÁRIOS MARIA DO ESPIRITO SANTO ARAUJO FREITAS'
    AND valor = 1416.80
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-12', '2026-03-12', 'receita', 'Honorários Advocatícios', 'HONORÁRIOS POR MENSALIDADE ACORDO LIDIA', 1800.00, 'pix', 'recebido', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'HONORÁRIOS POR MENSALIDADE ACORDO LIDIA') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'HONORÁRIOS POR MENSALIDADE ACORDO LIDIA') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-03-12'
    AND descricao = 'HONORÁRIOS POR MENSALIDADE ACORDO LIDIA'
    AND valor = 1800.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-12', '2026-03-12', 'despesa', 'Outros', 'DIÁRIA MARIELZA 12/03', 120.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'DIÁRIA MARIELZA 12/03') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'DIÁRIA MARIELZA 12/03') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-03-12'
    AND descricao = 'DIÁRIA MARIELZA 12/03'
    AND valor = 120.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-12', '2026-03-12', 'despesa', 'Outros', 'CONSULTA DEMISSIONAL ELLEN', 250.00, 'dinheiro', 'pago', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'CONSULTA DEMISSIONAL ELLEN') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'CONSULTA DEMISSIONAL ELLEN') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-03-12'
    AND descricao = 'CONSULTA DEMISSIONAL ELLEN'
    AND valor = 250.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-11', '2026-03-11', 'receita', 'Honorários Advocatícios', 'HONORÁRIO PRECATÓRIO - RAIMUNDO BRIGIDO', 6463.48, 'transferencia', 'recebido', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'HONORÁRIO PRECATÓRIO - RAIMUNDO BRIGIDO') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'HONORÁRIO PRECATÓRIO - RAIMUNDO BRIGIDO') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-03-11'
    AND descricao = 'HONORÁRIO PRECATÓRIO - RAIMUNDO BRIGIDO'
    AND valor = 6463.48
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-11', '2026-03-11', 'receita', 'Honorários Advocatícios', 'HONORÁRIOS PRECATÓRIO - ELMA MOREIRA LIMA', 4482.28, 'transferencia', 'recebido', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'HONORÁRIOS PRECATÓRIO - ELMA MOREIRA LIMA') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'HONORÁRIOS PRECATÓRIO - ELMA MOREIRA LIMA') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-03-11'
    AND descricao = 'HONORÁRIOS PRECATÓRIO - ELMA MOREIRA LIMA'
    AND valor = 4482.28
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-11', '2026-03-11', 'receita', 'Sucumbência', 'HONORÁRIOS DE SUCUMBÊNCIA - MUNICÍPIO DE LUIS DOMINGUES', 15862.49, 'transferencia', 'recebido', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Sucumbência', 'HONORÁRIOS DE SUCUMBÊNCIA - MUNICÍPIO DE LUIS DOMINGUES') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Sucumbência', 'HONORÁRIOS DE SUCUMBÊNCIA - MUNICÍPIO DE LUIS DOMINGUES') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-03-11'
    AND descricao = 'HONORÁRIOS DE SUCUMBÊNCIA - MUNICÍPIO DE LUIS DOMINGUES'
    AND valor = 15862.49
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-11', '2026-03-11', 'receita', 'Honorários Advocatícios', 'HONORÁRIOS PRECATÓRIO - JAIRON CESAR', 7566.59, 'transferencia', 'recebido', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'HONORÁRIOS PRECATÓRIO - JAIRON CESAR') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'HONORÁRIOS PRECATÓRIO - JAIRON CESAR') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-03-11'
    AND descricao = 'HONORÁRIOS PRECATÓRIO - JAIRON CESAR'
    AND valor = 7566.59
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-11', '2026-03-11', 'receita', 'Honorários Advocatícios', 'HONORÁRIOS PRECATÓRIO - ASSUNTA DE JESUS', 9514.79, 'transferencia', 'recebido', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'HONORÁRIOS PRECATÓRIO - ASSUNTA DE JESUS') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'HONORÁRIOS PRECATÓRIO - ASSUNTA DE JESUS') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-03-11'
    AND descricao = 'HONORÁRIOS PRECATÓRIO - ASSUNTA DE JESUS'
    AND valor = 9514.79
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-11', '2026-03-11', 'receita', 'Honorários Advocatícios', 'HONORÁRIOS JOSÉ GILDENIR', 14785.91, 'pix', 'recebido', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'HONORÁRIOS JOSÉ GILDENIR') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'HONORÁRIOS JOSÉ GILDENIR') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-03-11'
    AND descricao = 'HONORÁRIOS JOSÉ GILDENIR'
    AND valor = 14785.91
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-11', '2026-03-11', 'receita', 'Honorários Advocatícios', 'ONORÁRIOS CLAUDEMIR RIBEIRO - PRECATÓRIO', 21092.59, 'transferencia', 'recebido', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'ONORÁRIOS CLAUDEMIR RIBEIRO - PRECATÓRIO') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'ONORÁRIOS CLAUDEMIR RIBEIRO - PRECATÓRIO') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-03-11'
    AND descricao = 'ONORÁRIOS CLAUDEMIR RIBEIRO - PRECATÓRIO'
    AND valor = 21092.59
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-11', '2026-03-11', 'despesa', 'Impostos', 'FGTS 11/03', 280.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Impostos', 'FGTS 11/03') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Impostos', 'FGTS 11/03') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-03-11'
    AND descricao = 'FGTS 11/03'
    AND valor = 280.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-11', '2026-03-11', 'despesa', 'Outros', 'PIX SUELI 11/03', 5000.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-03-01', true,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'PIX SUELI 11/03') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'PIX SUELI 11/03') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-03-11'
    AND descricao = 'PIX SUELI 11/03'
    AND valor = 5000.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-10', '2026-03-10', 'despesa', 'Salários', 'CONTADOR AYLTON', 400.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Salários', 'CONTADOR AYLTON') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Salários', 'CONTADOR AYLTON') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-03-10'
    AND descricao = 'CONTADOR AYLTON'
    AND valor = 400.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-10', '2026-03-10', 'despesa', 'Internet', 'INTERNET CANDIDO MENDES 10/03', 105.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Internet', 'INTERNET CANDIDO MENDES 10/03') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Internet', 'INTERNET CANDIDO MENDES 10/03') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-03-10'
    AND descricao = 'INTERNET CANDIDO MENDES 10/03'
    AND valor = 105.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-10', '2026-03-10', 'despesa', 'Outros', 'ADVBOX 10/03', 1739.60, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'ADVBOX 10/03') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'ADVBOX 10/03') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-03-10'
    AND descricao = 'ADVBOX 10/03'
    AND valor = 1739.60
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-10', '2026-03-10', 'despesa', 'Outros', 'DIÁRIA ROSEMARY 10/03', 85.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'DIÁRIA ROSEMARY 10/03') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'DIÁRIA ROSEMARY 10/03') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-03-10'
    AND descricao = 'DIÁRIA ROSEMARY 10/03'
    AND valor = 85.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-10', '2026-03-10', 'despesa', 'Combustível', 'COMBUSTÍVEL CÂNDIDO MENDES - SUZANE E JAIRO', 100.00, 'dinheiro', 'pago', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Combustível', 'COMBUSTÍVEL CÂNDIDO MENDES - SUZANE E JAIRO') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Combustível', 'COMBUSTÍVEL CÂNDIDO MENDES - SUZANE E JAIRO') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-03-10'
    AND descricao = 'COMBUSTÍVEL CÂNDIDO MENDES - SUZANE E JAIRO'
    AND valor = 100.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-10', '2026-03-10', 'despesa', 'Outros', 'TARIFA BANCÁRIA', 126.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'TARIFA BANCÁRIA') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'TARIFA BANCÁRIA') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-03-10'
    AND descricao = 'TARIFA BANCÁRIA'
    AND valor = 126.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-10', '2026-03-10', 'despesa', 'Outros', 'CARTÃO DE CRÉDITO 10/03', 5101.84, 'cartao_credito', 'pago', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'CARTÃO DE CRÉDITO 10/03') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'CARTÃO DE CRÉDITO 10/03') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-03-10'
    AND descricao = 'CARTÃO DE CRÉDITO 10/03'
    AND valor = 5101.84
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-09', '2026-03-09', 'receita', 'Honorários Advocatícios', 'HONORÁRIOS POR MENSALIDADE 5/7- ROSANA DA CUNHA TAVARES', 628.57, 'boleto', 'recebido', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'HONORÁRIOS POR MENSALIDADE 5/7- ROSANA DA CUNHA TAVARES') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'HONORÁRIOS POR MENSALIDADE 5/7- ROSANA DA CUNHA TAVARES') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-03-09'
    AND descricao = 'HONORÁRIOS POR MENSALIDADE 5/7- ROSANA DA CUNHA TAVARES'
    AND valor = 628.57
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-09', '2026-03-09', 'despesa', 'Outros', 'DIÁRIA SEBASTIÃO 06 A 10/03', 60.00, 'dinheiro', 'pago', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'DIÁRIA SEBASTIÃO 06 A 10/03') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'DIÁRIA SEBASTIÃO 06 A 10/03') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-03-09'
    AND descricao = 'DIÁRIA SEBASTIÃO 06 A 10/03'
    AND valor = 60.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-09', '2026-03-09', 'despesa', 'Material de Escritório', 'LEMOS SUPERMERCADO', 1071.95, 'dinheiro', 'pago', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Material de Escritório', 'LEMOS SUPERMERCADO') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Material de Escritório', 'LEMOS SUPERMERCADO') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-03-09'
    AND descricao = 'LEMOS SUPERMERCADO'
    AND valor = 1071.95
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-09', '2026-03-09', 'despesa', 'Material de Escritório', 'COMPRA HILDA - QUADRO E PAPEL', 33.00, 'dinheiro', 'pago', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Material de Escritório', 'COMPRA HILDA - QUADRO E PAPEL') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Material de Escritório', 'COMPRA HILDA - QUADRO E PAPEL') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-03-09'
    AND descricao = 'COMPRA HILDA - QUADRO E PAPEL'
    AND valor = 33.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-09', '2026-03-09', 'despesa', 'Outros', 'EXTINTOR DE INCÊNDIO CO2 - SITONIO RANGEL', 230.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'EXTINTOR DE INCÊNDIO CO2 - SITONIO RANGEL') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'EXTINTOR DE INCÊNDIO CO2 - SITONIO RANGEL') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-03-09'
    AND descricao = 'EXTINTOR DE INCÊNDIO CO2 - SITONIO RANGEL'
    AND valor = 230.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-09', '2026-03-09', 'despesa', 'Outros', 'PIX SUELI - PESSOAL 09/03', 3000.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-03-01', true,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'PIX SUELI - PESSOAL 09/03') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'PIX SUELI - PESSOAL 09/03') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-03-09'
    AND descricao = 'PIX SUELI - PESSOAL 09/03'
    AND valor = 3000.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-08', '2026-03-08', 'despesa', 'Combustível', 'COMBUSTIVEL VIAGEM SUELI', 300.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Combustível', 'COMBUSTIVEL VIAGEM SUELI') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Combustível', 'COMBUSTIVEL VIAGEM SUELI') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-03-08'
    AND descricao = 'COMBUSTIVEL VIAGEM SUELI'
    AND valor = 300.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-07', '2026-03-07', 'despesa', 'Outros', 'PIX SUELI - PESSOAL 07/03', 2496.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-03-01', true,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'PIX SUELI - PESSOAL 07/03') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'PIX SUELI - PESSOAL 07/03') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-03-07'
    AND descricao = 'PIX SUELI - PESSOAL 07/03'
    AND valor = 2496.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-06', '2026-03-06', 'receita', 'Honorários Advocatícios', 'HONORÁRIOS ADVOCATICIOS - CLAUDINEI FREITAS DOS SANTOS', 9000.00, 'pix', 'recebido', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'HONORÁRIOS ADVOCATICIOS - CLAUDINEI FREITAS DOS SANTOS') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'HONORÁRIOS ADVOCATICIOS - CLAUDINEI FREITAS DOS SANTOS') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-03-06'
    AND descricao = 'HONORÁRIOS ADVOCATICIOS - CLAUDINEI FREITAS DOS SANTOS'
    AND valor = 9000.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-06', '2026-03-06', 'receita', 'Honorários Advocatícios', 'HONORÁRIOS POR MENSALIDADE 2/2-MARIA RAIMUNDA RIBAMAR COSTA', 759.00, 'boleto', 'recebido', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'HONORÁRIOS POR MENSALIDADE 2/2-MARIA RAIMUNDA RIBAMAR COSTA') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'HONORÁRIOS POR MENSALIDADE 2/2-MARIA RAIMUNDA RIBAMAR COSTA') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-03-06'
    AND descricao = 'HONORÁRIOS POR MENSALIDADE 2/2-MARIA RAIMUNDA RIBAMAR COSTA'
    AND valor = 759.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-06', '2026-03-06', 'despesa', 'Outros', 'DIÁRIA SEBASTIÃO - 27/02 A 05/03/2026', 100.00, 'dinheiro', 'pago', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'DIÁRIA SEBASTIÃO - 27/02 A 05/03/2026') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'DIÁRIA SEBASTIÃO - 27/02 A 05/03/2026') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-03-06'
    AND descricao = 'DIÁRIA SEBASTIÃO - 27/02 A 05/03/2026'
    AND valor = 100.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-06', '2026-03-06', 'despesa', 'Material de Escritório', 'PAPEL MICA PAREDE - mpqrinter', 418.32, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Material de Escritório', 'PAPEL MICA PAREDE - mpqrinter') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Material de Escritório', 'PAPEL MICA PAREDE - mpqrinter') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-03-06'
    AND descricao = 'PAPEL MICA PAREDE - mpqrinter'
    AND valor = 418.32
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-05', '2026-03-05', 'receita', 'Honorários Advocatícios', 'HONORÁRIOS ADVOCATÍCIOS MARIENE SILVA 05/03', 6600.00, 'transferencia', 'recebido', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'HONORÁRIOS ADVOCATÍCIOS MARIENE SILVA 05/03') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'HONORÁRIOS ADVOCATÍCIOS MARIENE SILVA 05/03') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-03-05'
    AND descricao = 'HONORÁRIOS ADVOCATÍCIOS MARIENE SILVA 05/03'
    AND valor = 6600.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-05', '2026-03-05', 'despesa', 'Outros', 'BOLO - JAIRO', 140.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'BOLO - JAIRO') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'BOLO - JAIRO') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-03-05'
    AND descricao = 'BOLO - JAIRO'
    AND valor = 140.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-05', '2026-03-05', 'despesa', 'Outros', 'DIÁRIA ORDALINDA -04/03/2026', 50.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'DIÁRIA ORDALINDA -04/03/2026') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'DIÁRIA ORDALINDA -04/03/2026') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-03-05'
    AND descricao = 'DIÁRIA ORDALINDA -04/03/2026'
    AND valor = 50.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-05', '2026-03-05', 'despesa', 'Combustível', 'COMBUSTÍVEL JAIRO CANDIDO MENDES', 80.00, 'dinheiro', 'pago', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Combustível', 'COMBUSTÍVEL JAIRO CANDIDO MENDES') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Combustível', 'COMBUSTÍVEL JAIRO CANDIDO MENDES') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-03-05'
    AND descricao = 'COMBUSTÍVEL JAIRO CANDIDO MENDES'
    AND valor = 80.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-05', '2026-03-05', 'despesa', 'Salários', 'SALÁRIO REFERENTE AO MÊS DE FEVEREIRO WEMERSON BORGES', 3000.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Salários', 'SALÁRIO REFERENTE AO MÊS DE FEVEREIRO WEMERSON BORGES') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Salários', 'SALÁRIO REFERENTE AO MÊS DE FEVEREIRO WEMERSON BORGES') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-03-05'
    AND descricao = 'SALÁRIO REFERENTE AO MÊS DE FEVEREIRO WEMERSON BORGES'
    AND valor = 3000.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-05', '2026-03-05', 'despesa', 'Salários', 'SALÁRIO LEONARDO RIBEIRO 05/03', 1900.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Salários', 'SALÁRIO LEONARDO RIBEIRO 05/03') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Salários', 'SALÁRIO LEONARDO RIBEIRO 05/03') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-03-05'
    AND descricao = 'SALÁRIO LEONARDO RIBEIRO 05/03'
    AND valor = 1900.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-05', '2026-03-05', 'despesa', 'Outros', 'PIX SUELI - PESSOAL 05/03', 3000.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-03-01', true,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'PIX SUELI - PESSOAL 05/03') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'PIX SUELI - PESSOAL 05/03') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-03-05'
    AND descricao = 'PIX SUELI - PESSOAL 05/03'
    AND valor = 3000.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-04', '2026-03-04', 'receita', 'Honorários Advocatícios', 'HONORÁRIOS POR MENSALIDADE 5/6', 670.00, 'dinheiro', 'recebido', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'HONORÁRIOS POR MENSALIDADE 5/6') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'HONORÁRIOS POR MENSALIDADE 5/6') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-03-04'
    AND descricao = 'HONORÁRIOS POR MENSALIDADE 5/6'
    AND valor = 670.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-04', '2026-03-04', 'receita', 'Honorários Advocatícios', 'HONORÁRIOS ORLINDINA', 900.00, 'dinheiro', 'recebido', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'HONORÁRIOS ORLINDINA') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'HONORÁRIOS ORLINDINA') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-03-04'
    AND descricao = 'HONORÁRIOS ORLINDINA'
    AND valor = 900.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-04', '2026-03-04', 'receita', 'Honorários Advocatícios', 'ENTRADA DE HONORÁRIOS ADVOCATÍCIOS DEUZIRENE CORREA', 3000.00, 'dinheiro', 'recebido', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'ENTRADA DE HONORÁRIOS ADVOCATÍCIOS DEUZIRENE CORREA') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'ENTRADA DE HONORÁRIOS ADVOCATÍCIOS DEUZIRENE CORREA') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-03-04'
    AND descricao = 'ENTRADA DE HONORÁRIOS ADVOCATÍCIOS DEUZIRENE CORREA'
    AND valor = 3000.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-04', '2026-03-04', 'receita', 'Honorários Advocatícios', 'HONORÁRIOS POR MENSALIDADE 2/3 ANTONIO RIBAMAR', 821.60, 'dinheiro', 'recebido', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'HONORÁRIOS POR MENSALIDADE 2/3 ANTONIO RIBAMAR') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'HONORÁRIOS POR MENSALIDADE 2/3 ANTONIO RIBAMAR') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-03-04'
    AND descricao = 'HONORÁRIOS POR MENSALIDADE 2/3 ANTONIO RIBAMAR'
    AND valor = 821.60
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-04', '2026-03-04', 'receita', 'Honorários Advocatícios', 'HONORÁRIOS ADVOCATÍCIOS VALDEMAR - APOSENTADORIA', 6600.00, 'dinheiro', 'recebido', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'HONORÁRIOS ADVOCATÍCIOS VALDEMAR - APOSENTADORIA') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'HONORÁRIOS ADVOCATÍCIOS VALDEMAR - APOSENTADORIA') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-03-04'
    AND descricao = 'HONORÁRIOS ADVOCATÍCIOS VALDEMAR - APOSENTADORIA'
    AND valor = 6600.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-04', '2026-03-04', 'despesa', 'Outros', 'TRANSFERENCIA SUELI 04/03', 6000.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-03-01', true,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'TRANSFERENCIA SUELI 04/03') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'TRANSFERENCIA SUELI 04/03') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-03-04'
    AND descricao = 'TRANSFERENCIA SUELI 04/03'
    AND valor = 6000.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-03', '2026-03-03', 'receita', 'Honorários Advocatícios', 'HONORÁRIOS POR MENSALIDADE - MARIA REGINA ASSUNÇÃO DA SILVA', 600.00, 'dinheiro', 'recebido', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'HONORÁRIOS POR MENSALIDADE - MARIA REGINA ASSUNÇÃO DA SILVA') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'HONORÁRIOS POR MENSALIDADE - MARIA REGINA ASSUNÇÃO DA SILVA') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-03-03'
    AND descricao = 'HONORÁRIOS POR MENSALIDADE - MARIA REGINA ASSUNÇÃO DA SILVA'
    AND valor = 600.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-03', '2026-03-03', 'receita', 'Honorários Advocatícios', 'HONORÁRIOS POR MENSALIDADE - 7/9- MARILEIDE BARBOSA RAMOS', 517.11, 'boleto', 'recebido', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'HONORÁRIOS POR MENSALIDADE - 7/9- MARILEIDE BARBOSA RAMOS') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'HONORÁRIOS POR MENSALIDADE - 7/9- MARILEIDE BARBOSA RAMOS') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-03-03'
    AND descricao = 'HONORÁRIOS POR MENSALIDADE - 7/9- MARILEIDE BARBOSA RAMOS'
    AND valor = 517.11
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-03', '2026-03-03', 'receita', 'Honorários Advocatícios', 'HONORÁRIOS POR MENSALIDADE 4/5 - PAULO RONALDO', 820.00, 'boleto', 'recebido', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'HONORÁRIOS POR MENSALIDADE 4/5 - PAULO RONALDO') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'HONORÁRIOS POR MENSALIDADE 4/5 - PAULO RONALDO') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-03-03'
    AND descricao = 'HONORÁRIOS POR MENSALIDADE 4/5 - PAULO RONALDO'
    AND valor = 820.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-03', '2026-03-03', 'receita', 'Honorários Advocatícios', 'HONORÁRIOS POR MENSALIDADE - MARISTELA DA SILVA DE SOUSA', 648.40, 'boleto', 'recebido', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'HONORÁRIOS POR MENSALIDADE - MARISTELA DA SILVA DE SOUSA') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'HONORÁRIOS POR MENSALIDADE - MARISTELA DA SILVA DE SOUSA') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-03-03'
    AND descricao = 'HONORÁRIOS POR MENSALIDADE - MARISTELA DA SILVA DE SOUSA'
    AND valor = 648.40
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-03', '2026-03-03', 'receita', 'Honorários Advocatícios', 'VARELLA ADVOCACIA - PARCERIA', 1655.30, 'pix', 'recebido', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'VARELLA ADVOCACIA - PARCERIA') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'VARELLA ADVOCACIA - PARCERIA') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-03-03'
    AND descricao = 'VARELLA ADVOCACIA - PARCERIA'
    AND valor = 1655.30
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-03', '2026-03-03', 'despesa', 'Outros', 'DIÁRIA MARA - CANDID MENDES 03/03/2026', 131.35, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'DIÁRIA MARA - CANDID MENDES 03/03/2026') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'DIÁRIA MARA - CANDID MENDES 03/03/2026') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-03-03'
    AND descricao = 'DIÁRIA MARA - CANDID MENDES 03/03/2026'
    AND valor = 131.35
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-03', '2026-03-03', 'despesa', 'Outros', 'TRANSFERENCIQ SUELI 03/03', 3000.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-03-01', true,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'TRANSFERENCIQ SUELI 03/03') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'TRANSFERENCIQ SUELI 03/03') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-03-03'
    AND descricao = 'TRANSFERENCIQ SUELI 03/03'
    AND valor = 3000.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-02', '2026-03-02', 'receita', 'Honorários Advocatícios', 'HONORÁRIOS ADVOCATÍCIOS - CLAUDIONOR', 1000.00, 'pix', 'recebido', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'HONORÁRIOS ADVOCATÍCIOS - CLAUDIONOR') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'HONORÁRIOS ADVOCATÍCIOS - CLAUDIONOR') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-03-02'
    AND descricao = 'HONORÁRIOS ADVOCATÍCIOS - CLAUDIONOR'
    AND valor = 1000.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-02', '2026-03-02', 'receita', 'Honorários Advocatícios', 'HONORÁRIOS ADVOCATÍCIOS - VALDEMAR', 888.99, 'dinheiro', 'recebido', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'HONORÁRIOS ADVOCATÍCIOS - VALDEMAR') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'HONORÁRIOS ADVOCATÍCIOS - VALDEMAR') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-03-02'
    AND descricao = 'HONORÁRIOS ADVOCATÍCIOS - VALDEMAR'
    AND valor = 888.99
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-02', '2026-03-02', 'receita', 'Honorários Advocatícios', 'HONORÁRIOS ADVOCATICIOS 5/6 - LUCILENE LOUREIRO', 553.33, 'pix', 'recebido', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'HONORÁRIOS ADVOCATICIOS 5/6 - LUCILENE LOUREIRO') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'HONORÁRIOS ADVOCATICIOS 5/6 - LUCILENE LOUREIRO') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-03-02'
    AND descricao = 'HONORÁRIOS ADVOCATICIOS 5/6 - LUCILENE LOUREIRO'
    AND valor = 553.33
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-02', '2026-03-02', 'receita', 'Honorários Advocatícios', 'HONORÁRIOS CLAUDIMIR HEBER 8/8.', 635.25, 'dinheiro', 'recebido', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'HONORÁRIOS CLAUDIMIR HEBER 8/8.') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'HONORÁRIOS CLAUDIMIR HEBER 8/8.') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-03-02'
    AND descricao = 'HONORÁRIOS CLAUDIMIR HEBER 8/8.'
    AND valor = 635.25
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-02', '2026-03-02', 'receita', 'Honorários Advocatícios', 'honorários por mensalidade - 9/10-IONELE COSTA FERREIRA', 400.00, 'boleto', 'recebido', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'honorários por mensalidade - 9/10-IONELE COSTA FERREIRA') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'honorários por mensalidade - 9/10-IONELE COSTA FERREIRA') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-03-02'
    AND descricao = 'honorários por mensalidade - 9/10-IONELE COSTA FERREIRA'
    AND valor = 400.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-02', '2026-03-02', 'receita', 'Honorários Advocatícios', 'honorários or mensalidade - 1/4-', 560.50, 'boleto', 'recebido', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'honorários or mensalidade - 1/4-') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'honorários or mensalidade - 1/4-') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-03-02'
    AND descricao = 'honorários or mensalidade - 1/4-'
    AND valor = 560.50
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-02', '2026-03-02', 'receita', 'Consultoria Jurídica', 'SINDICATO DOS TRABALHADORES DE CÂNDIDO MENDES', 2500.00, 'pix', 'recebido', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Consultoria Jurídica', 'SINDICATO DOS TRABALHADORES DE CÂNDIDO MENDES') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Consultoria Jurídica', 'SINDICATO DOS TRABALHADORES DE CÂNDIDO MENDES') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-03-02'
    AND descricao = 'SINDICATO DOS TRABALHADORES DE CÂNDIDO MENDES'
    AND valor = 2500.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-02', '2026-03-02', 'receita', 'Acordo', 'HONORÁRIOS DE ACORDO - IDEILRES ALVES DA SILVA', 450.00, 'pix', 'recebido', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Acordo', 'HONORÁRIOS DE ACORDO - IDEILRES ALVES DA SILVA') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Acordo', 'HONORÁRIOS DE ACORDO - IDEILRES ALVES DA SILVA') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-03-02'
    AND descricao = 'HONORÁRIOS DE ACORDO - IDEILRES ALVES DA SILVA'
    AND valor = 450.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-02', '2026-03-02', 'despesa', 'Salários', 'SALÁRIO SUZANE 02/03', 1700.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Salários', 'SALÁRIO SUZANE 02/03') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Salários', 'SALÁRIO SUZANE 02/03') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-03-02'
    AND descricao = 'SALÁRIO SUZANE 02/03'
    AND valor = 1700.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-02', '2026-03-02', 'despesa', 'Salários', 'SALÁRIO RAEMILLY 02/03', 1621.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Salários', 'SALÁRIO RAEMILLY 02/03') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Salários', 'SALÁRIO RAEMILLY 02/03') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-03-02'
    AND descricao = 'SALÁRIO RAEMILLY 02/03'
    AND valor = 1621.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-02', '2026-03-02', 'despesa', 'Salários', 'SALÁRIO JAIRO 02/03', 1800.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Salários', 'SALÁRIO JAIRO 02/03') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Salários', 'SALÁRIO JAIRO 02/03') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-03-02'
    AND descricao = 'SALÁRIO JAIRO 02/03'
    AND valor = 1800.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-02', '2026-03-02', 'despesa', 'Outros', 'DIÁRIA MARIELZA - 01/03/2026', 120.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'DIÁRIA MARIELZA - 01/03/2026') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'DIÁRIA MARIELZA - 01/03/2026') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-03-02'
    AND descricao = 'DIÁRIA MARIELZA - 01/03/2026'
    AND valor = 120.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-02', '2026-03-02', 'despesa', 'Outros', 'DIÁRIA ORDALINDA - 02/03/2026', 50.00, 'dinheiro', 'pago', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'DIÁRIA ORDALINDA - 02/03/2026') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'DIÁRIA ORDALINDA - 02/03/2026') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-03-02'
    AND descricao = 'DIÁRIA ORDALINDA - 02/03/2026'
    AND valor = 50.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-03-01', '2026-03-01', 'despesa', 'Internet', 'KIWIFI', 194.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-03-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Internet', 'KIWIFI') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Internet', 'KIWIFI') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-03-01'
    AND descricao = 'KIWIFI'
    AND valor = 194.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-02-28', '2026-02-28', 'despesa', 'Salários', 'SALÁRIO CLECIANA - FEVEREIRO', 1900.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-02-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Salários', 'SALÁRIO CLECIANA - FEVEREIRO') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Salários', 'SALÁRIO CLECIANA - FEVEREIRO') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-02-28'
    AND descricao = 'SALÁRIO CLECIANA - FEVEREIRO'
    AND valor = 1900.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-02-28', '2026-02-28', 'despesa', 'Outros', 'RETIRADA SUELI 28/02', 6000.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-02-01', true,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'RETIRADA SUELI 28/02') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'RETIRADA SUELI 28/02') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-02-28'
    AND descricao = 'RETIRADA SUELI 28/02'
    AND valor = 6000.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-02-27', '2026-02-27', 'despesa', 'Outros', 'TRANSFERÊNCIA SUELI 27/02', 3000.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-02-01', true,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'TRANSFERÊNCIA SUELI 27/02') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'TRANSFERÊNCIA SUELI 27/02') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-02-27'
    AND descricao = 'TRANSFERÊNCIA SUELI 27/02'
    AND valor = 3000.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-02-27', '2026-02-27', 'despesa', 'Impostos', 'RECEITA FEDERAL 27/02', 2129.20, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-02-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Impostos', 'RECEITA FEDERAL 27/02') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Impostos', 'RECEITA FEDERAL 27/02') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-02-27'
    AND descricao = 'RECEITA FEDERAL 27/02'
    AND valor = 2129.20
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-02-27', '2026-02-27', 'despesa', 'Combustível', 'COMBUSTÍVEL 27/02', 274.64, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-02-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Combustível', 'COMBUSTÍVEL 27/02') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Combustível', 'COMBUSTÍVEL 27/02') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-02-27'
    AND descricao = 'COMBUSTÍVEL 27/02'
    AND valor = 274.64
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-02-26', '2026-02-26', 'receita', 'Honorários Advocatícios', 'HONORÁRIOS POR MENSALIDADE - CAMILA ALVES', 379.50, 'pix', 'recebido', 'import_planilha_2026_04_completo', '2026-02-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'HONORÁRIOS POR MENSALIDADE - CAMILA ALVES') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'HONORÁRIOS POR MENSALIDADE - CAMILA ALVES') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-02-26'
    AND descricao = 'HONORÁRIOS POR MENSALIDADE - CAMILA ALVES'
    AND valor = 379.50
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-02-25', '2026-02-25', 'despesa', 'Outros', 'DIÁRIA SEBASTIÃO 25-02-2026', 20.00, 'dinheiro', 'pago', 'import_planilha_2026_04_completo', '2026-02-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'DIÁRIA SEBASTIÃO 25-02-2026') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'DIÁRIA SEBASTIÃO 25-02-2026') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-02-25'
    AND descricao = 'DIÁRIA SEBASTIÃO 25-02-2026'
    AND valor = 20.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-02-25', '2026-02-25', 'despesa', 'Salários', 'ADIANTAMENTO DE SALÁRIO REFERENTE A FEVEREIRO -ELLEN KATRICIA', 600.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-02-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Salários', 'ADIANTAMENTO DE SALÁRIO REFERENTE A FEVEREIRO -ELLEN KATRICIA') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Salários', 'ADIANTAMENTO DE SALÁRIO REFERENTE A FEVEREIRO -ELLEN KATRICIA') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-02-25'
    AND descricao = 'ADIANTAMENTO DE SALÁRIO REFERENTE A FEVEREIRO -ELLEN KATRICIA'
    AND valor = 600.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-02-25', '2026-02-25', 'despesa', 'Outros', 'CARTÃO DE CRÉDITO - MENTORIA', 3646.78, 'cartao_credito', 'pago', 'import_planilha_2026_04_completo', '2026-02-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'CARTÃO DE CRÉDITO - MENTORIA') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'CARTÃO DE CRÉDITO - MENTORIA') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-02-25'
    AND descricao = 'CARTÃO DE CRÉDITO - MENTORIA'
    AND valor = 3646.78
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-02-24', '2026-02-24', 'despesa', 'Outros', 'DIÁRIA ORDALINDA- 23/02/2026.', 50.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-02-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'DIÁRIA ORDALINDA- 23/02/2026.') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'DIÁRIA ORDALINDA- 23/02/2026.') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-02-24'
    AND descricao = 'DIÁRIA ORDALINDA- 23/02/2026.'
    AND valor = 50.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-02-24', '2026-02-24', 'despesa', 'Outros', 'DIÁRIA MARIELZA BRITO - 22/02/2026', 120.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-02-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'DIÁRIA MARIELZA BRITO - 22/02/2026') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'DIÁRIA MARIELZA BRITO - 22/02/2026') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-02-24'
    AND descricao = 'DIÁRIA MARIELZA BRITO - 22/02/2026'
    AND valor = 120.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-02-24', '2026-02-24', 'despesa', 'Outros', 'DIÁRIAS SEBASTIÃO SILVA - 20,23,24/02', 60.00, 'dinheiro', 'pago', 'import_planilha_2026_04_completo', '2026-02-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'DIÁRIAS SEBASTIÃO SILVA - 20,23,24/02') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'DIÁRIAS SEBASTIÃO SILVA - 20,23,24/02') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-02-24'
    AND descricao = 'DIÁRIAS SEBASTIÃO SILVA - 20,23,24/02'
    AND valor = 60.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-02-23', '2026-02-23', 'receita', 'Honorários Advocatícios', 'HONORÁRIOS MARIA DO ESPIRITO SANTO', 1500.00, 'pix', 'recebido', 'import_planilha_2026_04_completo', '2026-02-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'HONORÁRIOS MARIA DO ESPIRITO SANTO') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'HONORÁRIOS MARIA DO ESPIRITO SANTO') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-02-23'
    AND descricao = 'HONORÁRIOS MARIA DO ESPIRITO SANTO'
    AND valor = 1500.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-02-23', '2026-02-23', 'receita', 'Honorários Advocatícios', 'HONORÁRIOS CLÁUDIO BENEDITO.', 6900.00, 'pix', 'recebido', 'import_planilha_2026_04_completo', '2026-02-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'HONORÁRIOS CLÁUDIO BENEDITO.') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'HONORÁRIOS CLÁUDIO BENEDITO.') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-02-23'
    AND descricao = 'HONORÁRIOS CLÁUDIO BENEDITO.'
    AND valor = 6900.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-02-23', '2026-02-23', 'receita', 'Honorários Advocatícios', 'ADIANTAMENTO DE HONORÁRIOS MARIA CÍCERA', 1450.00, 'pix', 'recebido', 'import_planilha_2026_04_completo', '2026-02-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'ADIANTAMENTO DE HONORÁRIOS MARIA CÍCERA') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'ADIANTAMENTO DE HONORÁRIOS MARIA CÍCERA') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-02-23'
    AND descricao = 'ADIANTAMENTO DE HONORÁRIOS MARIA CÍCERA'
    AND valor = 1450.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-02-20', '2026-02-20', 'receita', 'Sucumbência', 'HONORÁRIOS DE SUCUMBÊNCIA PROCESSO ISAURO NAZINO', 842.15, 'pix', 'recebido', 'import_planilha_2026_04_completo', '2026-02-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Sucumbência', 'HONORÁRIOS DE SUCUMBÊNCIA PROCESSO ISAURO NAZINO') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Sucumbência', 'HONORÁRIOS DE SUCUMBÊNCIA PROCESSO ISAURO NAZINO') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-02-20'
    AND descricao = 'HONORÁRIOS DE SUCUMBÊNCIA PROCESSO ISAURO NAZINO'
    AND valor = 842.15
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-02-20', '2026-02-20', 'receita', 'Honorários Advocatícios', 'HONORÁRIOS ADVOCATÍCIOS - PROCESSO IZAURO NASINO', 2273.82, 'pix', 'recebido', 'import_planilha_2026_04_completo', '2026-02-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'HONORÁRIOS ADVOCATÍCIOS - PROCESSO IZAURO NASINO') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'HONORÁRIOS ADVOCATÍCIOS - PROCESSO IZAURO NASINO') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-02-20'
    AND descricao = 'HONORÁRIOS ADVOCATÍCIOS - PROCESSO IZAURO NASINO'
    AND valor = 2273.82
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-02-20', '2026-02-20', 'receita', 'Sucumbência', 'HONORÁRIOS DE SUCUMBÊNCIA - PROCESSO IZAURO NASINO', 3450.29, 'pix', 'recebido', 'import_planilha_2026_04_completo', '2026-02-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Sucumbência', 'HONORÁRIOS DE SUCUMBÊNCIA - PROCESSO IZAURO NASINO') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Sucumbência', 'HONORÁRIOS DE SUCUMBÊNCIA - PROCESSO IZAURO NASINO') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-02-20'
    AND descricao = 'HONORÁRIOS DE SUCUMBÊNCIA - PROCESSO IZAURO NASINO'
    AND valor = 3450.29
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-02-20', '2026-02-20', 'receita', 'Honorários Advocatícios', 'HONORÁRIOS ADVOCATÍCIOS - PROCESSO IZAURO NASINO #2', 4140.35, 'pix', 'recebido', 'import_planilha_2026_04_completo', '2026-02-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'HONORÁRIOS ADVOCATÍCIOS - PROCESSO IZAURO NASINO #2') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'HONORÁRIOS ADVOCATÍCIOS - PROCESSO IZAURO NASINO #2') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-02-20'
    AND descricao = 'HONORÁRIOS ADVOCATÍCIOS - PROCESSO IZAURO NASINO #2'
    AND valor = 4140.35
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-02-20', '2026-02-20', 'receita', 'Honorários Advocatícios', 'ACORDO MARCELO MENDES', 1000.00, 'pix', 'recebido', 'import_planilha_2026_04_completo', '2026-02-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'ACORDO MARCELO MENDES') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'ACORDO MARCELO MENDES') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-02-20'
    AND descricao = 'ACORDO MARCELO MENDES'
    AND valor = 1000.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-02-19', '2026-02-19', 'despesa', 'Manutenção', 'RECARGA DE TONER - IMPRESSORA RECEPÇÃO', 240.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-02-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Manutenção', 'RECARGA DE TONER - IMPRESSORA RECEPÇÃO') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Manutenção', 'RECARGA DE TONER - IMPRESSORA RECEPÇÃO') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-02-19'
    AND descricao = 'RECARGA DE TONER - IMPRESSORA RECEPÇÃO'
    AND valor = 240.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-02-19', '2026-02-19', 'despesa', 'Internet', 'INTERNET RECEPÇÃO 19/02', 105.00, 'boleto', 'pago', 'import_planilha_2026_04_completo', '2026-02-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Internet', 'INTERNET RECEPÇÃO 19/02') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Internet', 'INTERNET RECEPÇÃO 19/02') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-02-19'
    AND descricao = 'INTERNET RECEPÇÃO 19/02'
    AND valor = 105.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-02-19', '2026-02-19', 'despesa', 'Internet', 'INTERNET CASA DR. SUELI', 135.00, 'boleto', 'pago', 'import_planilha_2026_04_completo', '2026-02-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Internet', 'INTERNET CASA DR. SUELI') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Internet', 'INTERNET CASA DR. SUELI') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-02-19'
    AND descricao = 'INTERNET CASA DR. SUELI'
    AND valor = 135.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-02-19', '2026-02-19', 'despesa', 'Internet', 'INTERNET SALA SUELI 19/02', 150.00, 'boleto', 'pago', 'import_planilha_2026_04_completo', '2026-02-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Internet', 'INTERNET SALA SUELI 19/02') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Internet', 'INTERNET SALA SUELI 19/02') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-02-19'
    AND descricao = 'INTERNET SALA SUELI 19/02'
    AND valor = 150.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-02-19', '2026-02-19', 'despesa', 'Outros', 'DIÁRIA SEBASTIÃO SILVA COSTA - 19/02/2026', 20.00, 'dinheiro', 'pago', 'import_planilha_2026_04_completo', '2026-02-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'DIÁRIA SEBASTIÃO SILVA COSTA - 19/02/2026') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'DIÁRIA SEBASTIÃO SILVA COSTA - 19/02/2026') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-02-19'
    AND descricao = 'DIÁRIA SEBASTIÃO SILVA COSTA - 19/02/2026'
    AND valor = 20.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-02-18', '2026-02-18', 'despesa', 'Outros', 'PASSAGEM FINANCEIRO - LEONARDO RIBEIRO', 140.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-02-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'PASSAGEM FINANCEIRO - LEONARDO RIBEIRO') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'PASSAGEM FINANCEIRO - LEONARDO RIBEIRO') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-02-18'
    AND descricao = 'PASSAGEM FINANCEIRO - LEONARDO RIBEIRO'
    AND valor = 140.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-02-18', '2026-02-18', 'despesa', 'Outros', 'DIÁRIAS SEBASTIÃO COSTA', 160.00, 'dinheiro', 'pago', 'import_planilha_2026_04_completo', '2026-02-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'DIÁRIAS SEBASTIÃO COSTA') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'DIÁRIAS SEBASTIÃO COSTA') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-02-18'
    AND descricao = 'DIÁRIAS SEBASTIÃO COSTA'
    AND valor = 160.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-02-18', '2026-02-18', 'despesa', 'Outros', 'DIÁRIA 16 E 18-02 - MARIA ORDALINDA', 100.00, 'dinheiro', 'pago', 'import_planilha_2026_04_completo', '2026-02-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'DIÁRIA 16 E 18-02 - MARIA ORDALINDA') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'DIÁRIA 16 E 18-02 - MARIA ORDALINDA') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-02-18'
    AND descricao = 'DIÁRIA 16 E 18-02 - MARIA ORDALINDA'
    AND valor = 100.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-02-18', '2026-02-18', 'despesa', 'Outros', 'MAX MILHAS 18/02', 1083.68, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-02-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'MAX MILHAS 18/02') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'MAX MILHAS 18/02') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-02-18'
    AND descricao = 'MAX MILHAS 18/02'
    AND valor = 1083.68
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-02-18', '2026-02-18', 'despesa', 'Outros', 'AIRBNB PLATAFORMA', 2785.67, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-02-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'AIRBNB PLATAFORMA') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'AIRBNB PLATAFORMA') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-02-18'
    AND descricao = 'AIRBNB PLATAFORMA'
    AND valor = 2785.67
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-02-17', '2026-02-17', 'despesa', 'Combustível', 'COMBUSTÍVEL VIAGEM S. LUÍS - SUELI', 260.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-02-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Combustível', 'COMBUSTÍVEL VIAGEM S. LUÍS - SUELI') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Combustível', 'COMBUSTÍVEL VIAGEM S. LUÍS - SUELI') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-02-17'
    AND descricao = 'COMBUSTÍVEL VIAGEM S. LUÍS - SUELI'
    AND valor = 260.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-02-17', '2026-02-17', 'despesa', 'Combustível', 'COMBUSTÍVEL VIAGEM S. LUIS - SUELI', 111.98, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-02-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Combustível', 'COMBUSTÍVEL VIAGEM S. LUIS - SUELI') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Combustível', 'COMBUSTÍVEL VIAGEM S. LUIS - SUELI') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-02-17'
    AND descricao = 'COMBUSTÍVEL VIAGEM S. LUIS - SUELI'
    AND valor = 111.98
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-02-16', '2026-02-16', 'receita', 'Honorários Advocatícios', 'HONORÁRIOS POR MENSALIDADE 09/09 - MARIA ALCILENE', 1680.00, 'dinheiro', 'recebido', 'import_planilha_2026_04_completo', '2026-02-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'HONORÁRIOS POR MENSALIDADE 09/09 - MARIA ALCILENE') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'HONORÁRIOS POR MENSALIDADE 09/09 - MARIA ALCILENE') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-02-16'
    AND descricao = 'HONORÁRIOS POR MENSALIDADE 09/09 - MARIA ALCILENE'
    AND valor = 1680.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-02-16', '2026-02-16', 'despesa', 'Outros', 'DIÁRIA MARIELZA BRITO 16/02', 120.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-02-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'DIÁRIA MARIELZA BRITO 16/02') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'DIÁRIA MARIELZA BRITO 16/02') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-02-16'
    AND descricao = 'DIÁRIA MARIELZA BRITO 16/02'
    AND valor = 120.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-02-14', '2026-02-14', 'despesa', 'Combustível', 'COMBUSTÍVEL 14/02', 307.40, 'dinheiro', 'pago', 'import_planilha_2026_04_completo', '2026-02-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Combustível', 'COMBUSTÍVEL 14/02') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Combustível', 'COMBUSTÍVEL 14/02') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-02-14'
    AND descricao = 'COMBUSTÍVEL 14/02'
    AND valor = 307.40
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-02-13', '2026-02-13', 'receita', 'Honorários Advocatícios', 'HONORÁRIOS POR MENSALIDE 2/3 - CLEMILSON RAMOS', 3220.00, 'dinheiro', 'recebido', 'import_planilha_2026_04_completo', '2026-02-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'HONORÁRIOS POR MENSALIDE 2/3 - CLEMILSON RAMOS') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'HONORÁRIOS POR MENSALIDE 2/3 - CLEMILSON RAMOS') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-02-13'
    AND descricao = 'HONORÁRIOS POR MENSALIDE 2/3 - CLEMILSON RAMOS'
    AND valor = 3220.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-02-13', '2026-02-13', 'receita', 'Honorários Advocatícios', 'HONORÁRIOS ADVOCATÍCIOS POR MENSALIDADE-2/4- ADRIANO SILVA AMORIM', 2165.00, 'pix', 'recebido', 'import_planilha_2026_04_completo', '2026-02-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'HONORÁRIOS ADVOCATÍCIOS POR MENSALIDADE-2/4- ADRIANO SILVA AMORIM') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'HONORÁRIOS ADVOCATÍCIOS POR MENSALIDADE-2/4- ADRIANO SILVA AMORIM') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-02-13'
    AND descricao = 'HONORÁRIOS ADVOCATÍCIOS POR MENSALIDADE-2/4- ADRIANO SILVA AMORIM'
    AND valor = 2165.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-02-13', '2026-02-13', 'receita', 'Honorários Advocatícios', 'HONORÁRIOS POR MENSALIDADE 01/05 - MARIA JANANA', 507.20, 'boleto', 'recebido', 'import_planilha_2026_04_completo', '2026-02-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'HONORÁRIOS POR MENSALIDADE 01/05 - MARIA JANANA') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'HONORÁRIOS POR MENSALIDADE 01/05 - MARIA JANANA') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-02-13'
    AND descricao = 'HONORÁRIOS POR MENSALIDADE 01/05 - MARIA JANANA'
    AND valor = 507.20
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-02-13', '2026-02-13', 'despesa', 'Outros', 'FGTS 13/02', 102.66, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-02-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'FGTS 13/02') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'FGTS 13/02') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-02-13'
    AND descricao = 'FGTS 13/02'
    AND valor = 102.66
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-02-13', '2026-02-13', 'despesa', 'Impostos', 'PGDAS - TRIBUTOS', 13465.14, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-02-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Impostos', 'PGDAS - TRIBUTOS') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Impostos', 'PGDAS - TRIBUTOS') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-02-13'
    AND descricao = 'PGDAS - TRIBUTOS'
    AND valor = 13465.14
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-02-13', '2026-02-13', 'despesa', 'Outros', 'DIÁRIA MARIA ORDALINDA 13/02', 50.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-02-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'DIÁRIA MARIA ORDALINDA 13/02') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'DIÁRIA MARIA ORDALINDA 13/02') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-02-13'
    AND descricao = 'DIÁRIA MARIA ORDALINDA 13/02'
    AND valor = 50.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-02-11', '2026-02-11', 'despesa', 'Outros', 'RETIRADA SUELI 11/02', 5000.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-02-01', true,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'RETIRADA SUELI 11/02') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'RETIRADA SUELI 11/02') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-02-11'
    AND descricao = 'RETIRADA SUELI 11/02'
    AND valor = 5000.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-02-11', '2026-02-11', 'despesa', 'Outros', 'VERBAS RESCISÓRIAS - RAFAEL', 1539.79, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-02-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'VERBAS RESCISÓRIAS - RAFAEL') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'VERBAS RESCISÓRIAS - RAFAEL') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-02-11'
    AND descricao = 'VERBAS RESCISÓRIAS - RAFAEL'
    AND valor = 1539.79
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-02-10', '2026-02-10', 'receita', 'Honorários Advocatícios', 'HONORÁRIOS ADVOCATÍCIOS-RAIMUNDO EDSON', 27760.48, 'transferencia', 'recebido', 'import_planilha_2026_04_completo', '2026-02-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'HONORÁRIOS ADVOCATÍCIOS-RAIMUNDO EDSON') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'HONORÁRIOS ADVOCATÍCIOS-RAIMUNDO EDSON') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-02-10'
    AND descricao = 'HONORÁRIOS ADVOCATÍCIOS-RAIMUNDO EDSON'
    AND valor = 27760.48
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-02-10', '2026-02-10', 'receita', 'Honorários Advocatícios', 'HONORÁRIOS ADVOCATÍCIOS - VALDA DA CONCEIÇÃO', 15908.00, 'pix', 'recebido', 'import_planilha_2026_04_completo', '2026-02-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'HONORÁRIOS ADVOCATÍCIOS - VALDA DA CONCEIÇÃO') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'HONORÁRIOS ADVOCATÍCIOS - VALDA DA CONCEIÇÃO') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-02-10'
    AND descricao = 'HONORÁRIOS ADVOCATÍCIOS - VALDA DA CONCEIÇÃO'
    AND valor = 15908.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-02-10', '2026-02-10', 'despesa', 'Material de Escritório', 'MESA PARA O ESCRITÓRIO - CÂNDIDO MENDES', 449.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-02-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Material de Escritório', 'MESA PARA O ESCRITÓRIO - CÂNDIDO MENDES') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Material de Escritório', 'MESA PARA O ESCRITÓRIO - CÂNDIDO MENDES') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-02-10'
    AND descricao = 'MESA PARA O ESCRITÓRIO - CÂNDIDO MENDES'
    AND valor = 449.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-02-10', '2026-02-10', 'despesa', 'Outros', 'DIÁRIA ROSEMARY - CÂNDIDO MENDES', 95.55, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-02-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'DIÁRIA ROSEMARY - CÂNDIDO MENDES') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'DIÁRIA ROSEMARY - CÂNDIDO MENDES') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-02-10'
    AND descricao = 'DIÁRIA ROSEMARY - CÂNDIDO MENDES'
    AND valor = 95.55
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-02-10', '2026-02-10', 'despesa', 'Outros', 'PAGAMENTO ADVBOX 10/02', 1339.60, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-02-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'PAGAMENTO ADVBOX 10/02') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'PAGAMENTO ADVBOX 10/02') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-02-10'
    AND descricao = 'PAGAMENTO ADVBOX 10/02'
    AND valor = 1339.60
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-02-10', '2026-02-10', 'despesa', 'Internet', 'INTERNET DE CÂNDIDO MENDES 10/02', 105.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-02-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Internet', 'INTERNET DE CÂNDIDO MENDES 10/02') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Internet', 'INTERNET DE CÂNDIDO MENDES 10/02') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-02-10'
    AND descricao = 'INTERNET DE CÂNDIDO MENDES 10/02'
    AND valor = 105.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-02-10', '2026-02-10', 'despesa', 'Outros', 'CARTÃO DE CRÉDITO- NÃO IDENTIFICADO', 3898.55, 'cartao_credito', 'pago', 'import_planilha_2026_04_completo', '2026-02-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'CARTÃO DE CRÉDITO- NÃO IDENTIFICADO') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'CARTÃO DE CRÉDITO- NÃO IDENTIFICADO') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-02-10'
    AND descricao = 'CARTÃO DE CRÉDITO- NÃO IDENTIFICADO'
    AND valor = 3898.55
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-02-09', '2026-02-09', 'receita', 'Honorários Advocatícios', 'HONORÁRIOS ADVOCATICIOS 1/4-MARISTELA DA SILVA', 648.40, 'pix', 'recebido', 'import_planilha_2026_04_completo', '2026-02-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'HONORÁRIOS ADVOCATICIOS 1/4-MARISTELA DA SILVA') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'HONORÁRIOS ADVOCATICIOS 1/4-MARISTELA DA SILVA') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-02-09'
    AND descricao = 'HONORÁRIOS ADVOCATICIOS 1/4-MARISTELA DA SILVA'
    AND valor = 648.40
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-02-09', '2026-02-09', 'receita', 'Honorários Advocatícios', 'HONORÁRIOS POR MENSALIDADE 3/6- ORLINDINA DE OLIVEIRA', 883.33, 'dinheiro', 'recebido', 'import_planilha_2026_04_completo', '2026-02-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'HONORÁRIOS POR MENSALIDADE 3/6- ORLINDINA DE OLIVEIRA') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'HONORÁRIOS POR MENSALIDADE 3/6- ORLINDINA DE OLIVEIRA') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-02-09'
    AND descricao = 'HONORÁRIOS POR MENSALIDADE 3/6- ORLINDINA DE OLIVEIRA'
    AND valor = 883.33
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-02-09', '2026-02-09', 'receita', 'Honorários Advocatícios', 'HONORÁRIOS POR MENSALIDADE 4/7- ROSANA DA CUNHA TAVARES', 628.57, 'boleto', 'recebido', 'import_planilha_2026_04_completo', '2026-02-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'HONORÁRIOS POR MENSALIDADE 4/7- ROSANA DA CUNHA TAVARES') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'HONORÁRIOS POR MENSALIDADE 4/7- ROSANA DA CUNHA TAVARES') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-02-09'
    AND descricao = 'HONORÁRIOS POR MENSALIDADE 4/7- ROSANA DA CUNHA TAVARES'
    AND valor = 628.57
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-02-09', '2026-02-09', 'receita', 'Acordo', 'PARCERIA PEDRO ARTHUR', 750.00, 'pix', 'recebido', 'import_planilha_2026_04_completo', '2026-02-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Acordo', 'PARCERIA PEDRO ARTHUR') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Acordo', 'PARCERIA PEDRO ARTHUR') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-02-09'
    AND descricao = 'PARCERIA PEDRO ARTHUR'
    AND valor = 750.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-02-09', '2026-02-09', 'despesa', 'Outros', 'DIÁRIA MARIELZA 09/02', 150.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-02-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'DIÁRIA MARIELZA 09/02') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'DIÁRIA MARIELZA 09/02') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-02-09'
    AND descricao = 'DIÁRIA MARIELZA 09/02'
    AND valor = 150.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-02-09', '2026-02-09', 'despesa', 'Outros', 'DIÁRIA 09/02/2026 - MARIA ORDALINDA', 50.00, 'dinheiro', 'pago', 'import_planilha_2026_04_completo', '2026-02-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'DIÁRIA 09/02/2026 - MARIA ORDALINDA') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'DIÁRIA 09/02/2026 - MARIA ORDALINDA') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-02-09'
    AND descricao = 'DIÁRIA 09/02/2026 - MARIA ORDALINDA'
    AND valor = 50.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-02-09', '2026-02-09', 'despesa', 'Salários', 'CONTADOR 09/02', 300.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-02-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Salários', 'CONTADOR 09/02') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Salários', 'CONTADOR 09/02') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-02-09'
    AND descricao = 'CONTADOR 09/02'
    AND valor = 300.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-02-09', '2026-02-09', 'despesa', 'Outros', 'TRANSFERÊNCIA SUELI 09/02', 1000.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-02-01', true,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'TRANSFERÊNCIA SUELI 09/02') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'TRANSFERÊNCIA SUELI 09/02') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-02-09'
    AND descricao = 'TRANSFERÊNCIA SUELI 09/02'
    AND valor = 1000.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-02-08', '2026-02-08', 'despesa', 'Combustível', 'COMBUSTÍVEL 08/02', 200.00, 'dinheiro', 'pago', 'import_planilha_2026_04_completo', '2026-02-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Combustível', 'COMBUSTÍVEL 08/02') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Combustível', 'COMBUSTÍVEL 08/02') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-02-08'
    AND descricao = 'COMBUSTÍVEL 08/02'
    AND valor = 200.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-02-08', '2026-02-08', 'despesa', 'Outros', 'TRANSFERÊNCIA SUELI 08/02', 2000.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-02-01', true,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'TRANSFERÊNCIA SUELI 08/02') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'TRANSFERÊNCIA SUELI 08/02') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-02-08'
    AND descricao = 'TRANSFERÊNCIA SUELI 08/02'
    AND valor = 2000.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-02-07', '2026-02-07', 'despesa', 'Combustível', 'COMBUSTÍVEL 07/02', 200.05, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-02-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Combustível', 'COMBUSTÍVEL 07/02') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Combustível', 'COMBUSTÍVEL 07/02') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-02-07'
    AND descricao = 'COMBUSTÍVEL 07/02'
    AND valor = 200.05
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-02-06', '2026-02-06', 'receita', 'Honorários Advocatícios', 'HONORÁRIOS 4/6 - BENEDITO DOS SANTOS PEREIRA', 666.67, 'dinheiro', 'recebido', 'import_planilha_2026_04_completo', '2026-02-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'HONORÁRIOS 4/6 - BENEDITO DOS SANTOS PEREIRA') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'HONORÁRIOS 4/6 - BENEDITO DOS SANTOS PEREIRA') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-02-06'
    AND descricao = 'HONORÁRIOS 4/6 - BENEDITO DOS SANTOS PEREIRA'
    AND valor = 666.67
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-02-06', '2026-02-06', 'receita', 'Honorários Advocatícios', 'HONORÁRIOS ACORDO TRABALHISTA FRANCIVANE', 2100.00, 'pix', 'recebido', 'import_planilha_2026_04_completo', '2026-02-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'HONORÁRIOS ACORDO TRABALHISTA FRANCIVANE') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'HONORÁRIOS ACORDO TRABALHISTA FRANCIVANE') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-02-06'
    AND descricao = 'HONORÁRIOS ACORDO TRABALHISTA FRANCIVANE'
    AND valor = 2100.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-02-06', '2026-02-06', 'despesa', 'Manutenção', 'MANUTENÇÃO DA IMPRESSORA', 150.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-02-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Manutenção', 'MANUTENÇÃO DA IMPRESSORA') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Manutenção', 'MANUTENÇÃO DA IMPRESSORA') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-02-06'
    AND descricao = 'MANUTENÇÃO DA IMPRESSORA'
    AND valor = 150.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-02-06', '2026-02-06', 'despesa', 'Material de Escritório', 'MATERIAL ESCRITÓRIO - PAPEL A4', 239.90, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-02-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Material de Escritório', 'MATERIAL ESCRITÓRIO - PAPEL A4') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Material de Escritório', 'MATERIAL ESCRITÓRIO - PAPEL A4') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-02-06'
    AND descricao = 'MATERIAL ESCRITÓRIO - PAPEL A4'
    AND valor = 239.90
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-02-06', '2026-02-06', 'despesa', 'Combustível', 'COMBUSTÍVEL 06/02', 220.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-02-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Combustível', 'COMBUSTÍVEL 06/02') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Combustível', 'COMBUSTÍVEL 06/02') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-02-06'
    AND descricao = 'COMBUSTÍVEL 06/02'
    AND valor = 220.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-02-06', '2026-02-06', 'despesa', 'Material de Escritório', 'FARDAS FEM. 2', 140.16, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-02-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Material de Escritório', 'FARDAS FEM. 2') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Material de Escritório', 'FARDAS FEM. 2') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-02-06'
    AND descricao = 'FARDAS FEM. 2'
    AND valor = 140.16
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-02-06', '2026-02-06', 'despesa', 'Outros', 'TRANSFERÊNCIA SUELI 06/02', 4000.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-02-01', true,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'TRANSFERÊNCIA SUELI 06/02') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'TRANSFERÊNCIA SUELI 06/02') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-02-06'
    AND descricao = 'TRANSFERÊNCIA SUELI 06/02'
    AND valor = 4000.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-02-05', '2026-02-05', 'receita', 'Honorários Advocatícios', 'HONORÁRIOS POR MENSALIDADE 3/5 - PAULO RONALDO', 820.00, 'boleto', 'recebido', 'import_planilha_2026_04_completo', '2026-02-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'HONORÁRIOS POR MENSALIDADE 3/5 - PAULO RONALDO') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'HONORÁRIOS POR MENSALIDADE 3/5 - PAULO RONALDO') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-02-05'
    AND descricao = 'HONORÁRIOS POR MENSALIDADE 3/5 - PAULO RONALDO'
    AND valor = 820.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-02-05', '2026-02-05', 'receita', 'Honorários Advocatícios', 'HONORÁRIOS SINDICATO CÂNDIDO MENDES 05/02', 500.00, 'pix', 'recebido', 'import_planilha_2026_04_completo', '2026-02-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'HONORÁRIOS SINDICATO CÂNDIDO MENDES 05/02') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'HONORÁRIOS SINDICATO CÂNDIDO MENDES 05/02') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-02-05'
    AND descricao = 'HONORÁRIOS SINDICATO CÂNDIDO MENDES 05/02'
    AND valor = 500.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-02-04', '2026-02-04', 'receita', 'Honorários Advocatícios', 'HONORÁRIOS 1/3.', 821.60, 'dinheiro', 'recebido', 'import_planilha_2026_04_completo', '2026-02-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'HONORÁRIOS 1/3.') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'HONORÁRIOS 1/3.') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-02-04'
    AND descricao = 'HONORÁRIOS 1/3.'
    AND valor = 821.60
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-02-04', '2026-02-04', 'despesa', 'Material de Escritório', 'RESTANTE VERAS - FAIXADA DA FRENTE DO ESCRITÓRIO', 4000.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-02-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Material de Escritório', 'RESTANTE VERAS - FAIXADA DA FRENTE DO ESCRITÓRIO') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Material de Escritório', 'RESTANTE VERAS - FAIXADA DA FRENTE DO ESCRITÓRIO') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-02-04'
    AND descricao = 'RESTANTE VERAS - FAIXADA DA FRENTE DO ESCRITÓRIO'
    AND valor = 4000.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-02-04', '2026-02-04', 'despesa', 'Outros', 'DESPESA COM MATERIAL PARA BANHEIRO - SALA DR. SUELI', 116.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-02-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'DESPESA COM MATERIAL PARA BANHEIRO - SALA DR. SUELI') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'DESPESA COM MATERIAL PARA BANHEIRO - SALA DR. SUELI') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-02-04'
    AND descricao = 'DESPESA COM MATERIAL PARA BANHEIRO - SALA DR. SUELI'
    AND valor = 116.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-02-04', '2026-02-04', 'despesa', 'Outros', 'DIÁRIA DIAS 02 E 04 -02 - MARIA ORDALINDA R', 100.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-02-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'DIÁRIA DIAS 02 E 04 -02 - MARIA ORDALINDA R') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'DIÁRIA DIAS 02 E 04 -02 - MARIA ORDALINDA R') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-02-04'
    AND descricao = 'DIÁRIA DIAS 02 E 04 -02 - MARIA ORDALINDA R'
    AND valor = 100.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-02-04', '2026-02-04', 'despesa', 'Outros', 'TRANSFERÊNCIA SUELI 04/02', 3500.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-02-01', true,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'TRANSFERÊNCIA SUELI 04/02') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'TRANSFERÊNCIA SUELI 04/02') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-02-04'
    AND descricao = 'TRANSFERÊNCIA SUELI 04/02'
    AND valor = 3500.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-02-03', '2026-02-03', 'despesa', 'Outros', 'DIÁRIA 03/02/2026- ROSEMARY RODRIGUES', 131.35, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-02-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'DIÁRIA 03/02/2026- ROSEMARY RODRIGUES') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'DIÁRIA 03/02/2026- ROSEMARY RODRIGUES') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-02-03'
    AND descricao = 'DIÁRIA 03/02/2026- ROSEMARY RODRIGUES'
    AND valor = 131.35
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-02-02', '2026-02-02', 'receita', 'Honorários Advocatícios', 'HONORÁRIOS 8/10', 400.00, 'boleto', 'recebido', 'import_planilha_2026_04_completo', '2026-02-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'HONORÁRIOS 8/10') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'HONORÁRIOS 8/10') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-02-02'
    AND descricao = 'HONORÁRIOS 8/10'
    AND valor = 400.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-02-02', '2026-02-02', 'receita', 'Honorários Advocatícios', 'HONORÁRIOS 3/3- HELENA GRACIETE ARAUJO MONTEIRO', 506.00, 'pix', 'recebido', 'import_planilha_2026_04_completo', '2026-02-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'HONORÁRIOS 3/3- HELENA GRACIETE ARAUJO MONTEIRO') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'HONORÁRIOS 3/3- HELENA GRACIETE ARAUJO MONTEIRO') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-02-02'
    AND descricao = 'HONORÁRIOS 3/3- HELENA GRACIETE ARAUJO MONTEIRO'
    AND valor = 506.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-02-02', '2026-02-02', 'receita', 'Honorários Advocatícios', 'HONORÁRIOS ADVOCATÍCIOS CARLOS MONTEIRO', 500.00, 'pix', 'recebido', 'import_planilha_2026_04_completo', '2026-02-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'HONORÁRIOS ADVOCATÍCIOS CARLOS MONTEIRO') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'HONORÁRIOS ADVOCATÍCIOS CARLOS MONTEIRO') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-02-02'
    AND descricao = 'HONORÁRIOS ADVOCATÍCIOS CARLOS MONTEIRO'
    AND valor = 500.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-02-02', '2026-02-02', 'despesa', 'Material de Escritório', 'POLTRONA PARA ESCRITÓRIO', 4948.20, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-02-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Material de Escritório', 'POLTRONA PARA ESCRITÓRIO') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Material de Escritório', 'POLTRONA PARA ESCRITÓRIO') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-02-02'
    AND descricao = 'POLTRONA PARA ESCRITÓRIO'
    AND valor = 4948.20
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-02-02', '2026-02-02', 'despesa', 'Salários', 'ELLEM KATRICIA SANTOS SEABRA - SALÁRIO', 784.41, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-02-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Salários', 'ELLEM KATRICIA SANTOS SEABRA - SALÁRIO') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Salários', 'ELLEM KATRICIA SANTOS SEABRA - SALÁRIO') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-02-02'
    AND descricao = 'ELLEM KATRICIA SANTOS SEABRA - SALÁRIO'
    AND valor = 784.41
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-02-02', '2026-02-02', 'despesa', 'Outros', 'PAGAMENTO GUIA', 53.47, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-02-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'PAGAMENTO GUIA') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'PAGAMENTO GUIA') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-02-02'
    AND descricao = 'PAGAMENTO GUIA'
    AND valor = 53.47
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-02-02', '2026-02-02', 'despesa', 'Salários', 'SALÁRIO CLECIANA 02/02', 745.58, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-02-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Salários', 'SALÁRIO CLECIANA 02/02') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Salários', 'SALÁRIO CLECIANA 02/02') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-02-02'
    AND descricao = 'SALÁRIO CLECIANA 02/02'
    AND valor = 745.58
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-02-02', '2026-02-02', 'despesa', 'Outros', 'EXAMES E VIAGEM - ELLEM KATRICIA', 740.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-02-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'EXAMES E VIAGEM - ELLEM KATRICIA') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'EXAMES E VIAGEM - ELLEM KATRICIA') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-02-02'
    AND descricao = 'EXAMES E VIAGEM - ELLEM KATRICIA'
    AND valor = 740.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-02-02', '2026-02-02', 'despesa', 'Outros', 'ÓCULOS - JAIRO SOBRAL', 500.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-02-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'ÓCULOS - JAIRO SOBRAL') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'ÓCULOS - JAIRO SOBRAL') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-02-02'
    AND descricao = 'ÓCULOS - JAIRO SOBRAL'
    AND valor = 500.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-02-02', '2026-02-02', 'despesa', 'Outros', 'DIÁRIA MARIELZA - 01-02-2026', 120.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-02-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'DIÁRIA MARIELZA - 01-02-2026') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'DIÁRIA MARIELZA - 01-02-2026') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-02-02'
    AND descricao = 'DIÁRIA MARIELZA - 01-02-2026'
    AND valor = 120.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-02-02', '2026-02-02', 'despesa', 'Outros', 'DIÁRIA 02-02-2026- ORDALINDA CORREA', 50.00, 'dinheiro', 'pago', 'import_planilha_2026_04_completo', '2026-02-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Outros', 'DIÁRIA 02-02-2026- ORDALINDA CORREA') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Outros', 'DIÁRIA 02-02-2026- ORDALINDA CORREA') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-02-02'
    AND descricao = 'DIÁRIA 02-02-2026- ORDALINDA CORREA'
    AND valor = 50.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-02-02', '2026-02-02', 'despesa', 'Material de Escritório', 'IMPRESSORA', 1265.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-02-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Material de Escritório', 'IMPRESSORA') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Material de Escritório', 'IMPRESSORA') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-02-02'
    AND descricao = 'IMPRESSORA'
    AND valor = 1265.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-30', '2026-01-30', 'receita', 'HONORÁRIOS DE MENSALIDADE', 'MANOEL AGUIAR CARDOZO BORGES', 9.00, 'pix', 'recebido', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'HONORÁRIOS DE MENSALIDADE', 'MANOEL AGUIAR CARDOZO BORGES') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'HONORÁRIOS DE MENSALIDADE', 'MANOEL AGUIAR CARDOZO BORGES') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-01-30'
    AND descricao = 'MANOEL AGUIAR CARDOZO BORGES'
    AND valor = 9.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-30', '2026-01-30', 'receita', 'HONORÁRIOS DE MENSALIDADE', 'HONORÁRIOS DE MENSALIDADE 2/2 REFERENTE AOS ACERTOS DE CONTAS COM A DOUTORA', 633.34, 'pix', 'recebido', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'HONORÁRIOS DE MENSALIDADE', 'HONORÁRIOS DE MENSALIDADE 2/2 REFERENTE AOS ACERTOS DE CONTAS COM A DOUTORA') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'HONORÁRIOS DE MENSALIDADE', 'HONORÁRIOS DE MENSALIDADE 2/2 REFERENTE AOS ACERTOS DE CONTAS COM A DOUTORA') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-01-30'
    AND descricao = 'HONORÁRIOS DE MENSALIDADE 2/2 REFERENTE AOS ACERTOS DE CONTAS COM A DOUTORA'
    AND valor = 633.34
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-30', '2026-01-30', 'receita', 'Honorários Advocatícios', 'CAMILA ALVES DA CONCEIÇÃO', 379.50, 'pix', 'recebido', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'CAMILA ALVES DA CONCEIÇÃO') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'CAMILA ALVES DA CONCEIÇÃO') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-01-30'
    AND descricao = 'CAMILA ALVES DA CONCEIÇÃO'
    AND valor = 379.50
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-30', '2026-01-30', 'receita', 'HONORÁRIOS DE MENSALIDADE', 'CLAUDIMIR HEBER QUADROS ARAGÃO 7/8', 635.25, 'pix', 'recebido', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'HONORÁRIOS DE MENSALIDADE', 'CLAUDIMIR HEBER QUADROS ARAGÃO 7/8') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'HONORÁRIOS DE MENSALIDADE', 'CLAUDIMIR HEBER QUADROS ARAGÃO 7/8') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-01-30'
    AND descricao = 'CLAUDIMIR HEBER QUADROS ARAGÃO 7/8'
    AND valor = 635.25
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-30', '2026-01-30', 'receita', 'Honorários Advocatícios', 'HONORÁRIOS ADVOCATÍCIOS', 8915.33, 'pix', 'recebido', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'HONORÁRIOS ADVOCATÍCIOS') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'HONORÁRIOS ADVOCATÍCIOS') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-01-30'
    AND descricao = 'HONORÁRIOS ADVOCATÍCIOS'
    AND valor = 8915.33
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-30', '2026-01-30', 'receita', 'Sucumbência', 'INSTITUTO NACIONAL DO SEGURO SOCIAL', 41253.51, 'pix', 'recebido', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Sucumbência', 'INSTITUTO NACIONAL DO SEGURO SOCIAL') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Sucumbência', 'INSTITUTO NACIONAL DO SEGURO SOCIAL') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-01-30'
    AND descricao = 'INSTITUTO NACIONAL DO SEGURO SOCIAL'
    AND valor = 41253.51
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-30', '2026-01-30', 'receita', 'Acordo', 'HONORÁRIOS - HERDEIROS', 1663.23, 'pix', 'recebido', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Acordo', 'HONORÁRIOS - HERDEIROS') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Acordo', 'HONORÁRIOS - HERDEIROS') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-01-30'
    AND descricao = 'HONORÁRIOS - HERDEIROS'
    AND valor = 1663.23
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-30', '2026-01-30', 'receita', 'Honorários Advocatícios', 'HONORÁRIOS + SUCUMBÊNCIA ELIELSON SOUZA', 4399.99, 'pix', 'recebido', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'HONORÁRIOS + SUCUMBÊNCIA ELIELSON SOUZA') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'HONORÁRIOS + SUCUMBÊNCIA ELIELSON SOUZA') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-01-30'
    AND descricao = 'HONORÁRIOS + SUCUMBÊNCIA ELIELSON SOUZA'
    AND valor = 4399.99
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-30', '2026-01-30', 'despesa', 'EMPRESA DESPESA', 'ELIELSON SOUZA DE AZEVEDO - REFERENTE AO VALOR DO PROCESSO.', 4419.93, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'EMPRESA DESPESA', 'ELIELSON SOUZA DE AZEVEDO - REFERENTE AO VALOR DO PROCESSO.') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'EMPRESA DESPESA', 'ELIELSON SOUZA DE AZEVEDO - REFERENTE AO VALOR DO PROCESSO.') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-01-30'
    AND descricao = 'ELIELSON SOUZA DE AZEVEDO - REFERENTE AO VALOR DO PROCESSO.'
    AND valor = 4419.93
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-30', '2026-01-30', 'despesa', 'EMPRESA DESPESA', 'ELIELSON SOUZA DE AZEVEDO 30/01', 1180.70, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'EMPRESA DESPESA', 'ELIELSON SOUZA DE AZEVEDO 30/01') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'EMPRESA DESPESA', 'ELIELSON SOUZA DE AZEVEDO 30/01') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-01-30'
    AND descricao = 'ELIELSON SOUZA DE AZEVEDO 30/01'
    AND valor = 1180.70
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-30', '2026-01-30', 'despesa', 'EMPRESA DESPESA', 'GILVANEIDE LUZ DA ROSA', 554.41, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'EMPRESA DESPESA', 'GILVANEIDE LUZ DA ROSA') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'EMPRESA DESPESA', 'GILVANEIDE LUZ DA ROSA') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-01-30'
    AND descricao = 'GILVANEIDE LUZ DA ROSA'
    AND valor = 554.41
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-30', '2026-01-30', 'despesa', 'EMPRESA DESPESA', 'AGNALDO DA LUZ OLIVEIRA - Credito Agnaldo caso Zeneide', 554.41, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'EMPRESA DESPESA', 'AGNALDO DA LUZ OLIVEIRA - Credito Agnaldo caso Zeneide') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'EMPRESA DESPESA', 'AGNALDO DA LUZ OLIVEIRA - Credito Agnaldo caso Zeneide') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-01-30'
    AND descricao = 'AGNALDO DA LUZ OLIVEIRA - Credito Agnaldo caso Zeneide'
    AND valor = 554.41
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-30', '2026-01-30', 'despesa', 'EMPRESA DESPESA', 'ALONSIVALDO LUZ DA ROSA - Alonsivaldo caso Zeneide', 554.41, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'EMPRESA DESPESA', 'ALONSIVALDO LUZ DA ROSA - Alonsivaldo caso Zeneide') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'EMPRESA DESPESA', 'ALONSIVALDO LUZ DA ROSA - Alonsivaldo caso Zeneide') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-01-30'
    AND descricao = 'ALONSIVALDO LUZ DA ROSA - Alonsivaldo caso Zeneide'
    AND valor = 554.41
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-30', '2026-01-30', 'despesa', 'EMPRESA DESPESA', 'GIZELE LUZ DA ROSA - Credito Gisele caso Zeneide', 554.41, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'EMPRESA DESPESA', 'GIZELE LUZ DA ROSA - Credito Gisele caso Zeneide') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'EMPRESA DESPESA', 'GIZELE LUZ DA ROSA - Credito Gisele caso Zeneide') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-01-30'
    AND descricao = 'GIZELE LUZ DA ROSA - Credito Gisele caso Zeneide'
    AND valor = 554.41
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-30', '2026-01-30', 'despesa', 'EMPRESA DESPESA', 'EDIVALDO DA LUZ MENDES - Credito Edivaldo caso Zeneide', 554.41, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'EMPRESA DESPESA', 'EDIVALDO DA LUZ MENDES - Credito Edivaldo caso Zeneide') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'EMPRESA DESPESA', 'EDIVALDO DA LUZ MENDES - Credito Edivaldo caso Zeneide') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-01-30'
    AND descricao = 'EDIVALDO DA LUZ MENDES - Credito Edivaldo caso Zeneide'
    AND valor = 554.41
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-30', '2026-01-30', 'despesa', 'EMPRESA DESPESA', 'CLAUDINEIA DA LUZ OLIVEIRA - Credito Claudineia caso Zeneide', 554.41, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'EMPRESA DESPESA', 'CLAUDINEIA DA LUZ OLIVEIRA - Credito Claudineia caso Zeneide') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'EMPRESA DESPESA', 'CLAUDINEIA DA LUZ OLIVEIRA - Credito Claudineia caso Zeneide') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-01-30'
    AND descricao = 'CLAUDINEIA DA LUZ OLIVEIRA - Credito Claudineia caso Zeneide'
    AND valor = 554.41
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-30', '2026-01-30', 'despesa', 'EMPRESA DESPESA', 'VALCI DA LUZ OLIVEIRA - Credito valci caso Zeneide', 554.41, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'EMPRESA DESPESA', 'VALCI DA LUZ OLIVEIRA - Credito valci caso Zeneide') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'EMPRESA DESPESA', 'VALCI DA LUZ OLIVEIRA - Credito valci caso Zeneide') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-01-30'
    AND descricao = 'VALCI DA LUZ OLIVEIRA - Credito valci caso Zeneide'
    AND valor = 554.41
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-30', '2026-01-30', 'despesa', 'SALARIO', 'SALARIO SUZANE 30/01', 1621.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'SALARIO', 'SALARIO SUZANE 30/01') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'SALARIO', 'SALARIO SUZANE 30/01') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-01-30'
    AND descricao = 'SALARIO SUZANE 30/01'
    AND valor = 1621.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-30', '2026-01-30', 'despesa', 'SALARIO', 'SALARIO JAIRO 30/01', 1800.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'SALARIO', 'SALARIO JAIRO 30/01') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'SALARIO', 'SALARIO JAIRO 30/01') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-01-30'
    AND descricao = 'SALARIO JAIRO 30/01'
    AND valor = 1800.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-30', '2026-01-30', 'despesa', 'SALARIO', 'SALARIO RAFAEL', 1621.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'SALARIO', 'SALARIO RAFAEL') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'SALARIO', 'SALARIO RAFAEL') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-01-30'
    AND descricao = 'SALARIO RAFAEL'
    AND valor = 1621.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-30', '2026-01-30', 'despesa', 'EMPRESA DESPESA', 'LAMPADA ESCRITORIO DESPESA - ANDRE VICTOR FERREIRA DE ARAUJO', 412.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'EMPRESA DESPESA', 'LAMPADA ESCRITORIO DESPESA - ANDRE VICTOR FERREIRA DE ARAUJO') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'EMPRESA DESPESA', 'LAMPADA ESCRITORIO DESPESA - ANDRE VICTOR FERREIRA DE ARAUJO') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-01-30'
    AND descricao = 'LAMPADA ESCRITORIO DESPESA - ANDRE VICTOR FERREIRA DE ARAUJO'
    AND valor = 412.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-30', '2026-01-30', 'despesa', 'EMPRESA DESPESA', 'LEONARDO RIBEIRO DE ARAUJO 30/01', 1900.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'EMPRESA DESPESA', 'LEONARDO RIBEIRO DE ARAUJO 30/01') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'EMPRESA DESPESA', 'LEONARDO RIBEIRO DE ARAUJO 30/01') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-01-30'
    AND descricao = 'LEONARDO RIBEIRO DE ARAUJO 30/01'
    AND valor = 1900.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-30', '2026-01-30', 'despesa', 'EMPRESA DESPESA', 'FERNANDO LIRA RIGAMONTE', 2000.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'EMPRESA DESPESA', 'FERNANDO LIRA RIGAMONTE') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'EMPRESA DESPESA', 'FERNANDO LIRA RIGAMONTE') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-01-30'
    AND descricao = 'FERNANDO LIRA RIGAMONTE'
    AND valor = 2000.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-29', '2026-01-29', 'receita', 'HONORÁRIOS DE MENSALIDADE', 'MANOEL AGUIAR CARDOZO BORGES 29/01', 500.00, 'pix', 'recebido', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'HONORÁRIOS DE MENSALIDADE', 'MANOEL AGUIAR CARDOZO BORGES 29/01') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'HONORÁRIOS DE MENSALIDADE', 'MANOEL AGUIAR CARDOZO BORGES 29/01') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-01-29'
    AND descricao = 'MANOEL AGUIAR CARDOZO BORGES 29/01'
    AND valor = 500.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-29', '2026-01-29', 'despesa', 'EMPRESA DESPESA', 'JOVANIO PAPEL ESCRITÓRIO', 239.90, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'EMPRESA DESPESA', 'JOVANIO PAPEL ESCRITÓRIO') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'EMPRESA DESPESA', 'JOVANIO PAPEL ESCRITÓRIO') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-01-29'
    AND descricao = 'JOVANIO PAPEL ESCRITÓRIO'
    AND valor = 239.90
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-29', '2026-01-29', 'despesa', 'EMPRESA DESPESA', 'DOMÍNIO SITE DESPESA ESCRITORIO', 239.88, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'EMPRESA DESPESA', 'DOMÍNIO SITE DESPESA ESCRITORIO') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'EMPRESA DESPESA', 'DOMÍNIO SITE DESPESA ESCRITORIO') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-01-29'
    AND descricao = 'DOMÍNIO SITE DESPESA ESCRITORIO'
    AND valor = 239.88
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-27', '2026-01-27', 'receita', 'ENTRADA', 'HONORÁRIOS ADVOCATÍCIOS 27/01', 1000.00, 'pix', 'recebido', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'ENTRADA', 'HONORÁRIOS ADVOCATÍCIOS 27/01') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'ENTRADA', 'HONORÁRIOS ADVOCATÍCIOS 27/01') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-01-27'
    AND descricao = 'HONORÁRIOS ADVOCATÍCIOS 27/01'
    AND valor = 1000.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-27', '2026-01-27', 'receita', 'HONORÁRIOS DE MENSALIDADE', 'RAIMUNDO NILSON DE SOUSA MARTINS', 550.00, 'pix', 'recebido', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'HONORÁRIOS DE MENSALIDADE', 'RAIMUNDO NILSON DE SOUSA MARTINS') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'HONORÁRIOS DE MENSALIDADE', 'RAIMUNDO NILSON DE SOUSA MARTINS') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-01-27'
    AND descricao = 'RAIMUNDO NILSON DE SOUSA MARTINS'
    AND valor = 550.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-26', '2026-01-26', 'receita', 'HONORÁRIOS DE MENSALIDADE', 'HONORÁRIOS DE MENSALIDADE 8/9 REFERENTE AO VALOR MENSAL', 1680.00, 'pix', 'recebido', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'HONORÁRIOS DE MENSALIDADE', 'HONORÁRIOS DE MENSALIDADE 8/9 REFERENTE AO VALOR MENSAL') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'HONORÁRIOS DE MENSALIDADE', 'HONORÁRIOS DE MENSALIDADE 8/9 REFERENTE AO VALOR MENSAL') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-01-26'
    AND descricao = 'HONORÁRIOS DE MENSALIDADE 8/9 REFERENTE AO VALOR MENSAL'
    AND valor = 1680.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-26', '2026-01-26', 'despesa', 'EMPRESA DESPESA', 'CLAUDIO BENEDITO DA COSTA', 14084.67, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'EMPRESA DESPESA', 'CLAUDIO BENEDITO DA COSTA') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'EMPRESA DESPESA', 'CLAUDIO BENEDITO DA COSTA') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-01-26'
    AND descricao = 'CLAUDIO BENEDITO DA COSTA'
    AND valor = 14084.67
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-26', '2026-01-26', 'despesa', 'EMPRESA DESPESA', 'PORTOSEG S/A - CREDITO, FINANCIAMENTO E INVESTIMENTO', 3218.81, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'EMPRESA DESPESA', 'PORTOSEG S/A - CREDITO, FINANCIAMENTO E INVESTIMENTO') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'EMPRESA DESPESA', 'PORTOSEG S/A - CREDITO, FINANCIAMENTO E INVESTIMENTO') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-01-26'
    AND descricao = 'PORTOSEG S/A - CREDITO, FINANCIAMENTO E INVESTIMENTO'
    AND valor = 3218.81
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-26', '2026-01-26', 'despesa', 'EMPRESA DESPESA', 'MARIA ALCILENE DE ALMEIDA LOPES 8/9', 3920.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'EMPRESA DESPESA', 'MARIA ALCILENE DE ALMEIDA LOPES 8/9') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'EMPRESA DESPESA', 'MARIA ALCILENE DE ALMEIDA LOPES 8/9') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-01-26'
    AND descricao = 'MARIA ALCILENE DE ALMEIDA LOPES 8/9'
    AND valor = 3920.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-26', '2026-01-26', 'despesa', 'EMPRESA DESPESA', 'KIWIFY DESPESA', 1260.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'EMPRESA DESPESA', 'KIWIFY DESPESA') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'EMPRESA DESPESA', 'KIWIFY DESPESA') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-01-26'
    AND descricao = 'KIWIFY DESPESA'
    AND valor = 1260.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-25', '2026-01-25', 'receita', 'HONORÁRIOS DE MENSALIDADE', 'HONORÁRIOS DE MENSALIDADE 25/01', 400.00, 'pix', 'recebido', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'HONORÁRIOS DE MENSALIDADE', 'HONORÁRIOS DE MENSALIDADE 25/01') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'HONORÁRIOS DE MENSALIDADE', 'HONORÁRIOS DE MENSALIDADE 25/01') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-01-25'
    AND descricao = 'HONORÁRIOS DE MENSALIDADE 25/01'
    AND valor = 400.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-23', '2026-01-23', 'receita', 'HONORÁRIOS DE MENSALIDADE', 'HONORÁRIOS DE MENSALIDADE 4/6', 553.33, 'pix', 'recebido', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'HONORÁRIOS DE MENSALIDADE', 'HONORÁRIOS DE MENSALIDADE 4/6') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'HONORÁRIOS DE MENSALIDADE', 'HONORÁRIOS DE MENSALIDADE 4/6') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-01-23'
    AND descricao = 'HONORÁRIOS DE MENSALIDADE 4/6'
    AND valor = 553.33
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-23', '2026-01-23', 'despesa', 'EMPRESA DESPESA', 'OAB ANUIDADE', 863.10, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'EMPRESA DESPESA', 'OAB ANUIDADE') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'EMPRESA DESPESA', 'OAB ANUIDADE') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-01-23'
    AND descricao = 'OAB ANUIDADE'
    AND valor = 863.10
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-23', '2026-01-23', 'despesa', 'DIARISTA DESPESA', 'MARIELZA BRITO PANTOJA CAXIAS 23/01', 20.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'DIARISTA DESPESA', 'MARIELZA BRITO PANTOJA CAXIAS 23/01') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'DIARISTA DESPESA', 'MARIELZA BRITO PANTOJA CAXIAS 23/01') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-01-23'
    AND descricao = 'MARIELZA BRITO PANTOJA CAXIAS 23/01'
    AND valor = 20.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-23', '2026-01-23', 'despesa', 'EMPRESA DESPESA', 'SISTEMA ESCRITÓRIO', 1088.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'EMPRESA DESPESA', 'SISTEMA ESCRITÓRIO') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'EMPRESA DESPESA', 'SISTEMA ESCRITÓRIO') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-01-23'
    AND descricao = 'SISTEMA ESCRITÓRIO'
    AND valor = 1088.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-23', '2026-01-23', 'despesa', 'EMPRESA DESPESA', 'LARA EMILY SILVA MARTINHO', 270.16, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'EMPRESA DESPESA', 'LARA EMILY SILVA MARTINHO') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'EMPRESA DESPESA', 'LARA EMILY SILVA MARTINHO') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-01-23'
    AND descricao = 'LARA EMILY SILVA MARTINHO'
    AND valor = 270.16
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-22', '2026-01-22', 'receita', 'HONORÁRIOS ADVOCATÍCIOS', 'HONORÁRIOS ADVOCATÍCIOS 22/01', 3000.00, 'pix', 'recebido', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'HONORÁRIOS ADVOCATÍCIOS', 'HONORÁRIOS ADVOCATÍCIOS 22/01') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'HONORÁRIOS ADVOCATÍCIOS', 'HONORÁRIOS ADVOCATÍCIOS 22/01') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-01-22'
    AND descricao = 'HONORÁRIOS ADVOCATÍCIOS 22/01'
    AND valor = 3000.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-22', '2026-01-22', 'despesa', 'DIARISTA DESPESA', 'MARIELZA BRITO PANTOJA CAXIAS 22/01', 40.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'DIARISTA DESPESA', 'MARIELZA BRITO PANTOJA CAXIAS 22/01') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'DIARISTA DESPESA', 'MARIELZA BRITO PANTOJA CAXIAS 22/01') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-01-22'
    AND descricao = 'MARIELZA BRITO PANTOJA CAXIAS 22/01'
    AND valor = 40.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-22', '2026-01-22', 'despesa', 'EMPRESA DESPESA', 'JERIMIAS EGÍDIO DE OLIVEIRA', 280.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'EMPRESA DESPESA', 'JERIMIAS EGÍDIO DE OLIVEIRA') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'EMPRESA DESPESA', 'JERIMIAS EGÍDIO DE OLIVEIRA') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-01-22'
    AND descricao = 'JERIMIAS EGÍDIO DE OLIVEIRA'
    AND valor = 280.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-22', '2026-01-22', 'despesa', 'EMPRESA DESPESA', 'WEDDY RIDLEY DE OLIVEIRA MATOS', 300.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'EMPRESA DESPESA', 'WEDDY RIDLEY DE OLIVEIRA MATOS') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'EMPRESA DESPESA', 'WEDDY RIDLEY DE OLIVEIRA MATOS') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-01-22'
    AND descricao = 'WEDDY RIDLEY DE OLIVEIRA MATOS'
    AND valor = 300.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-20', '2026-01-20', 'receita', 'ENTRADA', 'HONORÁRIOS ADVOCATÍCIOS 20/01', 1500.00, 'dinheiro', 'recebido', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'ENTRADA', 'HONORÁRIOS ADVOCATÍCIOS 20/01') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'ENTRADA', 'HONORÁRIOS ADVOCATÍCIOS 20/01') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-01-20'
    AND descricao = 'HONORÁRIOS ADVOCATÍCIOS 20/01'
    AND valor = 1500.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-20', '2026-01-20', 'despesa', 'EMPRESA DESPESA', 'FGTS 20/01', 569.33, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'EMPRESA DESPESA', 'FGTS 20/01') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'EMPRESA DESPESA', 'FGTS 20/01') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-01-20'
    AND descricao = 'FGTS 20/01'
    AND valor = 569.33
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-20', '2026-01-20', 'despesa', 'EMPRESA DESPESA', 'FGTS 20/01 #2', 280.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'EMPRESA DESPESA', 'FGTS 20/01 #2') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'EMPRESA DESPESA', 'FGTS 20/01 #2') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-01-20'
    AND descricao = 'FGTS 20/01 #2'
    AND valor = 280.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-20', '2026-01-20', 'despesa', 'EMPRESA DESPESA', 'RECEITA FEDERAL SIMPLES NACIONAL', 14752.63, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'EMPRESA DESPESA', 'RECEITA FEDERAL SIMPLES NACIONAL') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'EMPRESA DESPESA', 'RECEITA FEDERAL SIMPLES NACIONAL') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-01-20'
    AND descricao = 'RECEITA FEDERAL SIMPLES NACIONAL'
    AND valor = 14752.63
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-20', '2026-01-20', 'despesa', 'DESPESA MENSAL', 'INTERNET RECEPÇÃO 20/01', 105.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'DESPESA MENSAL', 'INTERNET RECEPÇÃO 20/01') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'DESPESA MENSAL', 'INTERNET RECEPÇÃO 20/01') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-01-20'
    AND descricao = 'INTERNET RECEPÇÃO 20/01'
    AND valor = 105.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-20', '2026-01-20', 'despesa', 'DESPESA MENSAL', 'INTERNET SALA SUELI 20/01', 150.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'DESPESA MENSAL', 'INTERNET SALA SUELI 20/01') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'DESPESA MENSAL', 'INTERNET SALA SUELI 20/01') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-01-20'
    AND descricao = 'INTERNET SALA SUELI 20/01'
    AND valor = 150.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-20', '2026-01-20', 'despesa', 'DESPESA MENSAL', 'INTERNET CASA SUELI 20/01', 135.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'DESPESA MENSAL', 'INTERNET CASA SUELI 20/01') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'DESPESA MENSAL', 'INTERNET CASA SUELI 20/01') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-01-20'
    AND descricao = 'INTERNET CASA SUELI 20/01'
    AND valor = 135.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-20', '2026-01-20', 'despesa', 'DIARISTA DESPESA', 'DULCINEIA DE JESUS GOMES SIQUEIRA', 120.10, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'DIARISTA DESPESA', 'DULCINEIA DE JESUS GOMES SIQUEIRA') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'DIARISTA DESPESA', 'DULCINEIA DE JESUS GOMES SIQUEIRA') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-01-20'
    AND descricao = 'DULCINEIA DE JESUS GOMES SIQUEIRA'
    AND valor = 120.10
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-19', '2026-01-19', 'receita', 'HONORÁRIOS ADVOCATÍCIOS', 'HONORÁRIOS ADVOCATÍCIOS 19/01', 30000.00, 'pix', 'recebido', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'HONORÁRIOS ADVOCATÍCIOS', 'HONORÁRIOS ADVOCATÍCIOS 19/01') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'HONORÁRIOS ADVOCATÍCIOS', 'HONORÁRIOS ADVOCATÍCIOS 19/01') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-01-19'
    AND descricao = 'HONORÁRIOS ADVOCATÍCIOS 19/01'
    AND valor = 30000.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-19', '2026-01-19', 'receita', 'HONORÁRIOS DE MENSALIDADE', 'HONORÁRIOS DE MENSALIDADE 5/6', 1000.00, 'pix', 'recebido', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'HONORÁRIOS DE MENSALIDADE', 'HONORÁRIOS DE MENSALIDADE 5/6') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'HONORÁRIOS DE MENSALIDADE', 'HONORÁRIOS DE MENSALIDADE 5/6') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-01-19'
    AND descricao = 'HONORÁRIOS DE MENSALIDADE 5/6'
    AND valor = 1000.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-19', '2026-01-19', 'despesa', 'EMPRESA DESPESA', 'IDEMAR POMBO PAES JUNIOR (PORTÃO)', 100.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'EMPRESA DESPESA', 'IDEMAR POMBO PAES JUNIOR (PORTÃO)') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'EMPRESA DESPESA', 'IDEMAR POMBO PAES JUNIOR (PORTÃO)') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-01-19'
    AND descricao = 'IDEMAR POMBO PAES JUNIOR (PORTÃO)'
    AND valor = 100.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-19', '2026-01-19', 'despesa', 'DIARISTA DESPESA', 'MARIELZA BRITO PANTOJA CAXIAS 19/01', 120.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'DIARISTA DESPESA', 'MARIELZA BRITO PANTOJA CAXIAS 19/01') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'DIARISTA DESPESA', 'MARIELZA BRITO PANTOJA CAXIAS 19/01') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-01-19'
    AND descricao = 'MARIELZA BRITO PANTOJA CAXIAS 19/01'
    AND valor = 120.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-19', '2026-01-19', 'despesa', 'EMPRESA DESPESA', 'COMBUSTIVEL MOTO', 50.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'EMPRESA DESPESA', 'COMBUSTIVEL MOTO') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'EMPRESA DESPESA', 'COMBUSTIVEL MOTO') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-01-19'
    AND descricao = 'COMBUSTIVEL MOTO'
    AND valor = 50.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-18', '2026-01-18', 'despesa', 'EMPRESA DESPESA', 'COMBUSTIVEL 18/01', 291.72, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'EMPRESA DESPESA', 'COMBUSTIVEL 18/01') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'EMPRESA DESPESA', 'COMBUSTIVEL 18/01') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-01-18'
    AND descricao = 'COMBUSTIVEL 18/01'
    AND valor = 291.72
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-16', '2026-01-16', 'despesa', 'EMPRESA DESPESA', 'BANNER ESCRITÓRIO DESPESA', 1560.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'EMPRESA DESPESA', 'BANNER ESCRITÓRIO DESPESA') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'EMPRESA DESPESA', 'BANNER ESCRITÓRIO DESPESA') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-01-16'
    AND descricao = 'BANNER ESCRITÓRIO DESPESA'
    AND valor = 1560.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-13', '2026-01-13', 'receita', 'HONORÁRIOS PARCERIA', 'HONORÁRIOS PARCERIA', 750.00, 'pix', 'recebido', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'HONORÁRIOS PARCERIA', 'HONORÁRIOS PARCERIA') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'HONORÁRIOS PARCERIA', 'HONORÁRIOS PARCERIA') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-01-13'
    AND descricao = 'HONORÁRIOS PARCERIA'
    AND valor = 750.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-13', '2026-01-13', 'despesa', 'DIARISTA DESPESA', 'MARIELZA BRITO PANTOJA CAXIAS 13/01', 120.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'DIARISTA DESPESA', 'MARIELZA BRITO PANTOJA CAXIAS 13/01') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'DIARISTA DESPESA', 'MARIELZA BRITO PANTOJA CAXIAS 13/01') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-01-13'
    AND descricao = 'MARIELZA BRITO PANTOJA CAXIAS 13/01'
    AND valor = 120.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-12', '2026-01-12', 'receita', 'HONORÁRIOS DE MENSALIDADE', 'HONORÁRIOS DE MENSALIDADE 1/4', 2165.00, 'boleto', 'recebido', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'HONORÁRIOS DE MENSALIDADE', 'HONORÁRIOS DE MENSALIDADE 1/4') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'HONORÁRIOS DE MENSALIDADE', 'HONORÁRIOS DE MENSALIDADE 1/4') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-01-12'
    AND descricao = 'HONORÁRIOS DE MENSALIDADE 1/4'
    AND valor = 2165.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-12', '2026-01-12', 'receita', 'HONORÁRIOS DE MENSALIDADE', 'HONORÁRIOS DE MENSALIDADE 1/3', 3220.00, 'pix', 'recebido', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'HONORÁRIOS DE MENSALIDADE', 'HONORÁRIOS DE MENSALIDADE 1/3') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'HONORÁRIOS DE MENSALIDADE', 'HONORÁRIOS DE MENSALIDADE 1/3') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-01-12'
    AND descricao = 'HONORÁRIOS DE MENSALIDADE 1/3'
    AND valor = 3220.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-12', '2026-01-12', 'receita', 'ENTRADA', 'HONORÁRIOS ADVOCATÍCIOS 12/01', 500.00, 'pix', 'recebido', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'ENTRADA', 'HONORÁRIOS ADVOCATÍCIOS 12/01') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'ENTRADA', 'HONORÁRIOS ADVOCATÍCIOS 12/01') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-01-12'
    AND descricao = 'HONORÁRIOS ADVOCATÍCIOS 12/01'
    AND valor = 500.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-12', '2026-01-12', 'receita', 'HONORÁRIOS ADVOCATÍCIOS', 'HONORÁRIOS ADVOCATÍCIOS 12/01 #2', 22576.40, 'pix', 'recebido', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'HONORÁRIOS ADVOCATÍCIOS', 'HONORÁRIOS ADVOCATÍCIOS 12/01 #2') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'HONORÁRIOS ADVOCATÍCIOS', 'HONORÁRIOS ADVOCATÍCIOS 12/01 #2') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-01-12'
    AND descricao = 'HONORÁRIOS ADVOCATÍCIOS 12/01 #2'
    AND valor = 22576.40
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-12', '2026-01-12', 'despesa', 'EMPRESA DESPESA', 'DESPESA TINTA', 809.60, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'EMPRESA DESPESA', 'DESPESA TINTA') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'EMPRESA DESPESA', 'DESPESA TINTA') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-01-12'
    AND descricao = 'DESPESA TINTA'
    AND valor = 809.60
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-12', '2026-01-12', 'despesa', 'EMPRESA DESPESA', 'DESPESA FARDA FEMININA', 307.50, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'EMPRESA DESPESA', 'DESPESA FARDA FEMININA') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'EMPRESA DESPESA', 'DESPESA FARDA FEMININA') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-01-12'
    AND descricao = 'DESPESA FARDA FEMININA'
    AND valor = 307.50
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-12', '2026-01-12', 'despesa', 'EMPRESA DESPESA', 'DESPESA FARDA MASCULINA', 140.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'EMPRESA DESPESA', 'DESPESA FARDA MASCULINA') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'EMPRESA DESPESA', 'DESPESA FARDA MASCULINA') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-01-12'
    AND descricao = 'DESPESA FARDA MASCULINA'
    AND valor = 140.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-12', '2026-01-12', 'despesa', 'EMPRESA DESPESA', 'COMBUSTIVEL DESPESA', 200.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'EMPRESA DESPESA', 'COMBUSTIVEL DESPESA') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'EMPRESA DESPESA', 'COMBUSTIVEL DESPESA') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-01-12'
    AND descricao = 'COMBUSTIVEL DESPESA'
    AND valor = 200.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-12', '2026-01-12', 'despesa', 'EMPRESA DESPESA', 'DANFE DESPESA', 1544.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'EMPRESA DESPESA', 'DANFE DESPESA') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'EMPRESA DESPESA', 'DANFE DESPESA') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-01-12'
    AND descricao = 'DANFE DESPESA'
    AND valor = 1544.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-12', '2026-01-12', 'despesa', 'EMPRESA DESPESA', 'SAMARA SANTOS ABRAO', 360.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'EMPRESA DESPESA', 'SAMARA SANTOS ABRAO') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'EMPRESA DESPESA', 'SAMARA SANTOS ABRAO') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-01-12'
    AND descricao = 'SAMARA SANTOS ABRAO'
    AND valor = 360.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-09', '2026-01-09', 'receita', 'HONORÁRIOS DE MENSALIDADE', 'HONORÁRIOS DE MENSALIDADE 3/7', 628.57, 'pix', 'recebido', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'HONORÁRIOS DE MENSALIDADE', 'HONORÁRIOS DE MENSALIDADE 3/7') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'HONORÁRIOS DE MENSALIDADE', 'HONORÁRIOS DE MENSALIDADE 3/7') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-01-09'
    AND descricao = 'HONORÁRIOS DE MENSALIDADE 3/7'
    AND valor = 628.57
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-09', '2026-01-09', 'despesa', 'DESPESA MENSAL', 'ADVBOX 09/01', 1339.59, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'DESPESA MENSAL', 'ADVBOX 09/01') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'DESPESA MENSAL', 'ADVBOX 09/01') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-01-09'
    AND descricao = 'ADVBOX 09/01'
    AND valor = 1339.59
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-09', '2026-01-09', 'despesa', 'DESPESA MENSAL', 'CONTADOR 09/01', 300.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'DESPESA MENSAL', 'CONTADOR 09/01') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'DESPESA MENSAL', 'CONTADOR 09/01') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-01-09'
    AND descricao = 'CONTADOR 09/01'
    AND valor = 300.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-09', '2026-01-09', 'despesa', 'SALARIO', 'LEONARDO RIBEIRO DE ARAUJO 09/01', 1900.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'SALARIO', 'LEONARDO RIBEIRO DE ARAUJO 09/01') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'SALARIO', 'LEONARDO RIBEIRO DE ARAUJO 09/01') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-01-09'
    AND descricao = 'LEONARDO RIBEIRO DE ARAUJO 09/01'
    AND valor = 1900.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-09', '2026-01-09', 'despesa', 'DESPESA MENSAL', 'INTERNET CÂNDIDO MENDES 09/01', 105.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'DESPESA MENSAL', 'INTERNET CÂNDIDO MENDES 09/01') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'DESPESA MENSAL', 'INTERNET CÂNDIDO MENDES 09/01') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-01-09'
    AND descricao = 'INTERNET CÂNDIDO MENDES 09/01'
    AND valor = 105.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-09', '2026-01-09', 'despesa', 'EMPRESA DESPESA', 'DESPESA CHAVE', 80.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'EMPRESA DESPESA', 'DESPESA CHAVE') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'EMPRESA DESPESA', 'DESPESA CHAVE') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-01-09'
    AND descricao = 'DESPESA CHAVE'
    AND valor = 80.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-09', '2026-01-09', 'despesa', 'EMPRESA DESPESA', 'CAROLINA V FROSI', 366.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'EMPRESA DESPESA', 'CAROLINA V FROSI') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'EMPRESA DESPESA', 'CAROLINA V FROSI') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-01-09'
    AND descricao = 'CAROLINA V FROSI'
    AND valor = 366.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-08', '2026-01-08', 'despesa', 'DIARISTA DESPESA', 'MARIELZA BRITO PANTOJA CAXIAS 08/01', 120.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'DIARISTA DESPESA', 'MARIELZA BRITO PANTOJA CAXIAS 08/01') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'DIARISTA DESPESA', 'MARIELZA BRITO PANTOJA CAXIAS 08/01') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-01-08'
    AND descricao = 'MARIELZA BRITO PANTOJA CAXIAS 08/01'
    AND valor = 120.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-08', '2026-01-08', 'despesa', 'EMPRESA DESPESA', 'ANTONIO MOTA SILVA', 75.50, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'EMPRESA DESPESA', 'ANTONIO MOTA SILVA') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'EMPRESA DESPESA', 'ANTONIO MOTA SILVA') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-01-08'
    AND descricao = 'ANTONIO MOTA SILVA'
    AND valor = 75.50
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-07', '2026-01-07', 'receita', 'HONORÁRIOS ADVOCATÍCIOS', 'HONORÁRIOS ADVOCATÍCIOS 07/01', 1160.00, 'boleto', 'recebido', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'HONORÁRIOS ADVOCATÍCIOS', 'HONORÁRIOS ADVOCATÍCIOS 07/01') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'HONORÁRIOS ADVOCATÍCIOS', 'HONORÁRIOS ADVOCATÍCIOS 07/01') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-01-07'
    AND descricao = 'HONORÁRIOS ADVOCATÍCIOS 07/01'
    AND valor = 1160.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-07', '2026-01-07', 'receita', 'HONORÁRIOS ADVOCATÍCIOS', 'HONORÁRIOS ADVOCATÍCIOS 07/01 #2', 5464.80, 'pix', 'recebido', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'HONORÁRIOS ADVOCATÍCIOS', 'HONORÁRIOS ADVOCATÍCIOS 07/01 #2') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'HONORÁRIOS ADVOCATÍCIOS', 'HONORÁRIOS ADVOCATÍCIOS 07/01 #2') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-01-07'
    AND descricao = 'HONORÁRIOS ADVOCATÍCIOS 07/01 #2'
    AND valor = 5464.80
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-07', '2026-01-07', 'receita', 'HONORÁRIOS DE MENSALIDADE', 'HONORÁRIOS DE MENSALIDADE 07/01', 860.00, 'pix', 'recebido', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'HONORÁRIOS DE MENSALIDADE', 'HONORÁRIOS DE MENSALIDADE 07/01') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'HONORÁRIOS DE MENSALIDADE', 'HONORÁRIOS DE MENSALIDADE 07/01') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-01-07'
    AND descricao = 'HONORÁRIOS DE MENSALIDADE 07/01'
    AND valor = 860.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-07', '2026-01-07', 'receita', 'HONORÁRIOS ADVOCATÍCIOS', 'HONORÁRIOS ADVOCATÍCIOS 07/01 #3', 506.00, 'pix', 'recebido', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'HONORÁRIOS ADVOCATÍCIOS', 'HONORÁRIOS ADVOCATÍCIOS 07/01 #3') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'HONORÁRIOS ADVOCATÍCIOS', 'HONORÁRIOS ADVOCATÍCIOS 07/01 #3') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-01-07'
    AND descricao = 'HONORÁRIOS ADVOCATÍCIOS 07/01 #3'
    AND valor = 506.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-06', '2026-01-06', 'receita', 'HONORÁRIOS ADVOCATÍCIOS', 'HONORÁRIOS ADVOCATÍCIOS 06/01', 10233.96, 'pix', 'recebido', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'HONORÁRIOS ADVOCATÍCIOS', 'HONORÁRIOS ADVOCATÍCIOS 06/01') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'HONORÁRIOS ADVOCATÍCIOS', 'HONORÁRIOS ADVOCATÍCIOS 06/01') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-01-06'
    AND descricao = 'HONORÁRIOS ADVOCATÍCIOS 06/01'
    AND valor = 10233.96
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-06', '2026-01-06', 'despesa', 'TRANSPORTE', 'COMBUSTIVEL DESPESA 06/01', 269.37, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'TRANSPORTE', 'COMBUSTIVEL DESPESA 06/01') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'TRANSPORTE', 'COMBUSTIVEL DESPESA 06/01') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-01-06'
    AND descricao = 'COMBUSTIVEL DESPESA 06/01'
    AND valor = 269.37
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-05', '2026-01-05', 'receita', 'ALVARÁ', 'REFERENTE HONORÁRIOS DE ALVARÁ', 4572.87, 'pix', 'recebido', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'ALVARÁ', 'REFERENTE HONORÁRIOS DE ALVARÁ') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'ALVARÁ', 'REFERENTE HONORÁRIOS DE ALVARÁ') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-01-05'
    AND descricao = 'REFERENTE HONORÁRIOS DE ALVARÁ'
    AND valor = 4572.87
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-05', '2026-01-05', 'receita', 'HONORÁRIOS DE MENSALIDADE', 'HONORÁRIOS DE MENSALIDADE 8/9', 666.67, 'pix', 'recebido', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'HONORÁRIOS DE MENSALIDADE', 'HONORÁRIOS DE MENSALIDADE 8/9') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'HONORÁRIOS DE MENSALIDADE', 'HONORÁRIOS DE MENSALIDADE 8/9') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-01-05'
    AND descricao = 'HONORÁRIOS DE MENSALIDADE 8/9'
    AND valor = 666.67
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-05', '2026-01-05', 'receita', 'HONORÁRIOS ADVOCATÍCIOS', 'HONORÁRIOS ADVOCATÍCIOS 05/01', 500.00, 'pix', 'recebido', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'HONORÁRIOS ADVOCATÍCIOS', 'HONORÁRIOS ADVOCATÍCIOS 05/01') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'HONORÁRIOS ADVOCATÍCIOS', 'HONORÁRIOS ADVOCATÍCIOS 05/01') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-01-05'
    AND descricao = 'HONORÁRIOS ADVOCATÍCIOS 05/01'
    AND valor = 500.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-05', '2026-01-05', 'despesa', 'ASSOCIADO', 'FERNANDO LIRA RIGAMONTE (ASSOCIADO) REFERENTE AO MÊS DE DEZEMBRO', 2000.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'ASSOCIADO', 'FERNANDO LIRA RIGAMONTE (ASSOCIADO) REFERENTE AO MÊS DE DEZEMBRO') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'ASSOCIADO', 'FERNANDO LIRA RIGAMONTE (ASSOCIADO) REFERENTE AO MÊS DE DEZEMBRO') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-01-05'
    AND descricao = 'FERNANDO LIRA RIGAMONTE (ASSOCIADO) REFERENTE AO MÊS DE DEZEMBRO'
    AND valor = 2000.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-05', '2026-01-05', 'despesa', 'ASSOCIADO', 'WEMERSON BORGES MORAES ELEOTPERIO (ASSOCIADO) REFERENTE AO MÊS DE DEZEMBRO', 2000.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'ASSOCIADO', 'WEMERSON BORGES MORAES ELEOTPERIO (ASSOCIADO) REFERENTE AO MÊS DE DEZEMBRO') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'ASSOCIADO', 'WEMERSON BORGES MORAES ELEOTPERIO (ASSOCIADO) REFERENTE AO MÊS DE DEZEMBRO') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-01-05'
    AND descricao = 'WEMERSON BORGES MORAES ELEOTPERIO (ASSOCIADO) REFERENTE AO MÊS DE DEZEMBRO'
    AND valor = 2000.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-03', '2026-01-03', 'despesa', 'EMPRESA DESPESA', 'T.S SOUSA DE SOUSA', 169.98, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'EMPRESA DESPESA', 'T.S SOUSA DE SOUSA') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'EMPRESA DESPESA', 'T.S SOUSA DE SOUSA') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-01-03'
    AND descricao = 'T.S SOUSA DE SOUSA'
    AND valor = 169.98
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-03', '2026-01-03', 'despesa', 'EMPRESA DESPESA', 'MOOZ SOLUCOES FINANCEIRAS LTDA', 342.80, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'EMPRESA DESPESA', 'MOOZ SOLUCOES FINANCEIRAS LTDA') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'EMPRESA DESPESA', 'MOOZ SOLUCOES FINANCEIRAS LTDA') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-01-03'
    AND descricao = 'MOOZ SOLUCOES FINANCEIRAS LTDA'
    AND valor = 342.80
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-03', '2026-01-03', 'despesa', 'EMPRESA DESPESA', 'QUNFANG CHEN DESPESA', 96.96, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'EMPRESA DESPESA', 'QUNFANG CHEN DESPESA') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'EMPRESA DESPESA', 'QUNFANG CHEN DESPESA') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-01-03'
    AND descricao = 'QUNFANG CHEN DESPESA'
    AND valor = 96.96
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-03', '2026-01-03', 'despesa', 'EMPRESA DESPESA', 'ANTENILSON N SANTOS DESPESA', 60.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'EMPRESA DESPESA', 'ANTENILSON N SANTOS DESPESA') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'EMPRESA DESPESA', 'ANTENILSON N SANTOS DESPESA') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-01-03'
    AND descricao = 'ANTENILSON N SANTOS DESPESA'
    AND valor = 60.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-03', '2026-01-03', 'despesa', 'EMPRESA DESPESA', 'FABIO RAMOS CHAVES', 11.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'EMPRESA DESPESA', 'FABIO RAMOS CHAVES') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'EMPRESA DESPESA', 'FABIO RAMOS CHAVES') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-01-03'
    AND descricao = 'FABIO RAMOS CHAVES'
    AND valor = 11.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-03', '2026-01-03', 'despesa', 'EMPRESA DESPESA', 'ANTENILSON N SANTOS DESPESA #2', 27.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'EMPRESA DESPESA', 'ANTENILSON N SANTOS DESPESA #2') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'EMPRESA DESPESA', 'ANTENILSON N SANTOS DESPESA #2') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-01-03'
    AND descricao = 'ANTENILSON N SANTOS DESPESA #2'
    AND valor = 27.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-03', '2026-01-03', 'despesa', 'EMPRESA DESPESA', 'POSTO ORIENTE', 150.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'EMPRESA DESPESA', 'POSTO ORIENTE') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'EMPRESA DESPESA', 'POSTO ORIENTE') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-01-03'
    AND descricao = 'POSTO ORIENTE'
    AND valor = 150.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-03', '2026-01-03', 'despesa', 'EMPRESA DESPESA', 'RAIMUNDA R LIMA MOTA', 40.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'EMPRESA DESPESA', 'RAIMUNDA R LIMA MOTA') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'EMPRESA DESPESA', 'RAIMUNDA R LIMA MOTA') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-01-03'
    AND descricao = 'RAIMUNDA R LIMA MOTA'
    AND valor = 40.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-02', '2026-01-02', 'receita', 'Honorários Advocatícios', 'CARLOS MONTEIRO DA SILVA -HONORÁRIOS', 500.00, 'pix', 'recebido', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'CARLOS MONTEIRO DA SILVA -HONORÁRIOS') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'CARLOS MONTEIRO DA SILVA -HONORÁRIOS') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-01-02'
    AND descricao = 'CARLOS MONTEIRO DA SILVA -HONORÁRIOS'
    AND valor = 500.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-02', '2026-01-02', 'receita', 'Honorários Advocatícios', 'MARIA LEONICE COSTA - HONORÁRIOS', 1518.00, 'pix', 'recebido', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'MARIA LEONICE COSTA - HONORÁRIOS') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'MARIA LEONICE COSTA - HONORÁRIOS') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-01-02'
    AND descricao = 'MARIA LEONICE COSTA - HONORÁRIOS'
    AND valor = 1518.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-02', '2026-01-02', 'receita', 'Honorários Advocatícios', 'FRANCISCA OLIVEIRA DE JESU - ENTRADA DE HONORÁRIOS', 2000.00, 'pix', 'recebido', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'FRANCISCA OLIVEIRA DE JESU - ENTRADA DE HONORÁRIOS') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'FRANCISCA OLIVEIRA DE JESU - ENTRADA DE HONORÁRIOS') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-01-02'
    AND descricao = 'FRANCISCA OLIVEIRA DE JESU - ENTRADA DE HONORÁRIOS'
    AND valor = 2000.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-02', '2026-01-02', 'receita', 'Honorários Advocatícios', 'SEBASTIÃO SETUBAL HONORÁRIOS ADVOCATICIOS', 1425.00, 'pix', 'recebido', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'SEBASTIÃO SETUBAL HONORÁRIOS ADVOCATICIOS') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'SEBASTIÃO SETUBAL HONORÁRIOS ADVOCATICIOS') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-01-02'
    AND descricao = 'SEBASTIÃO SETUBAL HONORÁRIOS ADVOCATICIOS'
    AND valor = 1425.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-02', '2026-01-02', 'receita', 'Honorários Advocatícios', 'ANA BEATRIZ CUNHA SANTA BRIGIDA - HONORÁRIOS ADVOCATICIOS', 600.00, 'pix', 'recebido', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'ANA BEATRIZ CUNHA SANTA BRIGIDA - HONORÁRIOS ADVOCATICIOS') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'ANA BEATRIZ CUNHA SANTA BRIGIDA - HONORÁRIOS ADVOCATICIOS') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-01-02'
    AND descricao = 'ANA BEATRIZ CUNHA SANTA BRIGIDA - HONORÁRIOS ADVOCATICIOS'
    AND valor = 600.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-02', '2026-01-02', 'receita', 'Honorários Advocatícios', 'MARCELO MENDES SOUZA- HONORÁRIOS ADVOCATICIOS', 1000.00, 'pix', 'recebido', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'receita' = 'receita' THEN public.fin_inferir_subtipo('receita', 'Honorários Advocatícios', 'MARCELO MENDES SOUZA- HONORÁRIOS ADVOCATICIOS') ELSE NULL END,
  CASE WHEN 'receita' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'Honorários Advocatícios', 'MARCELO MENDES SOUZA- HONORÁRIOS ADVOCATICIOS') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'receita'
    AND data_vencimento = '2026-01-02'
    AND descricao = 'MARCELO MENDES SOUZA- HONORÁRIOS ADVOCATICIOS'
    AND valor = 1000.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-02', '2026-01-02', 'despesa', 'SALARIO', 'SALÁRIO SUZANE 02/01', 1518.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'SALARIO', 'SALÁRIO SUZANE 02/01') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'SALARIO', 'SALÁRIO SUZANE 02/01') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-01-02'
    AND descricao = 'SALÁRIO SUZANE 02/01'
    AND valor = 1518.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-02', '2026-01-02', 'despesa', 'SALARIO', 'SALÁRIO RAFAEL 02/01', 1518.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'SALARIO', 'SALÁRIO RAFAEL 02/01') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'SALARIO', 'SALÁRIO RAFAEL 02/01') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-01-02'
    AND descricao = 'SALÁRIO RAFAEL 02/01'
    AND valor = 1518.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-02', '2026-01-02', 'despesa', 'SALARIO', 'SALÁRIO JAIRO 02/01', 1800.00, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'SALARIO', 'SALÁRIO JAIRO 02/01') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'SALARIO', 'SALÁRIO JAIRO 02/01') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-01-02'
    AND descricao = 'SALÁRIO JAIRO 02/01'
    AND valor = 1800.00
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-02', '2026-01-02', 'despesa', 'SALARIO', 'SALÁRIO ELLEM', 1230.81, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'SALARIO', 'SALÁRIO ELLEM') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'SALARIO', 'SALÁRIO ELLEM') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-01-02'
    AND descricao = 'SALÁRIO ELLEM'
    AND valor = 1230.81
);
INSERT INTO public.fin_lancamentos
  (data_vencimento, data_pagamento, tipo, categoria, descricao, valor, forma_pagamento, status, origem, competencia, sigilo,
   subtipo_receita, subtipo_despesa)
SELECT '2026-01-02', '2026-01-02', 'despesa', 'SALARIO', 'SALÁRIO CLECIANA 02/01', 1295.50, 'pix', 'pago', 'import_planilha_2026_04_completo', '2026-01-01', false,
  CASE WHEN 'despesa' = 'receita' THEN public.fin_inferir_subtipo('receita', 'SALARIO', 'SALÁRIO CLECIANA 02/01') ELSE NULL END,
  CASE WHEN 'despesa' = 'despesa' THEN public.fin_inferir_subtipo('despesa', 'SALARIO', 'SALÁRIO CLECIANA 02/01') ELSE NULL END
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_lancamentos
  WHERE tipo = 'despesa'
    AND data_vencimento = '2026-01-02'
    AND descricao = 'SALÁRIO CLECIANA 02/01'
    AND valor = 1295.50
);

-- Match heurístico cliente_advbox_id pós-INSERT
UPDATE public.fin_lancamentos f
SET cliente_advbox_id = (
  SELECT advbox_id FROM public.advbox_clients c
  WHERE upper(c.name) = ANY(
    SELECT upper(trim(unnest(string_to_array(f.descricao, ' - '))))
  )
  LIMIT 1
)
WHERE f.origem = 'import_planilha_2026_04_completo'
  AND f.cliente_advbox_id IS NULL;

-- Marca sigilo nas retiradas de sócio que não tinham
UPDATE public.fin_lancamentos
SET sigilo = true
WHERE origem = 'import_planilha_2026_04_completo'
  AND subtipo_despesa = 'retirada_socio'
  AND sigilo IS NOT TRUE;

-- Log final
DO $$
DECLARE
  v_qtd INT;
  v_receitas NUMERIC;
  v_despesas NUMERIC;
BEGIN
  SELECT COUNT(*),
         SUM(CASE WHEN tipo='receita' THEN valor ELSE 0 END),
         SUM(CASE WHEN tipo='despesa' THEN valor ELSE 0 END)
  INTO v_qtd, v_receitas, v_despesas
  FROM public.fin_lancamentos
  WHERE origem IN ('import_planilha_2026_04','import_planilha_2026_04_completo');
  
  RAISE NOTICE 'Migration 424 concluída: % lançamentos (origem import_planilha_2026_04*).',v_qtd;
  RAISE NOTICE 'Receitas: R$ %', v_receitas;
  RAISE NOTICE 'Despesas: R$ %', v_despesas;
  RAISE NOTICE 'Saldo: R$ %', v_receitas - v_despesas;
  RAISE NOTICE 'PDF original: Receitas R$ 606.511,95 | Despesas R$ 414.677,30 | Saldo R$ 191.834,65';
END$$;
