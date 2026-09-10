GRANT SELECT ON public.advbox_clients TO authenticated;
GRANT ALL ON public.advbox_clients TO service_role;
GRANT SELECT ON public.advbox_lawsuits TO authenticated;
GRANT ALL ON public.advbox_lawsuits TO service_role;

CREATE INDEX IF NOT EXISTS idx_advbox_lawsuits_customer ON public.advbox_lawsuits (customer_id);

CREATE OR REPLACE FUNCTION public.precat_buscar_clientes(p_termo text, p_limit integer DEFAULT 20)
RETURNS TABLE(
  advbox_id bigint,
  name text,
  document text,
  cpf text,
  cnpj text,
  phone text,
  email text,
  person_type text,
  processo text,
  tribunal text,
  processos_count integer,
  homonimos integer
)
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
  IF NOT (
    has_role(auth.uid(), 'admin') OR has_role(auth.uid(), 'advogado')
    OR has_role(auth.uid(), 'assistente_juridico') OR has_role(auth.uid(), 'administrativo')
  ) THEN
    RAISE EXCEPTION 'sem permissao para buscar clientes';
  END IF;

  IF length(v_termo) < 2 THEN
    RETURN;
  END IF;

  v_norm := lower(public.unaccent(v_termo));
  v_dig  := regexp_replace(v_termo, '\D', '', 'g');

  RETURN QUERY
  WITH proc AS (
    SELECT l.customer_id,
           count(*)::int AS qtd,
           (array_agg(l.number ORDER BY l.last_movement_at DESC NULLS LAST))[1] AS numero,
           (array_agg(l.court  ORDER BY l.last_movement_at DESC NULLS LAST))[1] AS corte
    FROM public.advbox_lawsuits l
    WHERE l.customer_id IS NOT NULL
    GROUP BY l.customer_id
  ),
  match_proc AS (
    SELECT DISTINCT l.customer_id
    FROM public.advbox_lawsuits l
    WHERE l.customer_id IS NOT NULL
      AND (
        (length(v_dig) >= 4 AND regexp_replace(coalesce(l.number,''), '\D', '', 'g') LIKE '%' || v_dig || '%')
        OR lower(public.unaccent(coalesce(l.name,''))) LIKE '%' || v_norm || '%'
      )
  ),
  base AS (
    SELECT c.*,
           CASE
             WHEN lower(public.unaccent(coalesce(c.name,''))) LIKE v_norm || '%' THEN 0
             WHEN lower(public.unaccent(coalesce(c.name,''))) LIKE '%' || v_norm || '%' THEN 1
             ELSE 2
           END AS rank
    FROM public.advbox_clients c
    WHERE lower(public.unaccent(coalesce(c.name,''))) LIKE '%' || v_norm || '%'
       OR lower(coalesce(c.email,'')) LIKE '%' || lower(v_termo) || '%'
       OR (length(v_dig) >= 3 AND (
             regexp_replace(coalesce(c.document,''), '\D', '', 'g') LIKE '%' || v_dig || '%'
             OR regexp_replace(coalesce(c.cpf,''), '\D', '', 'g') LIKE '%' || v_dig || '%'
             OR regexp_replace(coalesce(c.cnpj,''), '\D', '', 'g') LIKE '%' || v_dig || '%'
          ))
       OR c.advbox_id IN (SELECT customer_id FROM match_proc)
  )
  SELECT b.advbox_id, b.name, b.document, b.cpf, b.cnpj, b.phone, b.email, b.person_type,
         p.numero, p.corte, coalesce(p.qtd, 0)::int,
         (SELECT count(*)::int FROM public.advbox_clients d
           WHERE lower(public.unaccent(coalesce(d.name,''))) = lower(public.unaccent(coalesce(b.name,'')))) AS homonimos
  FROM base b
  LEFT JOIN proc p ON p.customer_id = b.advbox_id
  ORDER BY b.rank, b.name
  LIMIT greatest(1, least(coalesce(p_limit, 20), 50));
END;
$$;

GRANT EXECUTE ON FUNCTION public.precat_buscar_clientes(text, integer) TO authenticated;