CREATE OR REPLACE FUNCTION public.fin_lancamentos_prevent_parent_duplicate()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  -- Permitir múltiplos lançamentos legítimos para o mesmo cliente, data, valor ou descrição.
  -- A auditoria/consolidação continua responsável por identificar duplicidades reais sem bloquear o cadastro.
  RETURN NEW;
END;
$function$;