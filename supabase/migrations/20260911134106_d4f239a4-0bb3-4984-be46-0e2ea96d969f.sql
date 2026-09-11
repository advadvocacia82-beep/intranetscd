UPDATE public.doc_templates
SET conteudo = regexp_replace(conteudo, '\{\{\s*([^{}]{1,80}?)\s*\}\}', '[[\1]]', 'g')
WHERE id = 'f6628cd0-165d-41de-a514-cbe60601bc1f'
  AND conteudo ~ '\{\{\s*[^{}]{1,80}?\s*\}\}';