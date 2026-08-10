-- ============ 1. Configuração da pasta oficial ============
CREATE TABLE public.drive_office_settings (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  official_drive_folder_id text,
  official_drive_folder_name text NOT NULL DEFAULT 'ESCRITÓRIO SCD',
  updated_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.drive_office_settings TO authenticated;
GRANT ALL ON public.drive_office_settings TO service_role;

ALTER TABLE public.drive_office_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Approved users can read office settings"
ON public.drive_office_settings FOR SELECT TO authenticated
USING (public.is_approved(auth.uid()) OR public.has_role(auth.uid(), 'admin'));

CREATE TRIGGER trg_drive_office_settings_updated_at
BEFORE UPDATE ON public.drive_office_settings
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

INSERT INTO public.drive_office_settings (id, official_drive_folder_name)
VALUES (true, 'ESCRITÓRIO SCD')
ON CONFLICT (id) DO NOTHING;

-- ============ 2. Subpastas de categoria por cliente ============
CREATE TABLE public.drive_category_folders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_folder_id text NOT NULL,
  category text NOT NULL,
  drive_folder_id text NOT NULL,
  folder_name text NOT NULL,
  managed_by_ai boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (client_folder_id, category)
);

GRANT SELECT ON public.drive_category_folders TO authenticated;
GRANT ALL ON public.drive_category_folders TO service_role;

ALTER TABLE public.drive_category_folders ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Approved users can read category folders"
ON public.drive_category_folders FOR SELECT TO authenticated
USING (public.is_approved(auth.uid()) OR public.has_role(auth.uid(), 'admin'));

CREATE TRIGGER trg_drive_category_folders_updated_at
BEFORE UPDATE ON public.drive_category_folders
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ============ 3. Histórico de classificações/movimentações ============
CREATE TABLE public.drive_classification_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  action text NOT NULL DEFAULT 'ai_document_classification',
  file_id text NOT NULL,
  file_name text,
  mime_type text,
  document_type text,
  category text,
  confidence numeric,
  reason text,
  source_folder_id text,
  source_folder_name text,
  destination_folder_id text,
  destination_folder_name text,
  status text NOT NULL DEFAULT 'pending',
  moved boolean NOT NULL DEFAULT false,
  undone boolean NOT NULL DEFAULT false,
  performed_by text NOT NULL DEFAULT 'AI',
  user_id uuid,
  error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_drive_class_log_file ON public.drive_classification_log (file_id);
CREATE INDEX idx_drive_class_log_created ON public.drive_classification_log (created_at DESC);

GRANT SELECT, INSERT, UPDATE ON public.drive_classification_log TO authenticated;
GRANT ALL ON public.drive_classification_log TO service_role;

ALTER TABLE public.drive_classification_log ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Approved users can read classification log"
ON public.drive_classification_log FOR SELECT TO authenticated
USING (public.is_approved(auth.uid()) OR public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Approved users can insert classification log"
ON public.drive_classification_log FOR INSERT TO authenticated
WITH CHECK (public.is_approved(auth.uid()) OR public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Approved users can update classification log"
ON public.drive_classification_log FOR UPDATE TO authenticated
USING (public.is_approved(auth.uid()) OR public.has_role(auth.uid(), 'admin'));

CREATE TRIGGER trg_drive_classification_log_updated_at
BEFORE UPDATE ON public.drive_classification_log
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();