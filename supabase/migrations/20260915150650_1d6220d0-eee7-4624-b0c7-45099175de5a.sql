CREATE TABLE IF NOT EXISTS public.drive_folder_audit (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  client_id bigint,
  folder_id text NOT NULL,
  folder_name text NOT NULL,
  parent_folder_id text,
  kind text NOT NULL CHECK (kind IN ('cliente','subpasta')),
  source text NOT NULL CHECK (source IN ('manual','automatico','ia','reparo')),
  created_by uuid,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

GRANT SELECT ON public.drive_folder_audit TO authenticated;
GRANT ALL ON public.drive_folder_audit TO service_role;

ALTER TABLE public.drive_folder_audit ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Aprovados podem ver o historico de pastas" ON public.drive_folder_audit;
CREATE POLICY "Aprovados podem ver o historico de pastas"
ON public.drive_folder_audit FOR SELECT TO authenticated
USING (public.is_approved(auth.uid()));

CREATE INDEX IF NOT EXISTS drive_folder_audit_client_idx ON public.drive_folder_audit (client_id);
CREATE INDEX IF NOT EXISTS drive_folder_audit_folder_idx ON public.drive_folder_audit (folder_id);
CREATE INDEX IF NOT EXISTS drive_folder_audit_created_idx ON public.drive_folder_audit (created_at DESC);