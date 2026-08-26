create or replace function public.doc_exec_import(p_sql text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  execute p_sql;
end;
$$;

revoke all on function public.doc_exec_import(text) from public, anon, authenticated;
grant execute on function public.doc_exec_import(text) to service_role;