ALTER TABLE public.crm_leads
  ADD COLUMN IF NOT EXISTS ai_suggestion jsonb,
  ADD COLUMN IF NOT EXISTS ai_moved_at timestamptz,
  ADD COLUMN IF NOT EXISTS ai_last_reason text;