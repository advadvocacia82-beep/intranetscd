UPDATE public.doc_templates
SET conteudo = regexp_replace(conteudo, '\{\{\s*([^{}]{1,80}?)\s*\}\}', '[[\1]]', 'g')
WHERE deleted_at IS NULL
  AND conteudo ~ '\{\{\s*[^{}]{1,80}?\s*\}\}';