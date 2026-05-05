
-- 1) Add is_default flag to fin_contas
ALTER TABLE public.fin_contas
  ADD COLUMN IF NOT EXISTS is_default BOOLEAN NOT NULL DEFAULT false;

-- Only one default at a time
CREATE UNIQUE INDEX IF NOT EXISTS idx_fin_contas_one_default
  ON public.fin_contas ((is_default)) WHERE is_default = true;

-- 2) Ensure ASAAS account exists
INSERT INTO public.fin_contas (nome, ativo, is_default)
SELECT 'ASAAS', true, true
WHERE NOT EXISTS (
  SELECT 1 FROM public.fin_contas WHERE upper(nome) = 'ASAAS'
);

-- If ASAAS exists but no default set yet, mark it
UPDATE public.fin_contas
SET is_default = true
WHERE upper(nome) = 'ASAAS'
  AND NOT EXISTS (SELECT 1 FROM public.fin_contas WHERE is_default = true);

-- 3) Ensure mapping row exists for ASAAS (admin still needs to fill advbox_id)
INSERT INTO public.advbox_bank_accounts_map (nome)
SELECT 'ASAAS'
WHERE NOT EXISTS (
  SELECT 1 FROM public.advbox_bank_accounts_map WHERE upper(nome) = 'ASAAS'
);

-- 4) Backfill conta_origem_id for ADVBox-imported entries that have debit_bank = ASAAS
WITH asaas_conta AS (
  SELECT id FROM public.fin_contas WHERE upper(nome) = 'ASAAS' LIMIT 1
)
UPDATE public.fin_lancamentos l
SET conta_origem_id = (SELECT id FROM asaas_conta)
FROM public.advbox_financial_sync s
WHERE s.lancamento_id = l.id
  AND l.conta_origem_id IS NULL
  AND upper(coalesce(s.advbox_data->>'debit_bank', '')) = 'ASAAS';
