ALTER TABLE public.doc_config_global
  ADD COLUMN IF NOT EXISTS alinhamento_padrao text NOT NULL DEFAULT 'justify',
  ADD COLUMN IF NOT EXISTS entrelinha_padrao numeric NOT NULL DEFAULT 1.5,
  ADD COLUMN IF NOT EXISTS espaco_antes_pt numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS espaco_depois_pt numeric NOT NULL DEFAULT 6,
  ADD COLUMN IF NOT EXISTS recuo_primeira_linha_cm numeric NOT NULL DEFAULT 0;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'doc_config_global_alinhamento_chk'
  ) THEN
    ALTER TABLE public.doc_config_global
      ADD CONSTRAINT doc_config_global_alinhamento_chk
      CHECK (alinhamento_padrao IN ('left','center','right','justify'));
  END IF;
END $$;