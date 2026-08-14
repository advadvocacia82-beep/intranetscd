ALTER TABLE public.crm_report_log
  ADD COLUMN IF NOT EXISTS leads_novos integer,
  ADD COLUMN IF NOT EXISTS respondidos integer,
  ADD COLUMN IF NOT EXISTS nao_respondidos integer;