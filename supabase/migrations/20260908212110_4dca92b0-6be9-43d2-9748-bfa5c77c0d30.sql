REVOKE EXECUTE ON FUNCTION public.docai_buscar_clientes(text, integer) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.docai_definir_pasta_cliente(bigint, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.docai_buscar_clientes(text, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.docai_definir_pasta_cliente(bigint, text, text, text) TO authenticated;