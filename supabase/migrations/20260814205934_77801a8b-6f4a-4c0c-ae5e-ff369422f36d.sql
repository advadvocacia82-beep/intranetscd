-- 1) Tabela de etapas dinâmicas
CREATE TABLE IF NOT EXISTS public.crm_pipeline_stages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text NOT NULL UNIQUE,
  color text NOT NULL DEFAULT '#3b82f6',
  emoji text,
  position integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.crm_pipeline_stages TO authenticated;
GRANT ALL ON public.crm_pipeline_stages TO service_role;
ALTER TABLE public.crm_pipeline_stages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "stages_select_approved" ON public.crm_pipeline_stages;
CREATE POLICY "stages_select_approved" ON public.crm_pipeline_stages
  FOR SELECT TO authenticated USING (public.is_approved(auth.uid()));

DROP POLICY IF EXISTS "stages_manage_admin" ON public.crm_pipeline_stages;
CREATE POLICY "stages_manage_admin" ON public.crm_pipeline_stages
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

DROP TRIGGER IF EXISTS update_crm_pipeline_stages_updated_at ON public.crm_pipeline_stages;
CREATE TRIGGER update_crm_pipeline_stages_updated_at
  BEFORE UPDATE ON public.crm_pipeline_stages
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

INSERT INTO public.crm_pipeline_stages (name, slug, color, emoji, position) VALUES
  ('Novo Lead','novo_lead','#facc15','🟡',1),
  ('Primeiro Contato','primeiro_contato','#fb923c','🟠',2),
  ('Em Qualificação','em_qualificacao','#ea580c','🟠',3),
  ('Qualificado','qualificado','#3b82f6','🔵',4),
  ('Encaminhado p/ Humano','encaminhado_humano','#a855f7','🟣',5),
  ('Em Atendimento','em_atendimento','#22c55e','🟢',6),
  ('Agendamento Marcado','agendamento_marcado','#38bdf8','📅',7),
  ('Proposta Enviada','proposta_enviada','#f59e0b','🧾',8),
  ('Cliente Fechado','cliente_fechado','#059669','🟢',9),
  ('Perdido / Sem Resposta','perdido','#52525b','⚫',10)
ON CONFLICT (slug) DO NOTHING;

-- 2) Colunas de rastreio no lead
ALTER TABLE public.crm_leads
  ADD COLUMN IF NOT EXISTS stage_updated_at timestamptz,
  ADD COLUMN IF NOT EXISTS stage_updated_by uuid,
  ADD COLUMN IF NOT EXISTS stage_change_source text NOT NULL DEFAULT 'automation',
  ADD COLUMN IF NOT EXISTS manual_stage_override boolean NOT NULL DEFAULT false;

UPDATE public.crm_leads
  SET manual_stage_override = true,
      stage_change_source = 'manual',
      stage_updated_at = manual_override_at
  WHERE manual_override_at IS NOT NULL AND manual_stage_override = false;

-- etapas agora são dinâmicas: remove o CHECK fixo
ALTER TABLE public.crm_leads DROP CONSTRAINT IF EXISTS crm_leads_etapa_check;

-- 3) Histórico de movimentações
CREATE TABLE IF NOT EXISTS public.crm_lead_stage_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id uuid NOT NULL REFERENCES public.crm_leads(id) ON DELETE CASCADE,
  from_stage text,
  to_stage text,
  source text NOT NULL DEFAULT 'automation',
  changed_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS crm_lead_stage_history_lead_idx
  ON public.crm_lead_stage_history(lead_id, created_at DESC);

GRANT SELECT, INSERT ON public.crm_lead_stage_history TO authenticated;
GRANT ALL ON public.crm_lead_stage_history TO service_role;
ALTER TABLE public.crm_lead_stage_history ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "stage_history_select" ON public.crm_lead_stage_history;
CREATE POLICY "stage_history_select" ON public.crm_lead_stage_history
  FOR SELECT TO authenticated USING (public.is_approved(auth.uid()));

DROP POLICY IF EXISTS "stage_history_insert" ON public.crm_lead_stage_history;
CREATE POLICY "stage_history_insert" ON public.crm_lead_stage_history
  FOR INSERT TO authenticated WITH CHECK (public.is_approved(auth.uid()));

-- 4) Guarda: movimentação manual tem prioridade sobre automações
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

  -- origem: só é considerada explícita quando o UPDATE muda stage_change_source
  IF NEW.stage_change_source IS DISTINCT FROM OLD.stage_change_source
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

  IF v_source <> 'manual' AND OLD.manual_stage_override THEN
    -- automação/IA não pode desfazer movimentação manual
    NEW.etapa := OLD.etapa;
    NEW.stage_change_source := OLD.stage_change_source;
    NEW.stage_updated_at := OLD.stage_updated_at;
    NEW.stage_updated_by := OLD.stage_updated_by;
    RETURN NEW;
  END IF;

  NEW.stage_change_source := v_source;
  NEW.stage_updated_at := now();
  NEW.manual_stage_override := (v_source = 'manual');
  IF v_source = 'manual' THEN
    NEW.stage_updated_by := COALESCE(NEW.stage_updated_by, auth.uid());
    NEW.manual_override_at := now();
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS crm_leads_stage_guard ON public.crm_leads;
CREATE TRIGGER crm_leads_stage_guard
  BEFORE UPDATE ON public.crm_leads
  FOR EACH ROW EXECUTE FUNCTION public.trg_crm_leads_stage_guard();

CREATE OR REPLACE FUNCTION public.trg_crm_leads_stage_history()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.etapa IS DISTINCT FROM OLD.etapa THEN
    INSERT INTO public.crm_lead_stage_history (lead_id, from_stage, to_stage, source, changed_by)
    VALUES (NEW.id, OLD.etapa, NEW.etapa, COALESCE(NEW.stage_change_source, 'automation'),
            COALESCE(NEW.stage_updated_by, auth.uid()));
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS crm_leads_stage_history ON public.crm_leads;
CREATE TRIGGER crm_leads_stage_history
  AFTER UPDATE ON public.crm_leads
  FOR EACH ROW EXECUTE FUNCTION public.trg_crm_leads_stage_history();