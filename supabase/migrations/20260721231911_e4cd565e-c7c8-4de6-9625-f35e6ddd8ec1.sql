ALTER TABLE public.portal_movimentacoes
  ADD COLUMN IF NOT EXISTS status_traducao text DEFAULT 'pendente',
  ADD COLUMN IF NOT EXISTS traducao_tentativas int DEFAULT 0,
  ADD COLUMN IF NOT EXISTS traducao_erro text,
  ADD COLUMN IF NOT EXISTS traducao_atualizada_em timestamptz;
CREATE INDEX IF NOT EXISTS idx_portal_movimentacoes_status_traducao
  ON public.portal_movimentacoes(processo_id, status_traducao);