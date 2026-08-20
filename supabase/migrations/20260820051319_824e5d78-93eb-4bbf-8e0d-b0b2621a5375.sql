ALTER TABLE public.intranet_agents ADD COLUMN IF NOT EXISTS peticao_titulo text;
ALTER TABLE public.intranet_agents ADD COLUMN IF NOT EXISTS peticao_exibir_titulo boolean NOT NULL DEFAULT false;