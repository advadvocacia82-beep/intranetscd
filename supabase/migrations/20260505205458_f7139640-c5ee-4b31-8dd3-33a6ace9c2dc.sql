-- 1) Coluna para armazenar o tipo da categoria do ADVBox (CRÉDITO/DÉBITO)
ALTER TABLE public.advbox_categories_map
  ADD COLUMN IF NOT EXISTS advbox_type TEXT;

-- 2) Tabela para registrar quando foi a última sincronização de settings
CREATE TABLE IF NOT EXISTS public.advbox_settings_sync_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ran_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  categories_count INTEGER DEFAULT 0,
  cost_centers_count INTEGER DEFAULT 0,
  bank_accounts_count INTEGER DEFAULT 0,
  users_count INTEGER DEFAULT 0,
  success BOOLEAN DEFAULT true,
  error TEXT,
  details JSONB
);

ALTER TABLE public.advbox_settings_sync_log ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins podem ver log de sync"
  ON public.advbox_settings_sync_log FOR SELECT
  USING (public.has_role(auth.uid(), 'admin'));

-- 3) Cron diário às 6h da manhã (UTC) para chamar advbox-sync-settings
SELECT cron.unschedule('advbox-sync-settings-daily')
  WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'advbox-sync-settings-daily');

SELECT cron.schedule(
  'advbox-sync-settings-daily',
  '0 9 * * *', -- 06:00 BRT (UTC-3)
  $$
  SELECT net.http_post(
    url := 'https://txopfbocqaznnirfvbvh.supabase.co/functions/v1/advbox-sync-settings',
    headers := '{"Content-Type": "application/json"}'::jsonb,
    body := '{"source": "cron"}'::jsonb
  ) AS request_id;
  $$
);