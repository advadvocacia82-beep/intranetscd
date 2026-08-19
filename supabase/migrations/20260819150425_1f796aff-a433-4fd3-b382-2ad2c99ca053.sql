drop policy if exists "identidade_write" on public.escritorio_identidade_visual;

create policy "identidade_write_admin_only"
  on public.escritorio_identidade_visual
  for all
  to authenticated
  using (public.has_role(auth.uid(), 'admin'::app_role))
  with check (public.has_role(auth.uid(), 'admin'::app_role));