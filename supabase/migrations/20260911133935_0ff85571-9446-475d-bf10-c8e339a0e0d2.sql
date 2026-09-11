REVOKE ALL ON FUNCTION public.doc_templates_versionar_conteudo() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.doc_templates_versionar_conteudo() TO service_role;