CREATE UNIQUE INDEX IF NOT EXISTS uniq_fin_lancamentos_asaas_charge
  ON public.fin_lancamentos (asaas_charge_id)
  WHERE asaas_charge_id IS NOT NULL;