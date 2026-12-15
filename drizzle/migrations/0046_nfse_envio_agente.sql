-- NFS-e: cancelamento com motivo, nota substituta, PDF guardado, fila de impressão
-- e agente de envio ao cliente pelo WhatsApp do escritório (começa DESLIGADO).
-- Só acrescenta colunas: nenhuma nota, cobrança ou configuração existente é alterada.

ALTER TABLE public.fin_notas_fiscais
  ADD COLUMN IF NOT EXISTS substitui_nota_id uuid REFERENCES public.fin_notas_fiscais(id),
  ADD COLUMN IF NOT EXISTS motivo_cancelamento text,
  ADD COLUMN IF NOT EXISTS cancelada_em timestamptz,
  ADD COLUMN IF NOT EXISTS pdf_storage_path text,
  ADD COLUMN IF NOT EXISTS envio_status text,
  ADD COLUMN IF NOT EXISTS enviada_em timestamptz,
  ADD COLUMN IF NOT EXISTS envio_erro text,
  ADD COLUMN IF NOT EXISTS envio_telefone text,
  ADD COLUMN IF NOT EXISTS envio_mensagem text,
  ADD COLUMN IF NOT EXISTS liberada_por uuid,
  ADD COLUMN IF NOT EXISTS impressa_em timestamptz,
  ADD COLUMN IF NOT EXISTS na_fila_impressao boolean NOT NULL DEFAULT false;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fin_notas_fiscais_envio_status_chk') THEN
    ALTER TABLE public.fin_notas_fiscais ADD CONSTRAINT fin_notas_fiscais_envio_status_chk
      CHECK (envio_status IS NULL OR envio_status IN ('nao_enviar','aguardando_liberacao','na_fila','enviada','falhou','sem_telefone'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS fin_notas_fiscais_substitui ON public.fin_notas_fiscais(substitui_nota_id) WHERE substitui_nota_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS fin_notas_fiscais_envio_status ON public.fin_notas_fiscais(envio_status) WHERE envio_status IS NOT NULL;

ALTER TABLE public.fin_notas_config
  ADD COLUMN IF NOT EXISTS envio_whatsapp_automatico boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS envio_modo text NOT NULL DEFAULT 'aprovacao',
  ADD COLUMN IF NOT EXISTS envio_mensagem_modelo text DEFAULT 'Olá, {nome}! Recebemos o seu pagamento de {valor}. Segue a Nota Fiscal de Serviço nº {numero_nota}. Qualquer dúvida, estamos à disposição. ScD Advocacia & Consultoria Jurídica.',
  ADD COLUMN IF NOT EXISTS envio_horario_inicio time NOT NULL DEFAULT '08:00',
  ADD COLUMN IF NOT EXISTS envio_horario_fim time NOT NULL DEFAULT '18:00',
  ADD COLUMN IF NOT EXISTS envio_dias_uteis boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS impressao_automatica boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS envio_ia_personalizar boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS ativado_por uuid,
  ADD COLUMN IF NOT EXISTS ativado_em timestamptz;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fin_notas_config_envio_modo_chk') THEN
    ALTER TABLE public.fin_notas_config ADD CONSTRAINT fin_notas_config_envio_modo_chk
      CHECK (envio_modo IN ('aprovacao','automatico'));
  END IF;
END $$;

-- Por cliente: "não enviar notas automaticamente para este cliente".
ALTER TABLE public.asaas_customers
  ADD COLUMN IF NOT EXISTS nf_envio_bloqueado boolean NOT NULL DEFAULT false;

-- O bucket PRIVADO "notas-fiscais" é criado pela ferramenta de Storage (sem políticas para usuários:
-- o acesso é só pelas funções do servidor ou por URL assinada).
