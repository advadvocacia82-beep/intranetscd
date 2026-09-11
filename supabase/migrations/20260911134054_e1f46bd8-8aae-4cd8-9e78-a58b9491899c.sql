REVOKE ALL ON FUNCTION public.doc_templates_versionar_conteudo() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.doc_templates_versionar_conteudo() FROM anon;
REVOKE ALL ON FUNCTION public.doc_templates_versionar_conteudo() FROM authenticated;
GRANT EXECUTE ON FUNCTION public.doc_templates_versionar_conteudo() TO service_role;