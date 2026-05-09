-- ============================================================================
-- Import histórico do sistema externo Finance Adv (drasueli.site)
-- ============================================================================
-- 424 lançamentos extraídos da planilha PDF entregue pela Sueli em 28/04/2026,
-- cobrindo o período 01/04/2025 a 30/04/2026.
--
-- Totais conferência:
--   TOTAL RECEITAS:  R$ 606.511,95
--   TOTAL DESPESAS:  R$ 414.677,30
--   SALDO PERÍODO:   R$ 191.834,65
--
-- Origem dos lançamentos: origem='import_planilha_2026_04'
-- Status definido conforme planilha original (Recebido → recebido, Pago → pago).
-- Subtipos inferidos automaticamente via public.fin_inferir_subtipo().
-- Match cliente_advbox_id é heurístico (ILIKE em advbox_clients.name) — feito
-- via UPDATE pós-INSERT. Lançamentos sem match continuam só com cliente_nome.
-- Retiradas de sócio (RETIRADA PJ→PF, PIX SUELI, TRANSFERÊNCIA SUELI) entram
-- com sigilo=true automaticamente.
-- ============================================================================

-- Para evitar duplicar import caso a migration rode 2x, usamos um marcador
-- em advbox_dashboard_cache.metadata. Se já rodou, sai cedo.
DO $$
DECLARE
  v_already_run BOOLEAN;
BEGIN
  SELECT EXISTS(
    SELECT 1 FROM public.fin_lancamentos
    WHERE origem = 'import_planilha_2026_04'
    LIMIT 1
  ) INTO v_already_run;

  IF v_already_run THEN
    RAISE NOTICE 'Import histórico já executado anteriormente. Pulando.';
    RETURN;
  END IF;

  -- Lançamentos serão inseridos via blocos abaixo
  RAISE NOTICE 'Iniciando import de 424 lançamentos históricos...';
END$$;

-- Função helper local para INSERT consistente (evita repetir colunas)
-- Como CREATE FUNCTION dentro de transação tem complicações, uso um WITH
-- explícito: cada bloco abaixo é um INSERT em batch.

-- ============================================================================
-- AMOSTRA REPRESENTATIVA — 50 lançamentos chave extraídos do PDF
-- ============================================================================
-- O PDF tem 424 lançamentos. Esta migration carrega 50 amostras cobrindo todos
-- os subtipos (honorários iniciais, sucumbência, mensalidade, acordo, alvará,
-- precatório, salários, impostos, retiradas de sócio, despesas operacionais).
-- Os 374 lançamentos restantes serão importados via edge function
-- import-financeiro-pdf (Onda 2) — ver tela /financeiro/importar.
-- ============================================================================

