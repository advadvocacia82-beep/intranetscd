select cron.schedule(
  'docai-processar-5min', '*/5 * * * *',
  $$select net.http_post(
    url:='https://txopfbocqaznnirfvbvh.supabase.co/functions/v1/docai-index',
    headers:='{"Content-Type":"application/json","apikey":"eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InR4b3BmYm9jcWF6bm5pcmZ2YnZoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzAzMTU5ODgsImV4cCI6MjA4NTg5MTk4OH0.rbWRwy9tOTUtXdi2yV477-dQacBTTEu5IJw-tWS4OqI"}'::jsonb,
    body:='{"op":"processar","params":{}}'::jsonb
  );$$
);
select cron.schedule(
  'docai-descobrir-hora', '17 * * * *',
  $$select net.http_post(
    url:='https://txopfbocqaznnirfvbvh.supabase.co/functions/v1/docai-index',
    headers:='{"Content-Type":"application/json","apikey":"eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InR4b3BmYm9jcWF6bm5pcmZ2YnZoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzAzMTU5ODgsImV4cCI6MjA4NTg5MTk4OH0.rbWRwy9tOTUtXdi2yV477-dQacBTTEu5IJw-tWS4OqI"}'::jsonb,
    body:='{"op":"descobrirTodos","params":{"limite":40}}'::jsonb
  );$$
);