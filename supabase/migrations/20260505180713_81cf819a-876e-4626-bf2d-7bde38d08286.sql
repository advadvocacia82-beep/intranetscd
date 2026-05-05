-- Novas colunas em fin_lancamentos
ALTER TABLE public.fin_lancamentos
  ADD COLUMN IF NOT EXISTS competencia DATE,
  ADD COLUMN IF NOT EXISTS forma_pagamento TEXT,
  ADD COLUMN IF NOT EXISTS juros_percent NUMERIC(6,3) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS multa_percent NUMERIC(6,3) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS valor_juros NUMERIC(14,2) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS repetir_meses INTEGER DEFAULT 1,
  ADD COLUMN IF NOT EXISTS pendente_sync_advbox BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS asaas_charge_id TEXT,
  ADD COLUMN IF NOT EXISTS centro_custo_id UUID REFERENCES public.centros_custo(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS parent_lancamento_id UUID REFERENCES public.fin_lancamentos(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS observacoes TEXT;

CREATE INDEX IF NOT EXISTS idx_fin_lanc_pendente_advbox
  ON public.fin_lancamentos(pendente_sync_advbox)
  WHERE pendente_sync_advbox = true;

CREATE INDEX IF NOT EXISTS idx_fin_lanc_asaas_charge
  ON public.fin_lancamentos(asaas_charge_id);

-- Seed de categorias padrão
INSERT INTO public.fin_categorias (nome, tipo) VALUES
  ('Honorários', 'receita'),
  ('Reembolso', 'receita'),
  ('Acordo', 'receita'),
  ('Despesa Geral', 'despesa'),
  ('Custas Processuais', 'despesa'),
  ('Salários', 'despesa'),
  ('Aluguel', 'despesa'),
  ('Impostos', 'despesa'),
  ('Software/Assinaturas', 'despesa')
ON CONFLICT (nome) DO NOTHING;