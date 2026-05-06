
-- Configurações globais (singleton)
CREATE TABLE IF NOT EXISTS public.asaas_collection_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  enabled boolean NOT NULL DEFAULT true,
  channel text NOT NULL DEFAULT 'whatsapp', -- whatsapp | email | sms
  send_on_due_date boolean NOT NULL DEFAULT true,
  reminder_days_before integer[] NOT NULL DEFAULT '{}',  -- ex.: {1,3}
  reminder_days_after integer[] NOT NULL DEFAULT '{1,3,7}',
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid
);

ALTER TABLE public.asaas_collection_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Financial users can view settings"
  ON public.asaas_collection_settings FOR SELECT TO authenticated
  USING (has_role(auth.uid(),'admin') OR has_financial_access(auth.uid()));
CREATE POLICY "Financial users can insert settings"
  ON public.asaas_collection_settings FOR INSERT TO authenticated
  WITH CHECK (has_role(auth.uid(),'admin') OR has_financial_access(auth.uid()));
CREATE POLICY "Financial users can update settings"
  ON public.asaas_collection_settings FOR UPDATE TO authenticated
  USING (has_role(auth.uid(),'admin') OR has_financial_access(auth.uid()));

-- Templates editáveis
CREATE TABLE IF NOT EXISTS public.asaas_collection_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  message_type text NOT NULL UNIQUE,
  body text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid,
  CONSTRAINT asaas_collection_templates_type_check
    CHECK (message_type IN ('INITIAL','REMINDER_D1','REMINDER_D3','REMINDER_D7','MANUAL'))
);

ALTER TABLE public.asaas_collection_templates ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Financial users can view templates"
  ON public.asaas_collection_templates FOR SELECT TO authenticated
  USING (has_role(auth.uid(),'admin') OR has_financial_access(auth.uid()));
CREATE POLICY "Financial users can insert templates"
  ON public.asaas_collection_templates FOR INSERT TO authenticated
  WITH CHECK (has_role(auth.uid(),'admin') OR has_financial_access(auth.uid()));
CREATE POLICY "Financial users can update templates"
  ON public.asaas_collection_templates FOR UPDATE TO authenticated
  USING (has_role(auth.uid(),'admin') OR has_financial_access(auth.uid()));

-- Singleton inicial
INSERT INTO public.asaas_collection_settings (enabled, channel, send_on_due_date, reminder_days_after)
SELECT true, 'whatsapp', true, ARRAY[1,3,7]
WHERE NOT EXISTS (SELECT 1 FROM public.asaas_collection_settings);
