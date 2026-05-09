ALTER TABLE public.fin_lancamentos DROP CONSTRAINT IF EXISTS fin_lancamentos_origem_check;
ALTER TABLE public.fin_lancamentos ADD CONSTRAINT fin_lancamentos_origem_check 
CHECK (origem = ANY (ARRAY['manual','advbox','asaas','import_planilha_2026_04','import_planilha_2026_04_completo','import_pdf']));