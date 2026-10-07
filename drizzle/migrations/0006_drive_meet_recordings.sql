CREATE TABLE public.drive_meet_recordings (
  file_id text PRIMARY KEY,
  name text NOT NULL,
  mime_type text,
  size bigint,
  created_time timestamptz,
  modified_time timestamptz,
  web_view_link text,
  duration_millis bigint,
  folder_id text,
  synced_at timestamptz NOT NULL DEFAULT now(),
  removed boolean NOT NULL DEFAULT false
);
GRANT SELECT ON public.drive_meet_recordings TO authenticated;
GRANT ALL ON public.drive_meet_recordings TO service_role;
ALTER TABLE public.drive_meet_recordings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "aprovados leem gravacoes" ON public.drive_meet_recordings FOR SELECT TO authenticated USING (public.is_approved(auth.uid()));
CREATE INDEX drive_meet_recordings_mod_idx ON public.drive_meet_recordings (modified_time DESC);