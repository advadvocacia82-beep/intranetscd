ALTER TABLE public.intranet_agent_messages
  ADD COLUMN IF NOT EXISTS docai_sources jsonb;

COMMENT ON COLUMN public.intranet_agent_messages.docai_sources IS
  'Documentos do cliente (pasta do Drive) realmente lidos para gerar esta resposta: { cliente, fontes[], trechosUsados, totalArquivosIndexados }.';