
-- 1) Novos campos em crm_leads
ALTER TABLE public.crm_leads
  ADD COLUMN IF NOT EXISTS etapa text NOT NULL DEFAULT 'novo_lead',
  ADD COLUMN IF NOT EXISTS whatsapp_conversation_id uuid REFERENCES public.whatsapp_conversations(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS profile_picture_url text,
  ADD COLUMN IF NOT EXISTS last_message_at timestamptz,
  ADD COLUMN IF NOT EXISTS last_message_preview text,
  ADD COLUMN IF NOT EXISTS ai_paused boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS manual_override_at timestamptz,
  ADD COLUMN IF NOT EXISTS meta_ads_campaign text;

-- Constraint: etapa deve ser uma das 10 válidas
DO $$ BEGIN
  ALTER TABLE public.crm_leads DROP CONSTRAINT IF EXISTS crm_leads_etapa_check;
EXCEPTION WHEN OTHERS THEN NULL; END $$;

ALTER TABLE public.crm_leads
  ADD CONSTRAINT crm_leads_etapa_check CHECK (etapa IN (
    'novo_lead','primeiro_contato','qualificacao','qualificado',
    'aguardando_agendamento','agendado','em_atendimento_humano',
    'proposta_enviada','fechado_ganho','fechado_perdido'
  ));

CREATE INDEX IF NOT EXISTS crm_leads_etapa_idx ON public.crm_leads(etapa);
CREATE INDEX IF NOT EXISTS crm_leads_last_message_at_idx ON public.crm_leads(last_message_at DESC NULLS LAST);
CREATE INDEX IF NOT EXISTS crm_leads_wa_conv_idx ON public.crm_leads(whatsapp_conversation_id);
CREATE UNIQUE INDEX IF NOT EXISTS crm_leads_telefone_uidx ON public.crm_leads(telefone) WHERE telefone IS NOT NULL AND telefone <> '';

-- 2) Tabela de eventos do pipeline
CREATE TABLE IF NOT EXISTS public.crm_pipeline_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id uuid NOT NULL REFERENCES public.crm_leads(id) ON DELETE CASCADE,
  tipo text NOT NULL,
  from_stage text,
  to_stage text,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  actor_user_id uuid,
  is_manual boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.crm_pipeline_events TO authenticated;
GRANT ALL ON public.crm_pipeline_events TO service_role;

ALTER TABLE public.crm_pipeline_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY "approved users read pipeline events"
  ON public.crm_pipeline_events FOR SELECT
  TO authenticated
  USING (public.is_approved(auth.uid()));

CREATE POLICY "approved users insert pipeline events"
  ON public.crm_pipeline_events FOR INSERT
  TO authenticated
  WITH CHECK (public.is_approved(auth.uid()));

CREATE INDEX IF NOT EXISTS crm_pipeline_events_lead_idx ON public.crm_pipeline_events(lead_id, created_at DESC);
CREATE INDEX IF NOT EXISTS crm_pipeline_events_tipo_idx ON public.crm_pipeline_events(tipo, created_at DESC);

-- 3) Realtime
ALTER TABLE public.crm_leads REPLICA IDENTITY FULL;
ALTER TABLE public.crm_pipeline_events REPLICA IDENTITY FULL;

DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.crm_leads;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.crm_pipeline_events;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
