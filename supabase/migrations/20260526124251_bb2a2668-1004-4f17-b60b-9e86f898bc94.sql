
-- 1) Cache local de clientes Asaas (para evitar chamar /customers/{id} várias vezes)
CREATE TABLE IF NOT EXISTS public.asaas_customers (
  asaas_id text PRIMARY KEY,
  name text,
  cpf_cnpj text,
  email text,
  phone text,
  mobile_phone text,
  raw_payload jsonb,
  last_synced_at timestamptz NOT NULL DEFAULT now(),
  last_resolution_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.asaas_customers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS asaas_customers_select_auth ON public.asaas_customers;
CREATE POLICY asaas_customers_select_auth
  ON public.asaas_customers FOR SELECT
  TO authenticated
  USING (true);

DROP TRIGGER IF EXISTS trg_asaas_customers_updated ON public.asaas_customers;
CREATE TRIGGER trg_asaas_customers_updated
BEFORE UPDATE ON public.asaas_customers
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE INDEX IF NOT EXISTS idx_asaas_customers_name ON public.asaas_customers (name);
CREATE INDEX IF NOT EXISTS idx_asaas_customers_cpf_cnpj ON public.asaas_customers (cpf_cnpj);

-- 2) Backfill: limpar customer_name em asaas_charges que está com o ID cru ("cus_...")
UPDATE public.asaas_charges
SET customer_name = ''
WHERE customer_name LIKE 'cus_%' AND customer_name = asaas_customer_id;

-- 3) Backfill: preencher cliente_nome em fin_lancamentos a partir de advbox_clients (quando há vínculo)
UPDATE public.fin_lancamentos l
SET cliente_nome = c.name
FROM public.advbox_clients c
WHERE l.cliente_advbox_id = c.advbox_id
  AND (l.cliente_nome IS NULL OR l.cliente_nome = '' OR l.cliente_nome LIKE 'cus_%')
  AND c.name IS NOT NULL
  AND c.name <> '';

-- 4) Backfill: preencher cliente_nome em fin_lancamentos via asaas_charge_id
UPDATE public.fin_lancamentos l
SET cliente_nome = ac.customer_name
FROM public.asaas_charges ac
WHERE l.asaas_charge_id = ac.asaas_id
  AND (l.cliente_nome IS NULL OR l.cliente_nome = '' OR l.cliente_nome LIKE 'cus_%')
  AND ac.customer_name IS NOT NULL
  AND ac.customer_name <> ''
  AND ac.customer_name NOT LIKE 'cus_%';
