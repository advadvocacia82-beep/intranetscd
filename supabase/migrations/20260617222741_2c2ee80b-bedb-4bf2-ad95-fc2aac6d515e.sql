
DROP POLICY IF EXISTS "Authenticated can view inss config" ON public.inss_alerta_config;
DROP POLICY IF EXISTS "Authenticated can insert inss config" ON public.inss_alerta_config;
DROP POLICY IF EXISTS "Authenticated can update inss config" ON public.inss_alerta_config;
CREATE POLICY "inss_alerta_config admin read" ON public.inss_alerta_config
FOR SELECT TO authenticated
USING (public.has_role(auth.uid(),'admin'::app_role) OR public.has_role(auth.uid(),'administrativo'::app_role));
CREATE POLICY "inss_alerta_config admin write" ON public.inss_alerta_config
FOR ALL TO authenticated
USING (public.has_role(auth.uid(),'admin'::app_role) OR public.has_role(auth.uid(),'administrativo'::app_role))
WITH CHECK (public.has_role(auth.uid(),'admin'::app_role) OR public.has_role(auth.uid(),'administrativo'::app_role));

DROP POLICY IF EXISTS "Authenticated can view inss destinatarios" ON public.inss_alerta_destinatarios;
DROP POLICY IF EXISTS "Authenticated can insert inss destinatarios" ON public.inss_alerta_destinatarios;
DROP POLICY IF EXISTS "Authenticated can update inss destinatarios" ON public.inss_alerta_destinatarios;
DROP POLICY IF EXISTS "Authenticated can delete inss destinatarios" ON public.inss_alerta_destinatarios;
CREATE POLICY "inss_alerta_destinatarios admin all" ON public.inss_alerta_destinatarios
FOR ALL TO authenticated
USING (public.has_role(auth.uid(),'admin'::app_role) OR public.has_role(auth.uid(),'administrativo'::app_role))
WITH CHECK (public.has_role(auth.uid(),'admin'::app_role) OR public.has_role(auth.uid(),'administrativo'::app_role));
