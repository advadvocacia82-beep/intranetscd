
-- (1) sector em whatsapp_agents
ALTER TABLE public.whatsapp_agents
  ADD COLUMN IF NOT EXISTS sector text NOT NULL DEFAULT 'atendimento'
  CHECK (sector IN ('atendimento','comercial'));

-- (2) whatsapp_ai_sector_defaults
CREATE TABLE IF NOT EXISTS public.whatsapp_ai_sector_defaults (
  sector text PRIMARY KEY CHECK (sector IN ('atendimento','comercial')),
  purpose text,
  communication_style text,
  use_emojis boolean DEFAULT true,
  sign_agent_name boolean DEFAULT false,
  restrict_to_training boolean DEFAULT false,
  split_long_messages boolean DEFAULT true,
  response_delay_seconds int DEFAULT 0,
  min_send_interval_seconds int DEFAULT 60,
  send_jitter_seconds int DEFAULT 60,
  split_threshold_chars int DEFAULT 500,
  max_split_parts int DEFAULT 3 CHECK (max_split_parts BETWEEN 1 AND 3),
  split_min_pause_seconds int DEFAULT 2,
  split_max_pause_seconds int DEFAULT 8,
  inactivity_timeout_minutes int,
  inactivity_message text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.whatsapp_ai_sector_defaults TO authenticated;
GRANT ALL ON public.whatsapp_ai_sector_defaults TO service_role;

ALTER TABLE public.whatsapp_ai_sector_defaults ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "sector_defaults_select_approved" ON public.whatsapp_ai_sector_defaults;
CREATE POLICY "sector_defaults_select_approved"
  ON public.whatsapp_ai_sector_defaults FOR SELECT TO authenticated
  USING (public.is_approved(auth.uid()));

DROP POLICY IF EXISTS "sector_defaults_insert_admin" ON public.whatsapp_ai_sector_defaults;
CREATE POLICY "sector_defaults_insert_admin"
  ON public.whatsapp_ai_sector_defaults FOR INSERT TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'admin'::app_role));

DROP POLICY IF EXISTS "sector_defaults_update_admin" ON public.whatsapp_ai_sector_defaults;
CREATE POLICY "sector_defaults_update_admin"
  ON public.whatsapp_ai_sector_defaults FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (public.has_role(auth.uid(), 'admin'::app_role));

DROP POLICY IF EXISTS "sector_defaults_delete_admin" ON public.whatsapp_ai_sector_defaults;
CREATE POLICY "sector_defaults_delete_admin"
  ON public.whatsapp_ai_sector_defaults FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::app_role));

DROP TRIGGER IF EXISTS trg_sector_defaults_updated_at ON public.whatsapp_ai_sector_defaults;
CREATE TRIGGER trg_sector_defaults_updated_at
  BEFORE UPDATE ON public.whatsapp_ai_sector_defaults
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- (3) Seed das 2 linhas
INSERT INTO public.whatsapp_ai_sector_defaults (sector, purpose, communication_style, use_emojis, sign_agent_name) VALUES
  ('atendimento','Atender clientes ja contratados do escritorio ScD Advocacia, esclarecer duvidas sobre processos, prazos, andamento, documentos e cobrancas.','profissional cordial',false,false),
  ('comercial','Captar leads novos, qualificar interesse, agendar reunioes com Sueli e converter em cliente.','consultivo persuasivo',false,false)
ON CONFLICT (sector) DO NOTHING;

