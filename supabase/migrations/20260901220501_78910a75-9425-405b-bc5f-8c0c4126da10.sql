ALTER TABLE public.colaboradores_advbox
  ADD COLUMN IF NOT EXISTS cpf text,
  ADD COLUMN IF NOT EXISTS advbox_vinculo_origem text,
  ADD COLUMN IF NOT EXISTS vinculo_confirmado boolean NOT NULL DEFAULT false;

ALTER TABLE public.advbox_tarefas_cache
  ADD COLUMN IF NOT EXISTS responsible_user_ids integer[] NOT NULL DEFAULT '{}'::integer[];

CREATE INDEX IF NOT EXISTS idx_advbox_tarefas_cache_resp_ids
  ON public.advbox_tarefas_cache USING gin (responsible_user_ids);

ALTER TABLE public.weekly_task_report_config
  ADD COLUMN IF NOT EXISTS auto_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS frequency text NOT NULL DEFAULT 'daily',
  ADD COLUMN IF NOT EXISTS timezone text NOT NULL DEFAULT 'America/Fortaleza',
  ADD COLUMN IF NOT EXISTS last_sent_date date;