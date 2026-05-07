SELECT cron.unschedule('advbox-financial-hourly-sync');

SELECT cron.schedule(
  'advbox-financial-5min-sync',
  '*/5 * * * *',
  $$
  SELECT net.http_post(
    url := 'https://txopfbocqaznnirfvbvh.supabase.co/functions/v1/sync-advbox-financial',
    headers := '{"Content-Type": "application/json", "apikey": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InR4b3BmYm9jcWF6bm5pcmZ2YnZoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzAzMTU5ODgsImV4cCI6MjA4NTg5MTk4OH0.rbWRwy9tOTUtXdi2yV477-dQacBTTEu5IJw-tWS4OqI"}'::jsonb,
    body := '{"months": 1, "force_restart": false, "scheduled": true}'::jsonb
  ) AS request_id;
  $$
);