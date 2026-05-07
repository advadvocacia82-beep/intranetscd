DO $$
BEGIN
  PERFORM cron.unschedule('advbox-lawsuits-1min-sync');
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

SELECT cron.schedule(
  'advbox-lawsuits-1min-sync',
  '*/1 * * * *',
  $$
  SELECT net.http_post(
    url := 'https://txopfbocqaznnirfvbvh.supabase.co/functions/v1/advbox-lawsuits-sync',
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InR4b3BmYm9jcWF6bm5pcmZ2YnZoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzAzMTU5ODgsImV4cCI6MjA4NTg5MTk4OH0.rbWRwy9tOTUtXdi2yV477-dQacBTTEu5IJw-tWS4OqI'),
    body := '{"scheduled": true}'::jsonb
  );
  $$
);