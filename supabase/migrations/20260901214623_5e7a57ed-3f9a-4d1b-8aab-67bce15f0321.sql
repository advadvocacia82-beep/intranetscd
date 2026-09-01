ALTER TABLE public.colaboradores_advbox
  ADD COLUMN IF NOT EXISTS advbox_ativo boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS intranet_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS intranet_ativo boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS vinculo_origem text,
  ADD COLUMN IF NOT EXISTS whatsapp_origem text,
  ADD COLUMN IF NOT EXISTS last_sync_at timestamptz;

CREATE INDEX IF NOT EXISTS idx_colaboradores_advbox_visiveis
  ON public.colaboradores_advbox (ativo, advbox_ativo, intranet_ativo);