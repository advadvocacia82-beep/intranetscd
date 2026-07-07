
CREATE OR REPLACE FUNCTION public.trg_fin_lancamentos_log_delete()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  INSERT INTO public.fin_audit_log(user_id, acao, detalhes)
  VALUES (
    auth.uid(),
    'delete_lancamento',
    jsonb_build_object(
      'id', OLD.id,
      'tipo', OLD.tipo,
      'valor', OLD.valor,
      'status', OLD.status,
      'origem', OLD.origem,
      'cliente_nome', OLD.cliente_nome,
      'descricao', OLD.descricao,
      'data_vencimento', OLD.data_vencimento,
      'data_pagamento', OLD.data_pagamento,
      'asaas_charge_id', OLD.asaas_charge_id,
      'advbox_transaction_id', OLD.advbox_transaction_id,
      'motivo', current_setting('app.delete_reason', true)
    )
  );
  RETURN OLD;
EXCEPTION WHEN OTHERS THEN
  RETURN OLD;
END $$;

DROP TRIGGER IF EXISTS trg_fin_lancamentos_audit_delete ON public.fin_lancamentos;
CREATE TRIGGER trg_fin_lancamentos_audit_delete
BEFORE DELETE ON public.fin_lancamentos
FOR EACH ROW EXECUTE FUNCTION public.trg_fin_lancamentos_log_delete();
