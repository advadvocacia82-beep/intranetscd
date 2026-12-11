-- Ajustes da integração ADVBox.

-- 1) Remove o agendamento que fazia a coleta COMPLETA de processos a cada 1 minuto com a chave pública.
--    Ele esgotava o limite de ~30 requisições/minuto do ADVBox e deixava as outras coletas parciais.
--    Os processos passam a ser atualizados de hora em hora pelo advbox-orchestrator-tick.
DO $$
BEGIN
  PERFORM cron.unschedule('advbox-lawsuits-1min-sync');
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

-- 2) Progresso do histórico antigo de andamentos guardado no próprio processo
--    (antes ficava numa lista que se perdia quando a função estourava o tempo).
ALTER TABLE public.advbox_lawsuits
  ADD COLUMN IF NOT EXISTS backfill_em timestamptz,
  ADD COLUMN IF NOT EXISTS backfill_tentativas integer NOT NULL DEFAULT 0;
CREATE INDEX IF NOT EXISTS idx_advbox_lawsuits_backfill_pendente
  ON public.advbox_lawsuits (advbox_id) WHERE backfill_em IS NULL;

-- aproveita o que já foi carregado
UPDATE public.advbox_lawsuits l
   SET backfill_em = now()
  FROM (
    SELECT DISTINCT (p->>'lawsuit_id')::bigint AS id
      FROM public.advbox_dashboard_cache c,
           jsonb_array_elements(coalesce(c.backfill_progress, '[]'::jsonb)) p
     WHERE p->>'status' = 'done' AND (p->>'lawsuit_id') ~ '^[0-9]+$'
  ) feitos
 WHERE l.advbox_id = feitos.id AND l.backfill_em IS NULL;

-- 3) Trava de cadastro por CPF (impede dois cadastros simultâneos do mesmo CPF no ADVBox).
CREATE UNIQUE INDEX IF NOT EXISTS form_advbox_cadastros_criando_cpf_uq
  ON public.form_advbox_cadastros (cpf_digits) WHERE acao = 'criando';
