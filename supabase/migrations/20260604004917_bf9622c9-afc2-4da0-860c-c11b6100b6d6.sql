
-- Add new columns to existing agents table
ALTER TABLE public.whatsapp_ai_agents_pack
  ADD COLUMN IF NOT EXISTS icon_name text NULL,
  ADD COLUMN IF NOT EXISTS is_public boolean NOT NULL DEFAULT false;

-- Create training docs table
CREATE TABLE IF NOT EXISTS public.whatsapp_ai_agent_training_docs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_pack_id uuid NOT NULL REFERENCES public.whatsapp_ai_agents_pack(id) ON DELETE CASCADE,
  file_name text NOT NULL,
  file_path text NOT NULL,
  file_size bigint,
  mime_type text,
  is_primary boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_wa_agent_training_docs_agent
  ON public.whatsapp_ai_agent_training_docs(agent_pack_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.whatsapp_ai_agent_training_docs TO authenticated;
GRANT ALL ON public.whatsapp_ai_agent_training_docs TO service_role;

ALTER TABLE public.whatsapp_ai_agent_training_docs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "approved users can view agent training docs"
  ON public.whatsapp_ai_agent_training_docs FOR SELECT
  TO authenticated
  USING (public.is_approved(auth.uid()));

CREATE POLICY "admins can insert agent training docs"
  ON public.whatsapp_ai_agent_training_docs FOR INSERT
  TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "admins can update agent training docs"
  ON public.whatsapp_ai_agent_training_docs FOR UPDATE
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "admins can delete agent training docs"
  ON public.whatsapp_ai_agent_training_docs FOR DELETE
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

-- Storage policies for whatsapp-agent-training-docs bucket (bucket created via tool)
CREATE POLICY "wa agent docs: approved can read"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (bucket_id = 'whatsapp-agent-training-docs' AND public.is_approved(auth.uid()));

CREATE POLICY "wa agent docs: admins can insert"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'whatsapp-agent-training-docs' AND public.has_role(auth.uid(), 'admin'));

CREATE POLICY "wa agent docs: admins can update"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (bucket_id = 'whatsapp-agent-training-docs' AND public.has_role(auth.uid(), 'admin'));

CREATE POLICY "wa agent docs: admins can delete"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (bucket_id = 'whatsapp-agent-training-docs' AND public.has_role(auth.uid(), 'admin'));
