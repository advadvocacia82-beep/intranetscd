ALTER TABLE public.whatsapp_messages
  ADD COLUMN IF NOT EXISTS sender_user_id uuid,
  ADD COLUMN IF NOT EXISTS sender_name text,
  ADD COLUMN IF NOT EXISTS sender_cargo text,
  ADD COLUMN IF NOT EXISTS original_content text,
  ADD COLUMN IF NOT EXISTS sent_content text,
  ADD COLUMN IF NOT EXISTS sent_at timestamptz;

CREATE INDEX IF NOT EXISTS idx_whatsapp_messages_sender_user_id
  ON public.whatsapp_messages (sender_user_id);

CREATE TABLE IF NOT EXISTS public.whatsapp_signature_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sector text NOT NULL UNIQUE,
  enabled boolean NOT NULL DEFAULT true,
  template text NOT NULL DEFAULT '*{nome} | Equipe Dra. Sueli:*',
  use_full_name boolean NOT NULL DEFAULT false,
  include_cargo boolean NOT NULL DEFAULT false,
  ai_template text NOT NULL DEFAULT '*Assistente Virtual | Equipe Dra. Sueli:*',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.whatsapp_signature_settings TO authenticated;
GRANT ALL ON public.whatsapp_signature_settings TO service_role;

ALTER TABLE public.whatsapp_signature_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Aprovados podem ver a assinatura" ON public.whatsapp_signature_settings;
CREATE POLICY "Aprovados podem ver a assinatura"
  ON public.whatsapp_signature_settings FOR SELECT TO authenticated
  USING (public.is_approved(auth.uid()));

DROP POLICY IF EXISTS "Admins gerenciam a assinatura" ON public.whatsapp_signature_settings;
CREATE POLICY "Admins gerenciam a assinatura"
  ON public.whatsapp_signature_settings FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE TRIGGER trg_whatsapp_signature_settings_updated_at
  BEFORE UPDATE ON public.whatsapp_signature_settings
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

INSERT INTO public.whatsapp_signature_settings (sector)
VALUES ('atendimento'), ('comercial')
ON CONFLICT (sector) DO NOTHING;