
-- Tabela de templates de mensagem de aniversário
CREATE TABLE public.birthday_message_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  message TEXT NOT NULL,
  video_url TEXT,
  is_default BOOLEAN DEFAULT false,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE public.birthday_message_templates ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can manage templates"
  ON public.birthday_message_templates FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- Bucket para vídeos de aniversário
INSERT INTO storage.buckets (id, name, public) VALUES ('birthday-videos', 'birthday-videos', true);

CREATE POLICY "Authenticated users can upload birthday videos"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'birthday-videos');

CREATE POLICY "Anyone can view birthday videos"
  ON storage.objects FOR SELECT TO public
  USING (bucket_id = 'birthday-videos');

CREATE POLICY "Authenticated users can delete birthday videos"
  ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'birthday-videos');

CREATE POLICY "Authenticated users can update birthday videos"
  ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'birthday-videos');
