DROP VIEW IF EXISTS public.v_portal_diagnostico;
CREATE VIEW public.v_portal_diagnostico AS
SELECT pc.id AS portal_cliente_id,
    pc.nome,
    pc.cpf,
    pc.cpf_digits,
    pc.status,
    pc.status_sincronizacao,
    pc.ultima_sincronizacao_advbox,
    ac.advbox_id AS advbox_client_id,
    ac.name AS advbox_client_name,
    ( SELECT count(*) FROM portal_processos_vinculados v
       WHERE v.portal_cliente_id = pc.id) AS processos_vinculados,
    ( SELECT count(*) FROM advbox_lawsuits l
       WHERE l.customer_id::text = ac.advbox_id::text) AS processos_advbox,
    ( SELECT count(*) FROM advbox_lawsuits l
       WHERE l.customer_id::text = ac.advbox_id::text
         AND length(regexp_replace(COALESCE(l.number,''), '\D', '', 'g')) = 20
    ) AS processos_advbox_com_cnj,
    CASE
      WHEN pc.cpf_digits IS NULL OR length(pc.cpf_digits) <> 11 THEN 'cpf_invalido'
      WHEN ac.advbox_id IS NULL THEN 'cliente_nao_encontrado_advbox'
      WHEN NOT EXISTS (SELECT 1 FROM advbox_lawsuits l
                        WHERE l.customer_id::text = ac.advbox_id::text) THEN 'sem_processos_no_advbox'
      WHEN NOT EXISTS (SELECT 1 FROM advbox_lawsuits l
                        WHERE l.customer_id::text = ac.advbox_id::text
                          AND length(regexp_replace(COALESCE(l.number,''), '\D', '', 'g')) = 20) THEN 'sem_cnj'
      WHEN NOT EXISTS (SELECT 1 FROM portal_processos_vinculados v
                        WHERE v.portal_cliente_id = pc.id) THEN 'sync_pendente'
      ELSE 'ok'
    END AS motivo_provavel
FROM portal_clientes pc
LEFT JOIN LATERAL (
  SELECT ac2.*
  FROM advbox_clients ac2
  WHERE ac2.cpf_digits = pc.cpf_digits AND COALESCE(pc.cpf_digits,'') <> ''
  ORDER BY ac2.updated_at DESC NULLS LAST
  LIMIT 1
) ac ON true;
GRANT SELECT ON public.v_portal_diagnostico TO authenticated;
GRANT ALL ON public.v_portal_diagnostico TO service_role;