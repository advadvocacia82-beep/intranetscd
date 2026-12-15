-- NFS-e: cancelamento com motivo, nota substituta, PDF guardado, fila de impressão e
-- agente de envio ao cliente pelo WhatsApp do escritório.
-- As tabelas continuam sendo gravadas só pelas funções do servidor (service role).

-- 1) Notas: substituição, cancelamento, PDF, impressão e envio ao cliente
ALTER TABLE public.fin_notas_fiscais
  ADD COLUMN IF NOT EXISTS substitui_nota_id uuid REFERENCES public.fin_notas_fiscais(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS motivo_cancelamento text,
  ADD COLUMN IF NOT EXISTS cancelada_em timestamptz,
  ADD COLUMN IF NOT EXISTS pdf_storage_path text,
  ADD COLUMN IF NOT EXISTS envio_status text,
  ADD COLUMN IF NOT EXISTS enviada_em timestamptz,
  ADD COLUMN IF NOT EXISTS envio_erro text,
  ADD COLUMN IF NOT EXISTS envio_telefone text,
  ADD COLUMN IF NOT EXISTS envio_mensagem text,
  ADD COLUMN IF NOT EXISTS liberada_por uuid,
  ADD COLUMN IF NOT EXISTS impressa_em timestamptz;

ALTER TABLE public.fin_notas_fiscais DROP CONSTRAINT IF EXISTS fin_notas_fiscais_envio_status_check;
ALTER TABLE public.fin_notas_fiscais ADD CONSTRAINT fin_notas_fiscais_envio_status_check
  CHECK (envio_status IS NULL OR envio_status IN ('nao_enviar', 'aguardando_liberacao', 'na_fila', 'enviada', 'falhou', 'sem_telefone'));

CREATE INDEX IF NOT EXISTS fin_notas_fiscais_substitui_idx
  ON public.fin_notas_fiscais (substitui_nota_id) WHERE substitui_nota_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS fin_notas_fiscais_envio_status_idx
  ON public.fin_notas_fiscais (envio_status) WHERE envio_status IS NOT NULL;

-- Notas canceladas antes desta migração: usa a última atualização como data do cancelamento.
UPDATE public.fin_notas_fiscais SET cancelada_em = updated_at WHERE status = 'CANCELED' AND cancelada_em IS NULL;

-- Notas importadas do Asaas sem nome: preenche com o cadastro do cliente.
UPDATE public.fin_notas_fiscais n
   SET customer_name = c.name
  FROM public.asaas_customers c
 WHERE c.asaas_id = n.asaas_customer_id
   AND COALESCE(btrim(n.customer_name), '') = ''
   AND COALESCE(btrim(c.name), '') <> '';

-- 2) Configuração do agente de envio (tudo desligado por padrão)
ALTER TABLE public.fin_notas_config
  ADD COLUMN IF NOT EXISTS envio_whatsapp_automatico boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS envio_modo text NOT NULL DEFAULT 'aprovacao',
  ADD COLUMN IF NOT EXISTS envio_mensagem_modelo text,
  ADD COLUMN IF NOT EXISTS envio_horario_inicio time NOT NULL DEFAULT '08:00',
  ADD COLUMN IF NOT EXISTS envio_horario_fim time NOT NULL DEFAULT '18:00',
  ADD COLUMN IF NOT EXISTS envio_dias_uteis boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS impressao_automatica boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS envio_ia_personalizar boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS ativado_por uuid,
  ADD COLUMN IF NOT EXISTS ativado_em timestamptz;

ALTER TABLE public.fin_notas_config DROP CONSTRAINT IF EXISTS fin_notas_config_envio_modo_check;
ALTER TABLE public.fin_notas_config ADD CONSTRAINT fin_notas_config_envio_modo_check
  CHECK (envio_modo IN ('aprovacao', 'automatico'));

UPDATE public.fin_notas_config
   SET envio_mensagem_modelo = 'Olá, {nome}! Recebemos o seu pagamento de {valor}. Segue a Nota Fiscal de Serviço nº {numero_nota}. Qualquer dúvida, estamos à disposição. ScD Advocacia & Consultoria Jurídica.'
 WHERE envio_mensagem_modelo IS NULL;

-- 3) Cliente que não deve receber notas automaticamente
ALTER TABLE public.asaas_customers
  ADD COLUMN IF NOT EXISTS nf_envio_bloqueado boolean NOT NULL DEFAULT false;

-- 4) Bucket PRIVADO dos PDFs oficiais. Sem política para usuários: o acesso é só pelas
--    funções do servidor (service role) ou por URL assinada gerada por elas.
INSERT INTO storage.buckets (id, name, public)
VALUES ('notas-fiscais', 'notas-fiscais', false)
ON CONFLICT (id) DO UPDATE SET public = false;
