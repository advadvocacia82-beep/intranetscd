alter extension vector set schema extensions;

alter table public.docai_chunks alter column embedding type extensions.vector(1536);

create or replace function public.docai_buscar(
  p_client_id bigint,
  p_query text,
  p_embedding text default null,
  p_limit int default 24,
  p_tipos text[] default null
)
returns table (
  chunk_id uuid,
  drive_file_id text,
  file_name text,
  file_path text,
  file_type text,
  document_type text,
  web_view_link text,
  page_number int,
  sheet_name text,
  chunk_index int,
  content text,
  score_texto real,
  score_vetor real,
  score_final real
)
language plpgsql
stable
security definer
set search_path = public, extensions
as $$
declare
  v_q tsquery;
  v_emb extensions.vector(1536);
begin
  if p_client_id is null then
    raise exception 'docai_buscar exige client_id';
  end if;

  v_q := websearch_to_tsquery('portuguese', coalesce(p_query, ''));
  if p_embedding is not null and length(p_embedding) > 10 then
    begin
      v_emb := p_embedding::extensions.vector(1536);
    exception when others then
      v_emb := null;
    end;
  end if;

  return query
  with base as (
    select c.*,
      case when v_q is null then 0::real else ts_rank_cd(c.tsv, v_q)::real end as st,
      case when v_emb is null or c.embedding is null then 0::real
           else (1 - (c.embedding operator(extensions.<=>) v_emb))::real end as sv,
      case when p_query is null or length(p_query) < 3 then 0::real
           else extensions.similarity(left(c.content, 2000), p_query)::real end as sim
    from public.docai_chunks c
    where c.client_id = p_client_id
      and (p_tipos is null or c.document_type = any(p_tipos))
      and (
        v_emb is not null
        or v_q is null
        or c.tsv @@ v_q
        or left(c.content, 2000) operator(extensions.%) coalesce(p_query, '')
      )
  )
  select b.id, b.drive_file_id, b.file_name, b.file_path, b.file_type, b.document_type,
         b.web_view_link, b.page_number, b.sheet_name, b.chunk_index, b.content,
         b.st, b.sv,
         (b.st * 1.0 + b.sv * 1.6 + b.sim * 0.4)::real as score_final
  from base b
  order by score_final desc, b.chunk_index asc
  limit greatest(1, least(coalesce(p_limit, 24), 100));
end;
$$;

revoke all on function public.docai_buscar(bigint, text, text, int, text[]) from public, anon, authenticated;
grant execute on function public.docai_buscar(bigint, text, text, int, text[]) to service_role;