CREATE TABLE IF NOT EXISTS public.whatsapp_human_config (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  phone_number text NOT NULL,
  label text,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.whatsapp_human_config TO authenticated;
GRANT ALL ON public.whatsapp_human_config TO service_role;

ALTER TABLE public.whatsapp_human_config ENABLE ROW LEVEL SECURITY;

CREATE POLICY "approved can view human config"
  ON public.whatsapp_human_config FOR SELECT
  TO authenticated USING (public.is_approved(auth.uid()));

CREATE POLICY "approved can insert human config"
  ON public.whatsapp_human_config FOR INSERT
  TO authenticated WITH CHECK (public.is_approved(auth.uid()));

CREATE POLICY "approved can update human config"
  ON public.whatsapp_human_config FOR UPDATE
  TO authenticated USING (public.is_approved(auth.uid())) WITH CHECK (public.is_approved(auth.uid()));

CREATE POLICY "approved can delete human config"
  ON public.whatsapp_human_config FOR DELETE
  TO authenticated USING (public.is_approved(auth.uid()));

CREATE UNIQUE INDEX IF NOT EXISTS whatsapp_human_config_active_unique
  ON public.whatsapp_human_config (active) WHERE active = true;

CREATE TRIGGER whatsapp_human_config_updated_at
  BEFORE UPDATE ON public.whatsapp_human_config
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();