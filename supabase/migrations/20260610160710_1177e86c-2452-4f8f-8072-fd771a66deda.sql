
-- Helper imutável: retorna NULL se o valor for placeholder
CREATE OR REPLACE FUNCTION public.fin_clean_customer_name(p text)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT CASE
    WHEN p IS NULL THEN NULL
    WHEN btrim(p) = '' THEN NULL
    WHEN btrim(p) IN ('—','-','–','null','NULL','Cliente não identificado','cliente não identificado') THEN NULL
    WHEN btrim(p) ~* '^cus_[0-9a-z]+$' THEN NULL
    WHEN btrim(p) ~* '^customer_[0-9a-z]+$' THEN NULL
    ELSE btrim(p)
  END;
$$;

-- Trigger BEFORE em asaas_charges normaliza customer_name + hidrata do cache
CREATE OR REPLACE FUNCTION public.trg_asaas_charges_clean_name()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  NEW.customer_name := public.fin_clean_customer_name(NEW.customer_name);
  IF NEW.customer_name IS NULL AND NEW.asaas_customer_id IS NOT NULL THEN
    SELECT public.fin_clean_customer_name(name) INTO NEW.customer_name
      FROM public.asaas_customers WHERE asaas_id = NEW.asaas_customer_id;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS asaas_charges_clean_name ON public.asaas_charges;
CREATE TRIGGER asaas_charges_clean_name
BEFORE INSERT OR UPDATE OF customer_name, asaas_customer_id
ON public.asaas_charges
FOR EACH ROW EXECUTE FUNCTION public.trg_asaas_charges_clean_name();

-- Trigger BEFORE em asaas_customers normaliza name
CREATE OR REPLACE FUNCTION public.trg_asaas_customers_clean_name()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  NEW.name := public.fin_clean_customer_name(NEW.name);
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS asaas_customers_clean_name ON public.asaas_customers;
CREATE TRIGGER asaas_customers_clean_name
BEFORE INSERT OR UPDATE OF name
ON public.asaas_customers
FOR EACH ROW EXECUTE FUNCTION public.trg_asaas_customers_clean_name();

-- Trigger BEFORE em fin_lancamentos normaliza cliente_nome
CREATE OR REPLACE FUNCTION public.trg_fin_lancamentos_clean_name()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  NEW.cliente_nome := public.fin_clean_customer_name(NEW.cliente_nome);
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS fin_lancamentos_clean_name ON public.fin_lancamentos;
CREATE TRIGGER fin_lancamentos_clean_name
BEFORE INSERT OR UPDATE OF cliente_nome
ON public.fin_lancamentos
FOR EACH ROW EXECUTE FUNCTION public.trg_fin_lancamentos_clean_name();

-- Backfill: zera placeholders existentes
UPDATE public.asaas_customers
   SET name = NULL
 WHERE public.fin_clean_customer_name(name) IS NULL AND name IS NOT NULL;

UPDATE public.asaas_charges
   SET customer_name = NULL
 WHERE public.fin_clean_customer_name(customer_name) IS NULL AND customer_name IS NOT NULL;

UPDATE public.fin_lancamentos
   SET cliente_nome = NULL
 WHERE public.fin_clean_customer_name(cliente_nome) IS NULL AND cliente_nome IS NOT NULL;

-- Propaga nomes bons do cache para charges/lançamentos vazios
UPDATE public.asaas_charges ac
   SET customer_name = cu.name
  FROM public.asaas_customers cu
 WHERE ac.asaas_customer_id = cu.asaas_id
   AND ac.customer_name IS NULL
   AND cu.name IS NOT NULL;

UPDATE public.fin_lancamentos fl
   SET cliente_nome = ac.customer_name
  FROM public.asaas_charges ac
 WHERE fl.asaas_charge_id = ac.asaas_id
   AND fl.cliente_nome IS NULL
   AND ac.customer_name IS NOT NULL;
