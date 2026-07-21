
ALTER TABLE public.portal_movimentacoes
  ADD COLUMN IF NOT EXISTS o_que_acontece_agora TEXT,
  ADD COLUMN IF NOT EXISTS observacao_importante TEXT,
  ADD COLUMN IF NOT EXISTS tipo_movimentacao TEXT;

ALTER TABLE public.portal_processos_vinculados
  ADD COLUMN IF NOT EXISTS status_amigavel TEXT;
