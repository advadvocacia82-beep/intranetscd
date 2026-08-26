ALTER TABLE public.documentos_marcados
  ADD COLUMN IF NOT EXISTS cpf_cliente text,
  ADD COLUMN IF NOT EXISTS cpf_mascarado text;

ALTER TABLE public.documentos_marcados ALTER COLUMN numero_processo DROP NOT NULL;

DROP FUNCTION IF EXISTS public.verificar_documento_marcado(text);

CREATE OR REPLACE FUNCTION public.verificar_documento_marcado(p_codigo text)
RETURNS TABLE (
  encontrado boolean,
  iniciais_cliente text,
  cpf_mascarado text,
  data_marcacao date,
  hash_original text,
  intensidade text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT true, d.iniciais_cliente, d.cpf_mascarado, d.data_marcacao, d.hash_original, d.intensidade
  FROM public.documentos_marcados d
  WHERE d.codigo_verificacao = p_codigo
  LIMIT 1
$$;

GRANT EXECUTE ON FUNCTION public.verificar_documento_marcado(text) TO anon, authenticated;