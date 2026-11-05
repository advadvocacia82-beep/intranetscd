CREATE FUNCTION public.mcp_financial_report(p_from date,p_to date) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=public AS $$
DECLARE v_result jsonb;
BEGIN
 IF NOT is_approved(auth.uid()) OR NOT has_financial_access(auth.uid()) OR p_from>p_to THEN RAISE EXCEPTION 'Permission denied or invalid period'; END IF;
 SELECT jsonb_build_object('source','Intranet local','period_basis','data_vencimento','from',p_from,'to',p_to,'timezone','America/Fortaleza','rows',count(*),'receitas',coalesce(sum(valor) FILTER(WHERE tipo='receita'),0),'despesas',coalesce(sum(valor) FILTER(WHERE tipo='despesa'),0),'receitas_recebidas',coalesce(sum(valor) FILTER(WHERE tipo='receita' AND status IN ('recebido','pago')),0),'despesas_pagas',coalesce(sum(valor) FILTER(WHERE tipo='despesa' AND status IN ('recebido','pago')),0),'receitas_pendentes',coalesce(sum(valor) FILTER(WHERE tipo='receita' AND status NOT IN ('recebido','pago','cancelado')),0),'ultima_atualizacao',max(updated_at)) INTO v_result FROM fin_lancamentos WHERE deleted_at IS NULL AND data_vencimento BETWEEN p_from AND p_to;
 RETURN v_result;
END $$;
REVOKE ALL ON FUNCTION public.mcp_financial_report(date,date) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.mcp_financial_report(date,date) TO authenticated;