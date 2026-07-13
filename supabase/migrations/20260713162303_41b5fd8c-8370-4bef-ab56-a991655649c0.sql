
CREATE OR REPLACE FUNCTION public.fin_lancamentos_prevent_parent_duplicate()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  soma NUMERIC;
  qty  INT;
BEGIN
  IF NEW.descricao IS NULL OR NEW.descricao ~* 'Parcela\s*\d+\s*de\s*\d+' THEN
    RETURN NEW;
  END IF;
  IF NEW.cliente_nome IS NULL OR NEW.data_vencimento IS NULL OR NEW.valor IS NULL THEN
    RETURN NEW;
  END IF;
  IF NEW.status IS DISTINCT FROM 'pendente' THEN
    RETURN NEW;
  END IF;
  IF NEW.asaas_charge_id IS NOT NULL THEN
    RETURN NEW;
  END IF;

  SELECT COALESCE(SUM(valor),0), COUNT(*)
    INTO soma, qty
  FROM public.fin_lancamentos
  WHERE cliente_nome = NEW.cliente_nome
    AND data_vencimento >= NEW.data_vencimento
    AND descricao ~* 'Parcela\s*\d+\s*de\s*\d+'
    AND status = 'pendente';

  IF qty >= 2 AND ABS(soma - NEW.valor) < 0.05 THEN
    RAISE NOTICE 'fin_lancamentos: pai duplicado bloqueado (cliente=%, valor=%)', NEW.cliente_nome, NEW.valor;
    RETURN NULL;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_fin_prevent_parent_duplicate ON public.fin_lancamentos;
CREATE TRIGGER trg_fin_prevent_parent_duplicate
BEFORE INSERT ON public.fin_lancamentos
FOR EACH ROW
EXECUTE FUNCTION public.fin_lancamentos_prevent_parent_duplicate();
