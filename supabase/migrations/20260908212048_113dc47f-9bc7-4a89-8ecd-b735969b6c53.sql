CREATE OR REPLACE FUNCTION public.docai_buscar_clientes(p_termo text, p_limit integer DEFAULT 25)
RETURNS TABLE(
  client_id bigint,
  nome text,
  cpf text,
  cidade text,
  processo text,
  folder_id text,
  folder_name text,
  homonimos integer
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH t AS (
    SELECT upper(public.unaccent(coalesce(p_termo, ''))) AS txt,
           regexp_replace(coalesce(p_termo, ''), '\D', '', 'g') AS dig
  ),
  base AS (
    SELECT c.advbox_id,
           c.name,
           nullif(coalesce(nullif(c.cpf_digits, ''), regexp_replace(coalesce(c.document, ''), '\D', '', 'g')), '') AS doc,
           nullif(c.raw->>'city', '') AS cidade
    FROM public.advbox_clients c, t
    WHERE public.is_approved(auth.uid())
      AND length(t.txt) >= 2
      AND (
        upper(public.unaccent(coalesce(c.name, ''))) LIKE '%' || t.txt || '%'
        OR (length(t.dig) >= 3 AND regexp_replace(coalesce(c.document, ''), '\D', '', 'g') LIKE '%' || t.dig || '%')
        OR (length(t.dig) >= 3 AND coalesce(c.cpf_digits, '') LIKE '%' || t.dig || '%')
        OR (length(t.dig) >= 4 AND EXISTS (
              SELECT 1 FROM public.advbox_lawsuits l
              WHERE l.customer_id = c.advbox_id
                AND regexp_replace(coalesce(l.number, ''), '\D', '', 'g') LIKE '%' || t.dig || '%'
           ))
        OR EXISTS (
              SELECT 1 FROM public.advbox_lawsuits l
              WHERE l.customer_id = c.advbox_id
                AND upper(public.unaccent(coalesce(l.number, ''))) LIKE '%' || t.txt || '%'
           )
      )
  )
  SELECT b.advbox_id,
         b.name,
         b.doc,
         b.cidade,
         (SELECT l.number FROM public.advbox_lawsuits l
           WHERE l.customer_id = b.advbox_id AND coalesce(l.number, '') <> ''
           ORDER BY l.updated_at DESC NULLS LAST LIMIT 1),
         f.folder_id,
         f.folder_name,
         (count(*) OVER (PARTITION BY upper(public.unaccent(b.name))))::int
  FROM base b
  LEFT JOIN public.docai_client_folders f ON f.client_id = b.advbox_id
  ORDER BY (upper(public.unaccent(b.name)) LIKE (SELECT txt FROM t) || '%') DESC, b.name
  LIMIT greatest(1, least(coalesce(p_limit, 25), 50));
$$;

GRANT EXECUTE ON FUNCTION public.docai_buscar_clientes(text, integer) TO authenticated;

CREATE OR REPLACE FUNCTION public.docai_definir_pasta_cliente(
  p_client_id bigint,
  p_folder_id text,
  p_folder_name text,
  p_matched_by text DEFAULT 'manual'
)
RETURNS TABLE(folder_id text, folder_name text, criado boolean)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_folder_id text;
  v_folder_name text;
BEGIN
  IF NOT public.is_approved(auth.uid()) THEN
    RAISE EXCEPTION 'Sem permissão para vincular pastas de clientes';
  END IF;
  IF p_client_id IS NULL OR coalesce(p_folder_id, '') = '' THEN
    RAISE EXCEPTION 'Cliente e pasta são obrigatórios';
  END IF;

  SELECT f.folder_id, f.folder_name INTO v_folder_id, v_folder_name
  FROM public.docai_client_folders f
  WHERE f.client_id = p_client_id
  FOR UPDATE;

  IF v_folder_id IS NOT NULL THEN
    RETURN QUERY SELECT v_folder_id, v_folder_name, false;
    RETURN;
  END IF;

  INSERT INTO public.docai_client_folders (client_id, client_name, client_cpf, folder_id, folder_name, matched_by, updated_at)
  SELECT p_client_id,
         c.name,
         nullif(coalesce(nullif(c.cpf_digits, ''), regexp_replace(coalesce(c.document, ''), '\D', '', 'g')), ''),
         p_folder_id,
         p_folder_name,
         coalesce(p_matched_by, 'manual'),
         now()
  FROM public.advbox_clients c
  WHERE c.advbox_id = p_client_id
  ON CONFLICT (client_id) DO NOTHING;

  RETURN QUERY
  SELECT f.folder_id, f.folder_name, true
  FROM public.docai_client_folders f
  WHERE f.client_id = p_client_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.docai_definir_pasta_cliente(bigint, text, text, text) TO authenticated;