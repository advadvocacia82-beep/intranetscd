create extension if not exists vector;

-- ══════════════════════════════════════════════════════════════
-- 1) Vínculo cliente ↔ pasta oficial no Drive
-- ══════════════════════════════════════════════════════════════
create table if not exists public.docai_client_folders (
  client_id bigint primary key,
  client_name text not null,
  client_cpf text,
  folder_id text not null,
  folder_name text,
  matched_by text,
  last_walk_at timestamptz,
  files_total int not null default 0,
  files_indexed int not null default 0,
  files_error int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists docai_client_folders_folder_idx on public.docai_client_folders (folder_id);

grant select on public.docai_client_folders to authenticated;
grant all on public.docai_client_folders to service_role;
alter table public.docai_client_folders enable row level security;
create policy "docai_client_folders_select" on public.docai_client_folders
  for select to authenticated using (public.is_approved(auth.uid()));

-- ══════════════════════════════════════════════════════════════
-- 2) Arquivos descobertos / lidos
-- ══════════════════════════════════════════════════════════════
create table if not exists public.docai_files (
  id uuid primary key default gen_random_uuid(),
  client_id bigint not null,
  drive_file_id text not null unique,
  client_folder_id text not null,
  parent_folder_id text,
  file_name text not null,
  file_path text,
  mime_type text,
  file_type text,
  size_bytes bigint,
  web_view_link text,
  drive_modified_time timestamptz,
  checksum text,
  status text not null default 'pending',
  error text,
  ocr_used boolean not null default false,
  pages int,
  chars int not null default 0,
  chunks_count int not null default 0,
  document_type text,
  doc_date date,
  metadata jsonb not null default '{}'::jsonb,
  indexed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists docai_files_client_idx on public.docai_files (client_id);
create index if not exists docai_files_status_idx on public.docai_files (status);
create index if not exists docai_files_folder_idx on public.docai_files (client_folder_id);

grant select on public.docai_files to authenticated;
grant all on public.docai_files to service_role;
alter table public.docai_files enable row level security;
create policy "docai_files_select" on public.docai_files
  for select to authenticated using (public.is_approved(auth.uid()));

-- ══════════════════════════════════════════════════════════════
-- 3) Trechos indexados (texto + embedding)
-- ══════════════════════════════════════════════════════════════
create table if not exists public.docai_chunks (
  id uuid primary key default gen_random_uuid(),
  file_id uuid not null references public.docai_files(id) on delete cascade,
  client_id bigint not null,
  drive_file_id text not null,
  file_name text,
  file_path text,
  file_type text,
  document_type text,
  web_view_link text,
  page_number int,
  sheet_name text,
  chunk_index int not null,
  content text not null,
  tsv tsvector generated always as (to_tsvector('portuguese', content)) stored,
  embedding vector(1536),
  created_at timestamptz not null default now()
);
create index if not exists docai_chunks_client_idx on public.docai_chunks (client_id);
create index if not exists docai_chunks_file_idx on public.docai_chunks (file_id);
create index if not exists docai_chunks_tsv_idx on public.docai_chunks using gin (tsv);
create index if not exists docai_chunks_trgm_idx on public.docai_chunks using gin (content gin_trgm_ops);

grant select on public.docai_chunks to authenticated;
grant all on public.docai_chunks to service_role;
alter table public.docai_chunks enable row level security;
create policy "docai_chunks_select" on public.docai_chunks
  for select to authenticated using (public.is_approved(auth.uid()));

-- ══════════════════════════════════════════════════════════════
-- 4) Fila de indexação (por cliente) + estado do motor
-- ══════════════════════════════════════════════════════════════
create table if not exists public.docai_queue (
  client_id bigint primary key,
  client_name text,
  priority int not null default 100,
  status text not null default 'pending',
  attempts int not null default 0,
  files_done int not null default 0,
  last_error text,
  requested_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  finished_at timestamptz
);
create index if not exists docai_queue_status_idx on public.docai_queue (status, priority);

grant select, insert, update on public.docai_queue to authenticated;
grant all on public.docai_queue to service_role;
alter table public.docai_queue enable row level security;
create policy "docai_queue_select" on public.docai_queue
  for select to authenticated using (public.is_approved(auth.uid()));
create policy "docai_queue_insert" on public.docai_queue
  for insert to authenticated with check (public.is_approved(auth.uid()));
create policy "docai_queue_update" on public.docai_queue
  for update to authenticated using (public.is_approved(auth.uid()));

create table if not exists public.docai_engine_state (
  id boolean primary key default true,
  status text not null default 'idle',
  paused_reason text,
  paused_at timestamptz,
  locked_until timestamptz,
  last_run_at timestamptz,
  last_error text,
  files_processed_total bigint not null default 0,
  embeddings_enabled boolean not null default true,
  constraint docai_engine_state_single check (id)
);
insert into public.docai_engine_state (id) values (true) on conflict (id) do nothing;

grant select on public.docai_engine_state to authenticated;
grant all on public.docai_engine_state to service_role;
alter table public.docai_engine_state enable row level security;
create policy "docai_engine_state_select" on public.docai_engine_state
  for select to authenticated using (public.is_approved(auth.uid()));

-- ══════════════════════════════════════════════════════════════
-- 5) Auditoria de consultas documentais
-- ══════════════════════════════════════════════════════════════
create table if not exists public.docai_query_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid,
  client_id bigint,
  agent_id uuid,
  query text,
  files_accessed jsonb not null default '[]'::jsonb,
  chunks_used int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists docai_query_log_created_idx on public.docai_query_log (created_at desc);

grant select on public.docai_query_log to authenticated;
grant all on public.docai_query_log to service_role;
alter table public.docai_query_log enable row level security;
create policy "docai_query_log_select_admin" on public.docai_query_log
  for select to authenticated using (public.has_role(auth.uid(), 'admin'));

-- ══════════════════════════════════════════════════════════════
-- 6) Busca híbrida (texto + vetor + metadados), sempre por cliente
-- ══════════════════════════════════════════════════════════════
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
  v_emb vector(1536);
begin
  if p_client_id is null then
    raise exception 'docai_buscar exige client_id';
  end if;

  v_q := websearch_to_tsquery('portuguese', coalesce(p_query, ''));
  if p_embedding is not null and length(p_embedding) > 10 then
    begin
      v_emb := p_embedding::vector(1536);
    exception when others then
      v_emb := null;
    end;
  end if;

  return query
  with base as (
    select c.*,
      case when v_q is null then 0::real else ts_rank_cd(c.tsv, v_q)::real end as st,
      case when v_emb is null or c.embedding is null then 0::real
           else (1 - (c.embedding <=> v_emb))::real end as sv,
      case when p_query is null or length(p_query) < 3 then 0::real
           else similarity(left(c.content, 2000), p_query)::real end as sim
    from public.docai_chunks c
    where c.client_id = p_client_id
      and (p_tipos is null or c.document_type = any(p_tipos))
      and (
        v_emb is not null
        or v_q is null
        or c.tsv @@ v_q
        or left(c.content, 2000) % coalesce(p_query, '')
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

revoke all on function public.docai_buscar(bigint, text, text, int, text[]) from public;
grant execute on function public.docai_buscar(bigint, text, text, int, text[]) to service_role;

create trigger docai_files_updated_at before update on public.docai_files
  for each row execute function public.update_updated_at_column();
create trigger docai_client_folders_updated_at before update on public.docai_client_folders
  for each row execute function public.update_updated_at_column();
create trigger docai_queue_updated_at before update on public.docai_queue
  for each row execute function public.update_updated_at_column();