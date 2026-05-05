ALTER TABLE public.fin_lancamentos
  ADD COLUMN IF NOT EXISTS advbox_customer_id BIGINT,
  ADD COLUMN IF NOT EXISTS advbox_cost_center_id BIGINT,
  ADD COLUMN IF NOT EXISTS advbox_category_id BIGINT;

CREATE INDEX IF NOT EXISTS idx_fin_lanc_advbox_customer
  ON public.fin_lancamentos(advbox_customer_id)
  WHERE advbox_customer_id IS NOT NULL;