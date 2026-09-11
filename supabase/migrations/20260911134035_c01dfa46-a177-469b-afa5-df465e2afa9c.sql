CREATE OR REPLACE FUNCTION public.doc_templates_versionar_conteudo()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'UPDATE'
     AND COALESCE(NEW.conteudo, '') <> COALESCE(OLD.conteudo, '')
     AND COALESCE(OLD.conteudo, '') <> '' THEN
    INSERT INTO public.doc_template_versoes (template_id, conteudo, autor_id, versao, nome)
    VALUES (
      OLD.id,
      OLD.conteudo,
      auth.uid(),
      COALESCE((SELECT max(versao) + 1 FROM public.doc_template_versoes WHERE template_id = OLD.id), 1),
      OLD.nome
    );
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.doc_templates_versionar_conteudo() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.doc_templates_versionar_conteudo() TO service_role;