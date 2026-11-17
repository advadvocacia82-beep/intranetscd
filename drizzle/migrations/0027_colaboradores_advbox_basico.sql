CREATE OR REPLACE FUNCTION public.colaboradores_advbox_basico()
RETURNS TABLE(id uuid, advbox_user_id integer, nome text, setor text, cargo text, ativo boolean, advbox_ativo boolean, intranet_user_id uuid, intranet_ativo boolean, vinculo_confirmado boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT c.id, c.advbox_user_id, c.nome, c.setor, c.cargo, c.ativo, c.advbox_ativo, c.intranet_user_id, c.intranet_ativo, c.vinculo_confirmado
  FROM public.colaboradores_advbox c
  WHERE public.is_approved(auth.uid())
    AND NOT EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = auth.uid() AND r.role = 'cliente'
                    AND NOT EXISTS (SELECT 1 FROM public.user_roles r2 WHERE r2.user_id = auth.uid() AND r2.role <> 'cliente')
                    AND NOT EXISTS (SELECT 1 FROM public.colaboradores_advbox c2 WHERE c2.intranet_user_id = auth.uid()))
  ORDER BY c.nome;
$$;
REVOKE ALL ON FUNCTION public.colaboradores_advbox_basico() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.colaboradores_advbox_basico() TO authenticated;