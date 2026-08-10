CREATE OR REPLACE FUNCTION public.fin_resolver_por_nome_parcial()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v_n int := 0;
BEGIN
  WITH nomes AS (
    SELECT DISTINCT btrim(name) AS nome
      FROM (SELECT name FROM advbox_clients
            UNION ALL SELECT name FROM asaas_customers) x
     WHERE name IS NOT NULL AND NOT fin_nome_cliente_invalido(name)
       AND array_length(regexp_split_to_array(btrim(name), '\s+'), 1) >= 2
  ), prefixos AS (
    SELECT nome,
           upper(unaccent(
             (regexp_split_to_array(nome, '\s+'))[1] || ' ' ||
             (regexp_split_to_array(nome, '\s+'))[2]
           )) AS prefixo
      FROM nomes
     WHERE length((regexp_split_to_array(nome, '\s+'))[1]) >= 4
       AND length((regexp_split_to_array(nome, '\s+'))[2]) >= 4
  ), unicos AS (
    SELECT prefixo, min(nome) AS nome
      FROM prefixos
     GROUP BY prefixo
    HAVING count(DISTINCT nome) = 1
  ), alvos AS (
    SELECT l.id, upper(unaccent(l.descricao)) AS desc_up
      FROM fin_lancamentos l
     WHERE l.deleted_at IS NULL
       AND COALESCE(l.cliente_nome_manual, false) = false
       AND fin_nome_cliente_invalido(l.cliente_nome)
       AND l.descricao IS NOT NULL
  ), matches AS (
    SELECT a.id, u.nome,
           row_number() OVER (PARTITION BY a.id ORDER BY length(u.prefixo) DESC) AS rn,
           count(*) OVER (PARTITION BY a.id) AS qtd
      FROM alvos a
      JOIN unicos u ON a.desc_up LIKE '%' || u.prefixo || '%'
  )
  UPDATE fin_lancamentos l
     SET cliente_nome = m.nome, updated_at = now()
    FROM matches m
   WHERE m.rn = 1 AND m.qtd = 1 AND l.id = m.id;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  RETURN v_n;
END;
$$;

REVOKE ALL ON FUNCTION public.fin_resolver_por_nome_parcial() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.fin_resolver_por_nome_parcial() TO service_role;