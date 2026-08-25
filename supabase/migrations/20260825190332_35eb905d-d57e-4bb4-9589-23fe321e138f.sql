CREATE OR REPLACE FUNCTION public.precat_consolidar_duplicidades_cnj(p_run_id uuid DEFAULT NULL)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count integer := 0;
BEGIN
  WITH normalizados AS (
    SELECT
      id,
      categoria,
      regexp_replace(coalesce(numero_processo, ''), '\D', '', 'g') AS cnj,
      CASE WHEN edited_at IS NOT NULL OR coalesce(overrides, '{}'::jsonb) <> '{}'::jsonb THEN 1 ELSE 0 END AS manual_rank,
      edited_at,
      synced_at,
      created_at
    FROM public.precat_sheet_registros
    WHERE excluido_em IS NULL
      AND regexp_replace(coalesce(numero_processo, ''), '\D', '', 'g') ~ '^\d{20}$'
  ), ranked AS (
    SELECT *,
      row_number() OVER (
        PARTITION BY categoria, cnj
        ORDER BY manual_rank DESC, edited_at DESC NULLS LAST, synced_at DESC NULLS LAST, created_at ASC, id ASC
      ) AS rn
    FROM normalizados
  ), perdedores AS (
    SELECT id, categoria, cnj FROM ranked WHERE rn > 1
  ), atualizados AS (
    UPDATE public.precat_sheet_registros r
    SET
      excluido_em = now(),
      observacoes = concat_ws(' | ', nullif(r.observacoes, ''), 'Duplicidade consolidada automaticamente por CNJ; mantido outro registro ativo do mesmo módulo/processo.'),
      updated_at = now()
    FROM perdedores p
    WHERE r.id = p.id
    RETURNING r.id, p.categoria, p.cnj
  ), logados AS (
    INSERT INTO public.base_import_log (run_id, entidade, acao, origem_id, destino_id, detalhe)
    SELECT
      coalesce(p_run_id, gen_random_uuid()),
      'registro',
      'duplicidade_consolidada',
      id::text,
      NULL,
      categoria || ':' || cnj
    FROM atualizados
    WHERE p_run_id IS NOT NULL
    RETURNING 1
  )
  SELECT count(*) INTO v_count FROM atualizados;

  RETURN v_count;
END;
$$;

GRANT EXECUTE ON FUNCTION public.precat_consolidar_duplicidades_cnj(uuid) TO service_role;

SELECT public.precat_consolidar_duplicidades_cnj(NULL);

CREATE UNIQUE INDEX IF NOT EXISTS precat_sheet_registros_categoria_cnj_active_uk
ON public.precat_sheet_registros (categoria, (regexp_replace(coalesce(numero_processo, ''), '\D', '', 'g')))
WHERE excluido_em IS NULL
  AND regexp_replace(coalesce(numero_processo, ''), '\D', '', 'g') ~ '^\d{20}$';