-- (4) whatsapp_ai_agents_pack
CREATE TABLE IF NOT EXISTS public.whatsapp_ai_agents_pack (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  instance_agent_id uuid NOT NULL REFERENCES public.whatsapp_agents(id) ON DELETE CASCADE,
  sector text NOT NULL CHECK (sector IN ('atendimento','comercial')),
  name text NOT NULL,
  description text,
  modelo text NOT NULL DEFAULT 'claude-sonnet-4-5-20250929',
  temperatura numeric(3,2) NOT NULL DEFAULT 0.7 CHECK (temperatura BETWEEN 0 AND 2),
  system_prompt text NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  purpose text,
  communication_style text,
  use_emojis boolean,
  sign_agent_name boolean,
  restrict_to_training boolean,
  split_long_messages boolean,
  response_delay_seconds int,
  agent_color text CHECK (agent_color IS NULL OR agent_color ~ '^#[0-9A-Fa-f]{6}$'),
  org_stage_id uuid,
  org_position int NOT NULL DEFAULT 0,
  handoff_to_agent_ids uuid[] NOT NULL DEFAULT '{}',
  org_role text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_wa_pack_sector_active ON public.whatsapp_ai_agents_pack(sector, is_active);
CREATE INDEX IF NOT EXISTS idx_wa_pack_instance ON public.whatsapp_ai_agents_pack(instance_agent_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.whatsapp_ai_agents_pack TO authenticated;
GRANT ALL ON public.whatsapp_ai_agents_pack TO service_role;

ALTER TABLE public.whatsapp_ai_agents_pack ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "agents_pack_select_approved" ON public.whatsapp_ai_agents_pack;
CREATE POLICY "agents_pack_select_approved"
  ON public.whatsapp_ai_agents_pack FOR SELECT TO authenticated
  USING (public.is_approved(auth.uid()));

DROP POLICY IF EXISTS "agents_pack_insert_admin" ON public.whatsapp_ai_agents_pack;
CREATE POLICY "agents_pack_insert_admin"
  ON public.whatsapp_ai_agents_pack FOR INSERT TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'admin'::app_role));

DROP POLICY IF EXISTS "agents_pack_update_admin" ON public.whatsapp_ai_agents_pack;
CREATE POLICY "agents_pack_update_admin"
  ON public.whatsapp_ai_agents_pack FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (public.has_role(auth.uid(), 'admin'::app_role));

DROP POLICY IF EXISTS "agents_pack_delete_admin" ON public.whatsapp_ai_agents_pack;
CREATE POLICY "agents_pack_delete_admin"
  ON public.whatsapp_ai_agents_pack FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::app_role));

DROP TRIGGER IF EXISTS trg_agents_pack_updated_at ON public.whatsapp_ai_agents_pack;
CREATE TRIGGER trg_agents_pack_updated_at
  BEFORE UPDATE ON public.whatsapp_ai_agents_pack
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- (5) get_agent_effective_config
CREATE OR REPLACE FUNCTION public.get_agent_effective_config(p_agent_id uuid)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT jsonb_build_object(
    'id', a.id,
    'instance_agent_id', a.instance_agent_id,
    'sector', a.sector,
    'name', a.name,
    'description', a.description,
    'modelo', a.modelo,
    'temperatura', a.temperatura,
    'system_prompt', a.system_prompt,
    'is_active', a.is_active,
    'agent_color', a.agent_color,
    'org_stage_id', a.org_stage_id,
    'org_position', a.org_position,
    'handoff_to_agent_ids', a.handoff_to_agent_ids,
    'org_role', a.org_role,
    'purpose', COALESCE(a.purpose, d.purpose),
    'communication_style', COALESCE(a.communication_style, d.communication_style),
    'use_emojis', COALESCE(a.use_emojis, d.use_emojis),
    'sign_agent_name', COALESCE(a.sign_agent_name, d.sign_agent_name),
    'restrict_to_training', COALESCE(a.restrict_to_training, d.restrict_to_training),
    'split_long_messages', COALESCE(a.split_long_messages, d.split_long_messages),
    'response_delay_seconds', COALESCE(a.response_delay_seconds, d.response_delay_seconds),
    'min_send_interval_seconds', d.min_send_interval_seconds,
    'send_jitter_seconds', d.send_jitter_seconds,
    'split_threshold_chars', d.split_threshold_chars,
    'max_split_parts', d.max_split_parts,
    'split_min_pause_seconds', d.split_min_pause_seconds,
    'split_max_pause_seconds', d.split_max_pause_seconds,
    'inactivity_timeout_minutes', d.inactivity_timeout_minutes,
    'inactivity_message', d.inactivity_message
  )
  FROM public.whatsapp_ai_agents_pack a
  LEFT JOIN public.whatsapp_ai_sector_defaults d ON d.sector = a.sector
  WHERE a.id = p_agent_id;
$$;

GRANT EXECUTE ON FUNCTION public.get_agent_effective_config(uuid) TO authenticated, service_role;
