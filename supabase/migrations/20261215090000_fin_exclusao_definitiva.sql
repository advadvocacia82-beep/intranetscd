-- Exclusão definitiva de lançamentos vindos do ADVBox.
--
-- Problema: algumas telas apagavam o lançamento fisicamente (ou marcavam como excluído sem
-- informar o número do ADVBox). Como a transação continua existindo no ADVBox, a sincronização
-- seguinte gravava tudo de novo e o lançamento "voltava".
--
-- Regra: SEMPRE que um lançamento sai da intranet (apagado ou marcado como excluído), o banco
-- registra em fin_sync_exclusions o número ADVBox dele. Assim a regra vale para qualquer tela,
-- presente ou futura, sem depender do navegador. (As transações ADVBox "escondidas" atrás de um
-- lançamento só são bloqueadas quando a exclusão é feita por uma pessoa — ver useLancamentoActions.)

CREATE OR REPLACE FUNCTION public.fin_lancamentos_registrar_exclusao()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_motivo text;
  v_quem uuid;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    v_motivo := COALESCE(NEW.deleted_reason, 'excluido_na_intranet');
    v_quem := COALESCE(NEW.deleted_by, auth.uid());
  ELSE
    -- linha já marcada como excluída foi registrada no momento da marcação
    IF OLD.deleted_at IS NOT NULL THEN
      RETURN OLD;
    END IF;
    v_motivo := 'apagado_na_intranet';
    v_quem := auth.uid();
  END IF;

  INSERT INTO public.fin_sync_exclusions
    (source, external_id, reason, cliente_nome, valor, data_referencia, lancamento_id, deleted_by)
  SELECT 'advbox', OLD.advbox_transaction_id::text, v_motivo, OLD.cliente_nome, OLD.valor,
         COALESCE(OLD.data_pagamento, OLD.data_vencimento), OLD.id, v_quem
   WHERE OLD.advbox_transaction_id IS NOT NULL AND OLD.advbox_transaction_id::text <> ''
  ON CONFLICT (source, external_id) DO NOTHING;

  IF TG_OP = 'UPDATE' THEN
    RETURN NEW;
  END IF;
  RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS trg_fin_lancamentos_registrar_exclusao_del ON public.fin_lancamentos;
CREATE TRIGGER trg_fin_lancamentos_registrar_exclusao_del
  BEFORE DELETE ON public.fin_lancamentos
  FOR EACH ROW EXECUTE FUNCTION public.fin_lancamentos_registrar_exclusao();

DROP TRIGGER IF EXISTS trg_fin_lancamentos_registrar_exclusao_upd ON public.fin_lancamentos;
CREATE TRIGGER trg_fin_lancamentos_registrar_exclusao_upd
  AFTER UPDATE OF deleted_at ON public.fin_lancamentos
  FOR EACH ROW
  WHEN (OLD.deleted_at IS NULL AND NEW.deleted_at IS NOT NULL)
  EXECUTE FUNCTION public.fin_lancamentos_registrar_exclusao();

-- Lançamentos que JÁ estão marcados como excluídos mas ficaram sem registro (exclusões antigas
-- feitas pela Visão por Cliente): registra agora, para não voltarem.
INSERT INTO public.fin_sync_exclusions
  (source, external_id, reason, cliente_nome, valor, data_referencia, lancamento_id, deleted_by, deleted_at)
SELECT 'advbox', l.advbox_transaction_id::text, COALESCE(l.deleted_reason, 'excluido_na_intranet'), l.cliente_nome,
       l.valor, COALESCE(l.data_pagamento, l.data_vencimento), l.id, l.deleted_by, l.deleted_at
  FROM public.fin_lancamentos l
 WHERE l.deleted_at IS NOT NULL
   AND l.advbox_transaction_id IS NOT NULL AND l.advbox_transaction_id::text <> ''
ON CONFLICT (source, external_id) DO NOTHING;
