-- Inserção dos trechos com conversão segura do vetor de significado
create or replace function public.docai_inserir_chunks(p_file_id uuid, p_rows jsonb)
returns integer
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_count int := 0;
begin
  delete from public.docai_chunks where file_id = p_file_id;

  insert into public.docai_chunks (
    file_id, client_id, drive_file_id, file_name, file_path, file_type, document_type,
    web_view_link, page_number, sheet_name, chunk_index, content, embedding
  )
  select
    p_file_id,
    (r->>'client_id')::bigint,
    r->>'drive_file_id',
    r->>'file_name',
    r->>'file_path',
    r->>'file_type',
    r->>'document_type',
    r->>'web_view_link',
    nullif(r->>'page_number','')::int,
    nullif(r->>'sheet_name',''),
    (r->>'chunk_index')::int,
    r->>'content',
    case when coalesce(r->>'embedding','') = '' then null
         else (r->>'embedding')::extensions.vector(1536) end
  from jsonb_array_elements(p_rows) as r;

  select count(*) into v_count from public.docai_chunks where file_id = p_file_id;
  return v_count;
end;
$$;

revoke all on function public.docai_inserir_chunks(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.docai_inserir_chunks(uuid, jsonb) to service_role;

-- Trava de execução única do motor de indexação
create or replace function public.docai_lock(p_minutos int default 5)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ok boolean := false;
begin
  update public.docai_engine_state
     set locked_until = now() + make_interval(mins => greatest(1, p_minutos)),
         last_run_at = now()
   where id = true
     and (locked_until is null or locked_until < now())
  returning true into v_ok;
  return coalesce(v_ok, false);
end;
$$;

create or replace function public.docai_unlock()
returns void
language sql
security definer
set search_path = public
as $$
  update public.docai_engine_state set locked_until = null where id = true;
$$;

revoke all on function public.docai_lock(int) from public, anon, authenticated;
revoke all on function public.docai_unlock() from public, anon, authenticated;
grant execute on function public.docai_lock(int) to service_role;
grant execute on function public.docai_unlock() to service_role;