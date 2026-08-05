WITH src AS (
  SELECT DISTINCT ON (upper(btrim(b.customer_name)))
    upper(btrim(b.customer_name)) AS nome_key, b.birth_date, b.phone
  FROM public.advbox_birthdays b
  WHERE b.birth_date IS NOT NULL
  ORDER BY upper(btrim(b.customer_name)), b.updated_at DESC NULLS LAST
)
UPDATE public.rh_colaboradores c
SET data_nascimento = s.birth_date,
    telefone = COALESCE(c.telefone, s.phone),
    updated_at = now()
FROM src s
WHERE upper(btrim(c.nome)) = s.nome_key
  AND c.data_nascimento IS DISTINCT FROM s.birth_date;

UPDATE public.rh_colaboradores_detalhes d
SET data_nascimento = c.data_nascimento, updated_at = now()
FROM public.rh_colaboradores c
WHERE d.colaborador_id = c.id
  AND c.data_nascimento IS NOT NULL
  AND d.data_nascimento IS DISTINCT FROM c.data_nascimento;