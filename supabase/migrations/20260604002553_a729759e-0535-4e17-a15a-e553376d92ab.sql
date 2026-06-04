
CREATE POLICY "internal_settings_select_admin" ON public.internal_settings FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "internal_settings_insert_admin" ON public.internal_settings FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "internal_settings_update_admin" ON public.internal_settings FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "internal_settings_delete_admin" ON public.internal_settings FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'admin'));
