-- pg_cron: rodar a cada 1h
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'portal-cron-sync-hourly') THEN
    PERFORM cron.unschedule('portal-cron-sync-hourly');
  END IF;
END $$;

SELECT cron.schedule(
  'portal-cron-sync-hourly',
  '15 * * * *',
  $$
  SELECT net.http_post(
    url := 'https://txopfbocqaznnirfvbvh.supabase.co/functions/v1/portal-cron-sync',
    headers := jsonb_build_object('Content-Type','application/json'),
    body := '{}'::jsonb
  );
  $$
);

-- Permitir admins gerenciarem docs do portal (upload / delete via admin UI)
DROP POLICY IF EXISTS "Admins manage portal documentos" ON public.portal_documentos;
CREATE POLICY "Admins manage portal documentos"
ON public.portal_documentos
FOR ALL TO authenticated
USING (public.has_role(auth.uid(), 'admin'))
WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- Storage: admins podem escrever/ler no bucket portal-documentos
DROP POLICY IF EXISTS "Admins manage portal-documentos storage" ON storage.objects;
CREATE POLICY "Admins manage portal-documentos storage"
ON storage.objects FOR ALL TO authenticated
USING (bucket_id = 'portal-documentos' AND public.has_role(auth.uid(), 'admin'))
WITH CHECK (bucket_id = 'portal-documentos' AND public.has_role(auth.uid(), 'admin'));