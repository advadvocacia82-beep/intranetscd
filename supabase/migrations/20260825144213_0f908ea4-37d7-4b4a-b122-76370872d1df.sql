ALTER TABLE public.flow_definitions
  ADD COLUMN IF NOT EXISTS template_id text,
  ADD COLUMN IF NOT EXISTS template_instalado_em timestamptz;

CREATE UNIQUE INDEX IF NOT EXISTS flow_definitions_template_id_uidx
  ON public.flow_definitions (template_id)
  WHERE template_id IS NOT NULL;