CREATE TABLE IF NOT EXISTS public.voice_reply_settings (
  id smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  enabled boolean NOT NULL DEFAULT false,
  voice_id text,
  voice_name text NOT NULL DEFAULT 'Sueli',
  whatsapp_mode text NOT NULL DEFAULT 'texto' CHECK (whatsapp_mode IN ('texto','audio','ambos')),
  portal_enabled boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid
);
INSERT INTO public.voice_reply_settings (id) VALUES (1) ON CONFLICT DO NOTHING;
ALTER TABLE public.voice_reply_settings ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.voice_reply_settings TO authenticated;
GRANT UPDATE ON public.voice_reply_settings TO authenticated;
GRANT ALL ON public.voice_reply_settings TO service_role;
CREATE POLICY "voice settings readable by signed-in" ON public.voice_reply_settings FOR SELECT TO authenticated USING (true);
CREATE POLICY "voice settings admin update" ON public.voice_reply_settings FOR UPDATE TO authenticated USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));