-- 1) Corrigir guarda de etapa: a origem "manual" passa a ser reconhecida sempre
--    que o UPDATE informar explicitamente stage_change_source = 'manual'.
CREATE OR REPLACE FUNCTION public.trg_crm_leads_stage_guard()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_source text;
  v_exists boolean;
BEGIN
  IF NEW.etapa IS NOT DISTINCT FROM OLD.etapa THEN
    RETURN NEW;
  END IF;

  IF lower(COALESCE(NEW.stage_change_source, '')) = 'manual' THEN
    v_source := 'manual';
  ELSIF NEW.stage_change_source IS DISTINCT FROM OLD.stage_change_source
        AND NEW.stage_change_source IS NOT NULL THEN
    v_source := NEW.stage_change_source;
  ELSE
    v_source := 'automation';
  END IF;

  SELECT EXISTS (SELECT 1 FROM public.crm_pipeline_stages WHERE slug = NEW.etapa)
    INTO v_exists;

  IF NOT v_exists THEN
    IF v_source = 'manual' THEN
      RAISE EXCEPTION 'Etapa "%" não existe no funil', NEW.etapa;
    END IF;
    NEW.etapa := OLD.etapa;
    NEW.stage_change_source := OLD.stage_change_source;
    RETURN NEW;
  END IF;

  IF v_source <> 'manual' AND COALESCE(OLD.manual_stage_override, false) THEN
    NEW.etapa := OLD.etapa;
    NEW.stage_change_source := OLD.stage_change_source;
    NEW.stage_updated_at := OLD.stage_updated_at;
    NEW.stage_updated_by := OLD.stage_updated_by;
    RETURN NEW;
  END IF;

  NEW.stage_change_source := v_source;
  NEW.stage_updated_at := now();
  NEW.manual_stage_override := (v_source = 'manual') OR COALESCE(OLD.manual_stage_override, false);
  IF v_source = 'manual' THEN
    NEW.stage_updated_by := COALESCE(NEW.stage_updated_by, auth.uid());
    NEW.manual_override_at := now();
  END IF;
  RETURN NEW;
END;
$$;

-- 2) Lista de leads excluídos definitivamente (impede recriação por sincronização)
CREATE TABLE IF NOT EXISTS public.crm_lead_exclusions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  telefone text,
  whatsapp_conversation_id uuid,
  lead_id uuid,
  nome text,
  deleted_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS crm_lead_exclusions_tel_uk
  ON public.crm_lead_exclusions (telefone) WHERE telefone IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS crm_lead_exclusions_conv_uk
  ON public.crm_lead_exclusions (whatsapp_conversation_id) WHERE whatsapp_conversation_id IS NOT NULL;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.crm_lead_exclusions TO authenticated;
GRANT ALL ON public.crm_lead_exclusions TO service_role;
ALTER TABLE public.crm_lead_exclusions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Approved users manage lead exclusions" ON public.crm_lead_exclusions;
CREATE POLICY "Approved users manage lead exclusions"
ON public.crm_lead_exclusions FOR ALL TO authenticated
USING (public.is_approved(auth.uid()))
WITH CHECK (public.is_approved(auth.uid()));

-- registra exclusão
CREATE OR REPLACE FUNCTION public.trg_crm_leads_register_exclusion()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.crm_lead_exclusions (telefone, whatsapp_conversation_id, lead_id, nome, deleted_by)
  VALUES (NULLIF(regexp_replace(COALESCE(OLD.telefone, ''), '\D', '', 'g'), ''),
          OLD.whatsapp_conversation_id, OLD.id, OLD.nome, auth.uid())
  ON CONFLICT DO NOTHING;
  RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS crm_leads_register_exclusion ON public.crm_leads;
CREATE TRIGGER crm_leads_register_exclusion
AFTER DELETE ON public.crm_leads
FOR EACH ROW EXECUTE FUNCTION public.trg_crm_leads_register_exclusion();

-- bloqueia recriação automática de lead excluído
CREATE OR REPLACE FUNCTION public.trg_crm_leads_block_excluded()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tel text := NULLIF(regexp_replace(COALESCE(NEW.telefone, ''), '\D', '', 'g'), '');
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.crm_lead_exclusions e
    WHERE (v_tel IS NOT NULL AND e.telefone = v_tel)
       OR (NEW.whatsapp_conversation_id IS NOT NULL
           AND e.whatsapp_conversation_id = NEW.whatsapp_conversation_id)
  ) THEN
    RETURN NULL; -- sincronização não recria lead excluído manualmente
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS crm_leads_block_excluded ON public.crm_leads;
CREATE TRIGGER crm_leads_block_excluded
BEFORE INSERT ON public.crm_leads
FOR EACH ROW EXECUTE FUNCTION public.trg_crm_leads_block_excluded();