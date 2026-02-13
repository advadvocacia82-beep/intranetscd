
-- Galeria de Eventos
CREATE TABLE public.eventos_galeria (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  titulo text NOT NULL,
  descricao text,
  data_evento date NOT NULL DEFAULT CURRENT_DATE,
  capa_url text,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.eventos_galeria ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Auth users can view eventos" ON public.eventos_galeria FOR SELECT USING (auth.uid() IS NOT NULL);
CREATE POLICY "Staff can insert eventos" ON public.eventos_galeria FOR INSERT WITH CHECK (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'advogado'::app_role) OR has_role(auth.uid(), 'administrativo'::app_role));
CREATE POLICY "Staff can update eventos" ON public.eventos_galeria FOR UPDATE USING (has_role(auth.uid(), 'admin'::app_role) OR created_by = auth.uid());
CREATE POLICY "Admins can delete eventos" ON public.eventos_galeria FOR DELETE USING (has_role(auth.uid(), 'admin'::app_role));

-- Mídias dos eventos
CREATE TABLE public.evento_midias (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  evento_id uuid NOT NULL REFERENCES public.eventos_galeria(id) ON DELETE CASCADE,
  file_url text NOT NULL,
  file_name text NOT NULL,
  file_type text,
  file_size bigint,
  uploaded_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.evento_midias ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Auth users can view evento_midias" ON public.evento_midias FOR SELECT USING (auth.uid() IS NOT NULL);
CREATE POLICY "Staff can insert evento_midias" ON public.evento_midias FOR INSERT WITH CHECK (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'advogado'::app_role) OR has_role(auth.uid(), 'administrativo'::app_role));
CREATE POLICY "Admins can delete evento_midias" ON public.evento_midias FOR DELETE USING (has_role(auth.uid(), 'admin'::app_role));

-- Agenda / Calendário
CREATE TABLE public.agenda_eventos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  titulo text NOT NULL,
  descricao text,
  data_inicio timestamptz NOT NULL,
  data_fim timestamptz,
  local text,
  lembrete text DEFAULT '30min',
  cor text DEFAULT '#3b82f6',
  participantes uuid[] DEFAULT '{}',
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.agenda_eventos ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Auth users can view agenda" ON public.agenda_eventos FOR SELECT USING (auth.uid() IS NOT NULL);
CREATE POLICY "Auth users can insert agenda" ON public.agenda_eventos FOR INSERT WITH CHECK (auth.uid() IS NOT NULL);
CREATE POLICY "Creators and admins can update agenda" ON public.agenda_eventos FOR UPDATE USING (has_role(auth.uid(), 'admin'::app_role) OR created_by = auth.uid());
CREATE POLICY "Creators and admins can delete agenda" ON public.agenda_eventos FOR DELETE USING (has_role(auth.uid(), 'admin'::app_role) OR created_by = auth.uid());

-- Storage bucket for event media
INSERT INTO storage.buckets (id, name, public) VALUES ('eventos', 'eventos', true);

CREATE POLICY "Auth users can view event files" ON storage.objects FOR SELECT USING (bucket_id = 'eventos');
CREATE POLICY "Staff can upload event files" ON storage.objects FOR INSERT WITH CHECK (bucket_id = 'eventos' AND auth.uid() IS NOT NULL);
CREATE POLICY "Admins can delete event files" ON storage.objects FOR DELETE USING (bucket_id = 'eventos' AND (select has_role(auth.uid(), 'admin'::app_role)));

-- Triggers for updated_at
CREATE TRIGGER update_eventos_galeria_updated_at BEFORE UPDATE ON public.eventos_galeria FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER update_agenda_eventos_updated_at BEFORE UPDATE ON public.agenda_eventos FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
