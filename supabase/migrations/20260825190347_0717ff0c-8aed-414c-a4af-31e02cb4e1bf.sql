REVOKE ALL ON FUNCTION public.precat_consolidar_duplicidades_cnj(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.precat_consolidar_duplicidades_cnj(uuid) FROM anon;
REVOKE ALL ON FUNCTION public.precat_consolidar_duplicidades_cnj(uuid) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.precat_consolidar_duplicidades_cnj(uuid) TO service_role;