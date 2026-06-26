
ALTER TABLE public.whatsapp_ai_agents_pack
  ADD COLUMN IF NOT EXISTS versao_prompt integer NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS direcionamento text NOT NULL DEFAULT 'humano'
    CHECK (direcionamento IN ('humano','crm','agenda','encerramento'));

CREATE TABLE IF NOT EXISTS public.whatsapp_ai_agents_pack_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_id uuid NOT NULL REFERENCES public.whatsapp_ai_agents_pack(id) ON DELETE CASCADE,
  versao integer NOT NULL,
  system_prompt text NOT NULL,
  modelo text NOT NULL,
  temperatura numeric(3,2) NOT NULL,
  changed_by uuid,
  change_note text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_pack_versions_agent ON public.whatsapp_ai_agents_pack_versions(agent_id, versao DESC);

GRANT SELECT, INSERT ON public.whatsapp_ai_agents_pack_versions TO authenticated;
GRANT ALL ON public.whatsapp_ai_agents_pack_versions TO service_role;
ALTER TABLE public.whatsapp_ai_agents_pack_versions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "approved read versions" ON public.whatsapp_ai_agents_pack_versions;
CREATE POLICY "approved read versions"
  ON public.whatsapp_ai_agents_pack_versions FOR SELECT
  TO authenticated USING (public.is_approved(auth.uid()));

DROP POLICY IF EXISTS "approved insert versions" ON public.whatsapp_ai_agents_pack_versions;
CREATE POLICY "approved insert versions"
  ON public.whatsapp_ai_agents_pack_versions FOR INSERT
  TO authenticated WITH CHECK (public.is_approved(auth.uid()));

DROP POLICY IF EXISTS "admin delete versions" ON public.whatsapp_ai_agents_pack_versions;
CREATE POLICY "admin delete versions"
  ON public.whatsapp_ai_agents_pack_versions FOR DELETE
  TO authenticated USING (public.has_role(auth.uid(),'admin'));

CREATE OR REPLACE FUNCTION public.trg_agents_pack_version()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE next_v integer;
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.whatsapp_ai_agents_pack_versions(agent_id, versao, system_prompt, modelo, temperatura, changed_by, change_note)
    VALUES (NEW.id, 1, NEW.system_prompt, NEW.modelo, NEW.temperatura, auth.uid(), 'criação');
    RETURN NEW;
  END IF;
  IF NEW.system_prompt IS DISTINCT FROM OLD.system_prompt
     OR NEW.modelo IS DISTINCT FROM OLD.modelo
     OR NEW.temperatura IS DISTINCT FROM OLD.temperatura THEN
    next_v := COALESCE(OLD.versao_prompt, 1) + 1;
    NEW.versao_prompt := next_v;
    INSERT INTO public.whatsapp_ai_agents_pack_versions(agent_id, versao, system_prompt, modelo, temperatura, changed_by, change_note)
    VALUES (NEW.id, next_v, NEW.system_prompt, NEW.modelo, NEW.temperatura, auth.uid(), NULL);
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_agents_pack_version_ins ON public.whatsapp_ai_agents_pack;
CREATE TRIGGER trg_agents_pack_version_ins
  AFTER INSERT ON public.whatsapp_ai_agents_pack
  FOR EACH ROW EXECUTE FUNCTION public.trg_agents_pack_version();

DROP TRIGGER IF EXISTS trg_agents_pack_version_upd ON public.whatsapp_ai_agents_pack;
CREATE TRIGGER trg_agents_pack_version_upd
  BEFORE UPDATE ON public.whatsapp_ai_agents_pack
  FOR EACH ROW EXECUTE FUNCTION public.trg_agents_pack_version();
