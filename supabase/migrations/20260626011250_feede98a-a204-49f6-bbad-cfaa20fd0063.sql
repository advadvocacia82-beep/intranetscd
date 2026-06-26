
ALTER TABLE public.crm_leads DROP CONSTRAINT IF EXISTS crm_leads_etapa_check;

UPDATE public.crm_leads SET etapa = 'em_qualificacao'    WHERE etapa = 'qualificacao';
UPDATE public.crm_leads SET etapa = 'agendamento_marcado' WHERE etapa IN ('aguardando_agendamento','agendado');
UPDATE public.crm_leads SET etapa = 'em_atendimento'      WHERE etapa = 'em_atendimento_humano';
UPDATE public.crm_leads SET etapa = 'cliente_fechado'    WHERE etapa = 'fechado_ganho';
UPDATE public.crm_leads SET etapa = 'perdido'            WHERE etapa = 'fechado_perdido';

ALTER TABLE public.crm_leads
  ADD CONSTRAINT crm_leads_etapa_check CHECK (etapa = ANY (ARRAY[
    'novo_lead','primeiro_contato','em_qualificacao','qualificado',
    'encaminhado_humano','em_atendimento','agendamento_marcado',
    'proposta_enviada','cliente_fechado','perdido'
  ]));
