update public.doc_variaveis set negrito = false where chave = 'esc_outorgados';
revoke all on function public.doc_templates_versionar_conteudo() from public, anon, authenticated;