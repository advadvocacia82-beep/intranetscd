
CREATE TABLE IF NOT EXISTS public.whatsapp_ai_org_stages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sector text NOT NULL CHECK (sector IN ('atendimento','comercial')),
  name text NOT NULL,
  order_index int NOT NULL DEFAULT 0,
  color_hint text CHECK (color_hint IS NULL OR color_hint ~ '^#[0-9A-Fa-f]{6}$'),
  description text,
  is_builtin boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (sector, name)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.whatsapp_ai_org_stages TO authenticated;
GRANT ALL ON public.whatsapp_ai_org_stages TO service_role;
CREATE INDEX IF NOT EXISTS idx_wa_org_stages_sector_order ON public.whatsapp_ai_org_stages(sector, order_index);
ALTER TABLE public.whatsapp_ai_org_stages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS org_stages_select ON public.whatsapp_ai_org_stages;
CREATE POLICY org_stages_select ON public.whatsapp_ai_org_stages
  FOR SELECT USING (public.is_approved(auth.uid()));
DROP POLICY IF EXISTS org_stages_insert ON public.whatsapp_ai_org_stages;
CREATE POLICY org_stages_insert ON public.whatsapp_ai_org_stages
  FOR INSERT WITH CHECK (public.has_role(auth.uid(),'admin'::app_role));
DROP POLICY IF EXISTS org_stages_update ON public.whatsapp_ai_org_stages;
CREATE POLICY org_stages_update ON public.whatsapp_ai_org_stages
  FOR UPDATE USING (public.has_role(auth.uid(),'admin'::app_role))
  WITH CHECK (public.has_role(auth.uid(),'admin'::app_role));
DROP POLICY IF EXISTS org_stages_delete ON public.whatsapp_ai_org_stages;
CREATE POLICY org_stages_delete ON public.whatsapp_ai_org_stages
  FOR DELETE USING (public.has_role(auth.uid(),'admin'::app_role) AND is_builtin = false);

DROP TRIGGER IF EXISTS trg_org_stages_updated_at ON public.whatsapp_ai_org_stages;
CREATE TRIGGER trg_org_stages_updated_at
BEFORE UPDATE ON public.whatsapp_ai_org_stages
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Seeds built-in (idempotente)
INSERT INTO public.whatsapp_ai_org_stages (sector, name, order_index, color_hint, description, is_builtin) VALUES
  ('comercial','SDR',1,'#3b82f6','Qualificacao inicial de leads',true),
  ('comercial','Especialista',2,'#8b5cf6','Aprofundamento e viabilidade juridica',true),
  ('comercial','Closer',3,'#10b981','Fechamento comercial',true),
  ('atendimento','Atendimento',1,'#f59e0b','Atendimento ao cliente ja contratado',true)
ON CONFLICT (sector, name) DO NOTHING;

-- FK em whatsapp_ai_agents_pack.org_stage_id
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='fk_agents_pack_org_stage') THEN
    ALTER TABLE public.whatsapp_ai_agents_pack
      ADD CONSTRAINT fk_agents_pack_org_stage
      FOREIGN KEY (org_stage_id) REFERENCES public.whatsapp_ai_org_stages(id) ON DELETE SET NULL;
  END IF;
END $$;
