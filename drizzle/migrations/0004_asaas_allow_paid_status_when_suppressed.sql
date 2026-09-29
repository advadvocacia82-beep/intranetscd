CREATE OR REPLACE FUNCTION public.asaas_charges_block_suppressed()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.asaas_id IS NOT NULL AND public.fin_is_suppressed('asaas', NEW.asaas_id) THEN
    -- Pagamento real nunca pode ser bloqueado: a cobrança existente registra a baixa.
    IF TG_OP = 'UPDATE' AND NEW.status IN ('RECEIVED','CONFIRMED','RECEIVED_IN_CASH') THEN
      RETURN NEW;
    END IF;
    RETURN NULL;
  END IF;
  RETURN NEW;
END;
$function$;