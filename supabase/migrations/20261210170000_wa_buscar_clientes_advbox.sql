-- Busca de clientes do ADVBox (nome sem acento, CPF ou telefone) para abrir
-- conversa no WhatsApp mesmo que o cliente nunca tenha mandado mensagem.
-- Somente leitura; devolve apenas nome e telefone; exige conta aprovada.
CREATE OR REPLACE FUNCTION public.wa_buscar_clientes_advbox(p_termo text, p_limit integer DEFAULT 15)
RETURNS TABLE(advbox_id bigint, name text, phone text)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_termo text := btrim(coalesce(p_termo, ''));
  v_norm  text;
  v_dig   text;
BEGIN
  IF NOT public.is_approved(auth.uid()) THEN
    RAISE EXCEPTION 'sem permissao para buscar clientes';
  END IF;
  IF length(v_termo) < 2 THEN
    RETURN;
  END IF;

  v_norm := lower(public.unaccent(v_termo));
  v_dig  := regexp_replace(v_termo, '\D', '', 'g');

  RETURN QUERY
  SELECT c.advbox_id::bigint, c.name, c.phone
  FROM public.advbox_clients c
  WHERE coalesce(btrim(c.phone), '') <> ''
    AND (
      lower(public.unaccent(coalesce(c.name, ''))) LIKE '%' || v_norm || '%'
      OR (length(v_dig) >= 4 AND regexp_replace(c.phone, '\D', '', 'g') LIKE '%' || v_dig || '%')
      OR (length(v_dig) >= 6 AND coalesce(c.cpf_digits, '') LIKE '%' || v_dig || '%')
    )
  ORDER BY
    CASE WHEN lower(public.unaccent(coalesce(c.name, ''))) LIKE v_norm || '%' THEN 0 ELSE 1 END,
    c.name
  LIMIT least(greatest(coalesce(p_limit, 15), 1), 50);
END;
$$;

REVOKE EXECUTE ON FUNCTION public.wa_buscar_clientes_advbox(text, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.wa_buscar_clientes_advbox(text, integer) TO authenticated;
