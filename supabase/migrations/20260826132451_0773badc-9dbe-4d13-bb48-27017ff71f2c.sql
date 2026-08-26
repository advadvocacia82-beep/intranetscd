ALTER FUNCTION public.trg_doc_rotulo_norm() SECURITY INVOKER;
ALTER FUNCTION public.trg_doc_templates_versionar() SECURITY INVOKER;
REVOKE ALL ON FUNCTION public.trg_doc_rotulo_norm() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.trg_doc_templates_versionar() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.doc_rotulo_norm(text) FROM PUBLIC, anon;