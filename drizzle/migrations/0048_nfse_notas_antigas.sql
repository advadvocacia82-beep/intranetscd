-- NFS-e: completa as notas ANTIGAS com dados que as notas novas já recebem sozinhas.
-- Só preenche campo vazio; não muda status, valor nem nada de nota já preenchida.

-- Notas canceladas antes de existir a coluna: usa a última atualização como data do cancelamento.
UPDATE public.fin_notas_fiscais
   SET cancelada_em = updated_at
 WHERE status = 'CANCELED' AND cancelada_em IS NULL;

-- Notas importadas do Asaas sem nome do cliente: grava o nome do cadastro.
UPDATE public.fin_notas_fiscais n
   SET customer_name = c.name
  FROM public.asaas_customers c
 WHERE c.asaas_id = n.asaas_customer_id
   AND COALESCE(btrim(n.customer_name), '') = ''
   AND COALESCE(btrim(c.name), '') <> '';
