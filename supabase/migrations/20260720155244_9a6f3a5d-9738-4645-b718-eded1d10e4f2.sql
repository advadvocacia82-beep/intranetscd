
ALTER TABLE public.fin_lancamentos
  ADD COLUMN IF NOT EXISTS valor_bruto numeric,
  ADD COLUMN IF NOT EXISTS honorarios_contratuais numeric,
  ADD COLUMN IF NOT EXISTS honorarios_sucumbenciais numeric,
  ADD COLUMN IF NOT EXISTS valor_liquido numeric,
  ADD COLUMN IF NOT EXISTS beneficiario text,
  ADD COLUMN IF NOT EXISTS ente_devedor text,
  ADD COLUMN IF NOT EXISTS banco text,
  ADD COLUMN IF NOT EXISTS numero_documento text,
  ADD COLUMN IF NOT EXISTS responsavel text,
  ADD COLUMN IF NOT EXISTS deleted_at timestamptz,
  ADD COLUMN IF NOT EXISTS deleted_by uuid;

CREATE INDEX IF NOT EXISTS idx_fin_lanc_tipo_recebimento_active
  ON public.fin_lancamentos (tipo_recebimento)
  WHERE deleted_at IS NULL AND tipo_recebimento IS NOT NULL;

-- Trigger de auditoria específico para Precatorio/RPV/Alvara (usa fin_audit_log)
CREATE OR REPLACE FUNCTION public.trg_fin_precat_rpv_alvara_audit()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_tipo text;
BEGIN
  v_tipo := COALESCE(NEW.tipo_recebimento::text, OLD.tipo_recebimento::text);
  IF v_tipo IS NULL OR v_tipo NOT IN ('PRECATORIO','RPV','ALVARA') THEN
    RETURN COALESCE(NEW, OLD);
  END IF;
  INSERT INTO public.fin_audit_log(user_id, acao, detalhes)
  VALUES (
    auth.uid(),
    CASE TG_OP WHEN 'INSERT' THEN 'precat_create'
               WHEN 'UPDATE' THEN 'precat_update'
               WHEN 'DELETE' THEN 'precat_delete' END,
    jsonb_build_object(
      'id', COALESCE(NEW.id, OLD.id),
      'tipo_recebimento', v_tipo,
      'old', CASE WHEN TG_OP <> 'INSERT' THEN to_jsonb(OLD) END,
      'new', CASE WHEN TG_OP <> 'DELETE' THEN to_jsonb(NEW) END
    )
  );
  RETURN COALESCE(NEW, OLD);
EXCEPTION WHEN OTHERS THEN
  RETURN COALESCE(NEW, OLD);
END $$;

DROP TRIGGER IF EXISTS trg_fin_precat_audit_ins ON public.fin_lancamentos;
DROP TRIGGER IF EXISTS trg_fin_precat_audit_upd ON public.fin_lancamentos;
CREATE TRIGGER trg_fin_precat_audit_ins
  AFTER INSERT ON public.fin_lancamentos
  FOR EACH ROW EXECUTE FUNCTION public.trg_fin_precat_rpv_alvara_audit();
CREATE TRIGGER trg_fin_precat_audit_upd
  AFTER UPDATE ON public.fin_lancamentos
  FOR EACH ROW EXECUTE FUNCTION public.trg_fin_precat_rpv_alvara_audit();
