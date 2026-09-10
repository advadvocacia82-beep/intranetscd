REVOKE EXECUTE ON FUNCTION public.precat_buscar_clientes(text, integer) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.precat_buscar_clientes(text, integer) FROM anon;
GRANT EXECUTE ON FUNCTION public.precat_buscar_clientes(text, integer) TO authenticated;