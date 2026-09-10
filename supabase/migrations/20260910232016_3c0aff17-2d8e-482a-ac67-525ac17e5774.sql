ALTER TABLE public.form_campos
  ADD COLUMN IF NOT EXISTS etapa integer NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS etapa_titulo text,
  ADD COLUMN IF NOT EXISTS ativo boolean NOT NULL DEFAULT true;

ALTER TABLE public.form_formularios
  ADD COLUMN IF NOT EXISTS expira_em timestamptz,
  ADD COLUMN IF NOT EXISTS is_modelo boolean NOT NULL DEFAULT false;

ALTER TABLE public.form_config
  ADD COLUMN IF NOT EXISTS mensagem_inicial text NOT NULL DEFAULT 'Olá! Este formulário vai nos ajudar a entender melhor sua situação. Responda com suas próprias palavras. Se não souber alguma informação, escolha ''Não sei''. O preenchimento não significa contratação automática do escritório.',
  ADD COLUMN IF NOT EXISTS validade_dias integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS retencao_dias integer NOT NULL DEFAULT 90,
  ADD COLUMN IF NOT EXISTS notificar_emails jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS obrigatorios_padrao jsonb NOT NULL DEFAULT '["nome","telefone","cidade","assunto","descricao"]'::jsonb;

ALTER TABLE public.form_respostas
  ADD COLUMN IF NOT EXISTS analisado_por uuid,
  ADD COLUMN IF NOT EXISTS analisado_em timestamptz;

UPDATE public.form_config
   SET mensagem_final = 'Recebemos suas informações. Nossa equipe fará uma análise e entrará em contato. O envio deste formulário não garante a aceitação do atendimento nem substitui orientação jurídica.'
 WHERE id AND mensagem_final IS NULL;