DROP POLICY IF EXISTS advbox_birthdays_select_staff ON public.advbox_birthdays;
CREATE POLICY advbox_birthdays_select_aprovados ON public.advbox_birthdays
  FOR SELECT TO authenticated
  USING (public.is_approved(auth.uid()) AND NOT public.has_role(auth.uid(), 'cliente'::app_role));
GRANT SELECT ON public.advbox_birthdays TO authenticated;

SELECT cron.schedule(
  'sync-advbox-birthdays-diario',
  '0 11 * * *',
  $$
  select net.http_post(
    url:='https://txopfbocqaznnirfvbvh.supabase.co/functions/v1/sync-advbox-birthdays',
    headers:='{"Content-Type":"application/json","apikey":"eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InR4b3BmYm9jcWF6bm5pcmZ2YnZoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzAzMTU5ODgsImV4cCI6MjA4NTg5MTk4OH0.rbWRwy9tOTUtXdi2yV477-dQacBTTEu5IJw-tWS4OqI"}'::jsonb,
    body:='{"auto":true}'::jsonb
  );
  $$
);