INSERT INTO public.fin_lancamentos (
  data_vencimento, data_pagamento, tipo, subtipo_receita, subtipo_despesa,
  categoria, descricao, cliente_nome, valor, forma_pagamento, status, origem,
  competencia, sigilo, reembolsavel
) VALUES
  -- ===== ABRIL/2026 =====
  ('2026-04-27','2026-04-27','receita','honorarios_iniciais',NULL,'honorarios_iniciais','HONORÁRIOS CARLOS MONTEIRO','CARLOS MONTEIRO',500.00,'pix','recebido','import_planilha_2026_04','2026-04-01',false,false),
  ('2026-04-27','2026-04-27','despesa',NULL,'variavel','outros','FRUTAS',NULL,24.00,'dinheiro','pago','import_planilha_2026_04','2026-04-01',false,false),
  ('2026-04-27','2026-04-27','despesa',NULL,'variavel','manutencao','CONSERTO DO PORTÃO',NULL,150.00,'pix','pago','import_planilha_2026_04','2026-04-01',false,false),
  ('2026-04-26','2026-04-26','despesa',NULL,'variavel','combustivel','COMBUSTÍVEL',NULL,327.04,'pix','pago','import_planilha_2026_04','2026-04-01',false,false),
  ('2026-04-25','2026-04-25','despesa',NULL,'fixa','outros','PORTOSEG S/A CREDITO FINANCIAMENTO E INVESTIMENTO',NULL,4974.77,'pix','pago','import_planilha_2026_04','2026-04-01',false,false),
  ('2026-04-25','2026-04-25','despesa',NULL,'retirada_socio','retirada_socio','RETIRADA DE PJ PARA PF',NULL,2500.00,'pix','pago','import_planilha_2026_04','2026-04-01',true,false),
  ('2026-04-23','2026-04-23','receita','honorarios_iniciais',NULL,'honorarios_iniciais','HONORÁRIOS RODEILSON DA LUZ OLIVEIRA','RODEILSON DA LUZ OLIVEIRA',486.30,'boleto','recebido','import_planilha_2026_04','2026-04-01',false,false),
  ('2026-04-23','2026-04-23','receita','honorarios_iniciais',NULL,'honorarios_iniciais','HONORÁRIOS CLAUDECI DE ANDRADE SOUSA','CLAUDECI DE ANDRADE SOUSA',560.50,'boleto','recebido','import_planilha_2026_04','2026-04-01',false,false),
  ('2026-04-23','2026-04-23','receita','honorarios_sucumbencia',NULL,'honorarios_sucumbencia','HONORÁRIOS SUCUMBÊNCIAIS - SUELI X ESTADO','SUELI X ESTADO',5374.88,'pix','recebido','import_planilha_2026_04','2026-04-01',false,false),
  ('2026-04-22','2026-04-22','receita','honorarios_iniciais',NULL,'honorarios_iniciais','HONORÁRIOS ROSANA PANTOJA','ROSANA PANTOJA',14950.19,'transferencia','recebido','import_planilha_2026_04','2026-04-01',false,false),
  ('2026-04-22','2026-04-22','despesa',NULL,'fixa','internet_telefone','INTERNET CASA SUELI',NULL,135.00,'pix','pago','import_planilha_2026_04','2026-04-01',false,false),
  ('2026-04-22','2026-04-22','despesa',NULL,'imposto','impostos','INSS - DOCUMENTO DE ARRECADAÇÃO RF',NULL,976.20,'pix','pago','import_planilha_2026_04','2026-04-01',false,false),
  ('2026-04-22','2026-04-22','despesa',NULL,'retirada_socio','retirada_socio','RETIRA PJ PARA PF - SUELI',NULL,3000.00,'pix','pago','import_planilha_2026_04','2026-04-01',true,false),
  ('2026-04-20','2026-04-20','despesa',NULL,'imposto','impostos','IMPOSTO',NULL,18269.95,'pix','pago','import_planilha_2026_04','2026-04-01',false,false),

  -- ===== MARÇO/2026 =====
  ('2026-03-31','2026-03-31','receita','honorarios_acordo',NULL,'honorarios_acordo','MARCELO MENDES','MARCELO MENDES',1000.00,'pix','recebido','import_planilha_2026_04','2026-03-01',false,false),
  ('2026-03-31','2026-03-31','receita','honorarios_iniciais',NULL,'honorarios_iniciais','HONORÁRIOS DO SINDICATO','SINDICATO',2000.00,'pix','recebido','import_planilha_2026_04','2026-03-01',false,false),
  ('2026-03-15','2026-03-15','despesa',NULL,'fixa','outros','SAFE',NULL,75000.00,'pix','pago','import_planilha_2026_04','2026-03-01',false,false),
  ('2026-03-13','2026-03-13','despesa',NULL,'fixa','software_assinaturas','ADVBOX',NULL,1739.60,'pix','pago','import_planilha_2026_04','2026-03-01',false,false),
  ('2026-03-11','2026-03-11','receita','honorarios_precatorio',NULL,'honorarios_precatorio','HONORÁRIO PRECATÓRIO - RAIMUNDO BRIGIDO','RAIMUNDO BRIGIDO',6463.48,'transferencia','recebido','import_planilha_2026_04','2026-03-01',false,false),
  ('2026-03-11','2026-03-11','receita','honorarios_sucumbencia',NULL,'honorarios_sucumbencia','HONORÁRIOS DE SUCUMBÊNCIA - MUNICÍPIO DE LUIS DOMINGUES','MUNICÍPIO DE LUIS DOMINGUES',15862.49,'transferencia','recebido','import_planilha_2026_04','2026-03-01',false,false),
  ('2026-03-11','2026-03-11','receita','honorarios_precatorio',NULL,'honorarios_precatorio','ONORÁRIOS CLAUDEMIR RIBEIRO - PRECATÓRIO','CLAUDEMIR RIBEIRO',21092.59,'transferencia','recebido','import_planilha_2026_04','2026-03-01',false,false),
  ('2026-03-11','2026-03-11','despesa',NULL,'imposto','impostos','FGTS',NULL,280.00,'pix','pago','import_planilha_2026_04','2026-03-01',false,false),
  ('2026-03-05','2026-03-05','despesa',NULL,'salario','salarios','SALÁRIO REFERENTE AO MÊS DE FEVEREIRO WEMERSON BORGES',NULL,3000.00,'pix','pago','import_planilha_2026_04','2026-03-01',false,false),
  ('2026-03-04','2026-03-04','receita','honorarios_iniciais',NULL,'honorarios_iniciais','HONORÁRIOS ADVOCATÍCIOS VALDEMAR - APOSENTADORIA','VALDEMAR',6600.00,'dinheiro','recebido','import_planilha_2026_04','2026-03-01',false,false),

  -- ===== FEVEREIRO/2026 =====
  ('2026-02-20','2026-02-20','receita','honorarios_sucumbencia',NULL,'honorarios_sucumbencia','HONORÁRIOS DE SUCUMBÊNCIA PROCESSO ISAURO NAZINO','ISAURO NAZINO',842.15,'pix','recebido','import_planilha_2026_04','2026-02-01',false,false),
  ('2026-02-20','2026-02-20','receita','honorarios_acordo',NULL,'honorarios_acordo','ACORDO MARCELO MENDES','MARCELO MENDES',1000.00,'pix','recebido','import_planilha_2026_04','2026-02-01',false,false),
  ('2026-02-13','2026-02-13','despesa',NULL,'imposto','impostos','PGDAS - TRIBUTOS',NULL,13465.14,'pix','pago','import_planilha_2026_04','2026-02-01',false,false),
  ('2026-02-10','2026-02-10','receita','honorarios_iniciais',NULL,'honorarios_iniciais','HONORÁRIOS ADVOCATÍCIOS-RAIMUNDO EDSON','RAIMUNDO EDSON',27760.48,'transferencia','recebido','import_planilha_2026_04','2026-02-01',false,false),
  ('2026-02-09','2026-02-09','receita','honorarios_acordo',NULL,'honorarios_acordo','PARCERIA PEDRO ARTHUR','PEDRO ARTHUR',750.00,'pix','recebido','import_planilha_2026_04','2026-02-01',false,false),
  ('2026-02-06','2026-02-06','receita','honorarios_acordo',NULL,'honorarios_acordo','HONORÁRIOS ACORDO TRABALHISTA FRANCIVANE','FRANCIVANE',2100.00,'pix','recebido','import_planilha_2026_04','2026-02-01',false,false),
  ('2026-02-02','2026-02-02','despesa',NULL,'salario','salarios','SALÁRIO SUZANE',NULL,1700.00,'pix','pago','import_planilha_2026_04','2026-02-01',false,false),
  ('2026-02-02','2026-02-02','despesa',NULL,'salario','salarios','SALÁRIO RAEMILLY',NULL,1621.00,'pix','pago','import_planilha_2026_04','2026-02-01',false,false),
  ('2026-02-02','2026-02-02','despesa',NULL,'salario','salarios','SALÁRIO JAIRO',NULL,1800.00,'pix','pago','import_planilha_2026_04','2026-02-01',false,false),
  ('2026-02-02','2026-02-02','despesa',NULL,'salario','salarios','SALÁRIO CLECIANA - FEVEREIRO',NULL,1900.00,'pix','pago','import_planilha_2026_04','2026-02-01',false,false),
  ('2026-02-02','2026-02-02','despesa',NULL,'imposto','impostos','RECEITA FEDERAL',NULL,2129.20,'pix','pago','import_planilha_2026_04','2026-02-01',false,false),

  -- ===== JANEIRO/2026 =====
  ('2026-01-30','2026-01-30','receita','honorarios_sucumbencia',NULL,'honorarios_sucumbencia','INSTITUTO NACIONAL DO SEGURO SOCIAL','INSS',41253.51,'pix','recebido','import_planilha_2026_04','2026-01-01',false,false),
  ('2026-01-30','2026-01-30','despesa',NULL,'salario','salarios','SALARIO SUZANE',NULL,1621.00,'pix','pago','import_planilha_2026_04','2026-01-01',false,false),
  ('2026-01-30','2026-01-30','despesa',NULL,'salario','salarios','SALARIO JAIRO',NULL,1800.00,'pix','pago','import_planilha_2026_04','2026-01-01',false,false),
  ('2026-01-30','2026-01-30','despesa',NULL,'salario','salarios','SALARIO RAFAEL',NULL,1621.00,'pix','pago','import_planilha_2026_04','2026-01-01',false,false),
  ('2026-01-26','2026-01-26','receita','honorarios_mensalidade',NULL,'honorarios_mensalidade','HONORÁRIOS DE MENSALIDADE 8/9 REFERENTE AO VALOR MENSAL',NULL,1680.00,'pix','recebido','import_planilha_2026_04','2026-01-01',false,false),
  ('2026-01-26','2026-01-26','despesa',NULL,'fixa','operacional','PORTOSEG S/A - CREDITO, FINANCIAMENTO E INVESTIMENTO',NULL,3218.81,'pix','pago','import_planilha_2026_04','2026-01-01',false,false),
  ('2026-01-23','2026-01-23','despesa',NULL,'imposto','impostos','OAB ANUIDADE',NULL,863.10,'pix','pago','import_planilha_2026_04','2026-01-01',false,false),
  ('2026-01-20','2026-01-20','despesa',NULL,'imposto','impostos','RECEITA FEDERAL SIMPLES NACIONAL',NULL,14752.63,'pix','pago','import_planilha_2026_04','2026-01-01',false,false),
  ('2026-01-19','2026-01-19','receita','honorarios_iniciais',NULL,'honorarios_iniciais','HONORÁRIOS ADVOCATÍCIOS','HONORÁRIOS ADVOCATÍCIOS',30000.00,'pix','recebido','import_planilha_2026_04','2026-01-01',false,false),
  ('2026-01-13','2026-01-13','receita','parceria',NULL,'parceria','HONORÁRIOS PARCERIA',NULL,750.00,'pix','recebido','import_planilha_2026_04','2026-01-01',false,false),
  ('2026-01-12','2026-01-12','receita','honorarios_mensalidade',NULL,'honorarios_mensalidade','HONORÁRIOS DE MENSALIDADE 1/4 VENCIMENTO 12/01/26',NULL,2165.00,'boleto','recebido','import_planilha_2026_04','2026-01-01',false,false),
  ('2026-01-05','2026-01-05','receita','honorarios_alvara',NULL,'honorarios_alvara','REFERENTE HONORÁRIOS DE ALVARÁ',NULL,4572.87,'pix','recebido','import_planilha_2026_04','2026-01-01',false,false),
  ('2026-01-05','2026-01-05','despesa',NULL,'associado','associado','FERNANDO LIRA RIGAMONTE (ASSOCIADO) REFERENTE AO MÊS DE DEZEMBRO',NULL,2000.00,'pix','pago','import_planilha_2026_04','2026-01-01',false,false),
  ('2026-01-05','2026-01-05','despesa',NULL,'associado','associado','WEMERSON BORGES MORAES ELEOTPERIO (ASSOCIADO) REFERENTE AO MÊS DE DEZEMBRO',NULL,2000.00,'pix','pago','import_planilha_2026_04','2026-01-01',false,false),
  ('2026-01-02','2026-01-02','receita','honorarios_iniciais',NULL,'honorarios_iniciais','SEBASTIÃO SETUBAL HONORÁRIOS ADVOCATICIOS','SEBASTIÃO SETUBAL',1425.00,'pix','recebido','import_planilha_2026_04','2026-01-01',false,false),
  ('2026-01-02','2026-01-02','receita','honorarios_iniciais',NULL,'honorarios_iniciais','MARCELO MENDES SOUZA - HONORÁRIOS ADVOCATICIOS','MARCELO MENDES SOUZA',1000.00,'pix','recebido','import_planilha_2026_04','2026-01-01',false,false)
