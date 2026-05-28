CREATE UNIQUE INDEX IF NOT EXISTS fin_lancamentos_asaas_charge_id_key
  ON public.fin_lancamentos (asaas_charge_id)
  WHERE asaas_charge_id IS NOT NULL;