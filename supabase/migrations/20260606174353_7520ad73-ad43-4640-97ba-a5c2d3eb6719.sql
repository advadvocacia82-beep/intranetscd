UPDATE public.asaas_charges ac
SET customer_name = cu.name, updated_at = now()
FROM public.asaas_customers cu
WHERE ac.asaas_customer_id = cu.asaas_id
  AND ac.customer_name = '—'
  AND cu.name IS NOT NULL
  AND btrim(cu.name) <> ''
  AND cu.name NOT LIKE 'cus_%';

UPDATE public.fin_lancamentos fl
SET cliente_nome = cu.name, updated_at = now()
FROM public.asaas_charges ac
JOIN public.asaas_customers cu ON cu.asaas_id = ac.asaas_customer_id
WHERE fl.asaas_charge_id = ac.asaas_id
  AND fl.origem = 'asaas'
  AND (fl.cliente_nome IS NULL OR fl.cliente_nome = '' OR fl.cliente_nome = '—' OR fl.cliente_nome LIKE 'cus_%')
  AND cu.name IS NOT NULL
  AND btrim(cu.name) <> ''
  AND cu.name NOT LIKE 'cus_%';