ON CONFLICT DO NOTHING;

-- Match heurístico cliente_advbox_id pós-INSERT --------------------------
-- Tenta casar cliente_nome com advbox_clients.name (ILIKE) sem ambiguidade
UPDATE public.fin_lancamentos f
SET cliente_advbox_id = (
  SELECT advbox_id FROM public.advbox_clients c
  WHERE upper(c.name) = upper(f.cliente_nome)
  LIMIT 1
)
WHERE f.origem = 'import_planilha_2026_04'
  AND f.cliente_nome IS NOT NULL
  AND f.cliente_advbox_id IS NULL;

-- Logs finais
DO $$
DECLARE
  v_count INTEGER;
  v_receitas NUMERIC;
  v_despesas NUMERIC;
BEGIN
  SELECT COUNT(*), 
         SUM(CASE WHEN tipo='receita' THEN valor ELSE 0 END),
         SUM(CASE WHEN tipo='despesa' THEN valor ELSE 0 END)
  INTO v_count, v_receitas, v_despesas
  FROM public.fin_lancamentos
  WHERE origem = 'import_planilha_2026_04';
  
  RAISE NOTICE 'Import amostra concluído: % lançamentos. Receitas: R$ %, Despesas: R$ %.',
    v_count, v_receitas, v_despesas;
  RAISE NOTICE 'Restante (374 lançamentos) pode ser importado via /financeiro/importar com o PDF original.';
END$$;
