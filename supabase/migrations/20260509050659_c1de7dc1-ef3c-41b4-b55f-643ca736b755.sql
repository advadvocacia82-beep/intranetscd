ALTER TABLE public.fin_lancamentos DROP CONSTRAINT IF EXISTS fin_lancamentos_status_check;
ALTER TABLE public.fin_lancamentos ADD CONSTRAINT fin_lancamentos_status_check
  CHECK (status = ANY (ARRAY['pago','recebido','pendente','atrasado','cancelado']));