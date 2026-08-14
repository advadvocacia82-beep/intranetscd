UPDATE public.portal_processos_vinculados v
SET arquivado = true
FROM public.advbox_lawsuits l
WHERE l.advbox_id::text = v.advbox_process_id
  AND v.arquivado = false
  AND (
    unaccent(lower(coalesce(l.phase, ''))) ~ '(arquiv|encerrad|baixad|extint|cancelad|desinteresse|nao distribuid)'
    OR unaccent(lower(coalesce(l.status, ''))) ~ '(arquiv|encerrad|baixad|extint|cancelad|desinteresse|nao distribuid)'
    OR unaccent(lower(coalesce(l.raw->>'stage', ''))) ~ '(arquiv|encerrad|baixad|extint|cancelad|desinteresse|nao distribuid)'
    OR unaccent(lower(coalesce(l.raw->>'step', ''))) ~ '(arquiv|encerrad|baixad|extint|cancelad|desinteresse|nao distribuid)'
  );