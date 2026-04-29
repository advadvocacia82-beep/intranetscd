-- Remove crons antigos do DJE caso existam
DO $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN SELECT jobname FROM cron.job WHERE jobname LIKE '%dje%' OR jobname LIKE '%publica%' LOOP
    PERFORM cron.unschedule(r.jobname);
  END LOOP;
END $$;

-- Cron de manhã: 11:00 UTC = 08:00 BRT
SELECT cron.schedule(
  'sync-publicacoes-dje-manha',
  '0 11 * * *',
  $$
  SELECT net.http_post(
    url := 'https://txopfbocqaznnirfvbvh.supabase.co/functions/v1/sync-pje-publicacoes',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'service_role_key' LIMIT 1)
    ),
    body := jsonb_build_object('source', 'cron-manha', 'time', now()::text)
  );
  $$
);

-- Cron de tarde: 21:00 UTC = 18:00 BRT
SELECT cron.schedule(
  'sync-publicacoes-dje-tarde',
  '0 21 * * *',
  $$
  SELECT net.http_post(
    url := 'https://txopfbocqaznnirfvbvh.supabase.co/functions/v1/sync-pje-publicacoes',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'service_role_key' LIMIT 1)
    ),
    body := jsonb_build_object('source', 'cron-tarde', 'time', now()::text)
  );
  $$
);