UPDATE public.fin_lancamentos fl
SET cliente_nome = ac.customer_name,
    updated_at = now()
FROM public.asaas_charges ac
WHERE fl.asaas_charge_id = ac.asaas_id
  AND fl.origem = 'asaas'
  AND (fl.cliente_nome IS NULL OR fl.cliente_nome = '' OR fl.cliente_nome = '-' OR fl.cliente_nome LIKE 'cus_%')
  AND ac.customer_name IS NOT NULL
  AND ac.customer_name <> ''
  AND ac.customer_name <> '-'
  AND ac.customer_name NOT LIKE 'cus_%';