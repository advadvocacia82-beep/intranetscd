alter table public.escritorio_config
  add column if not exists razao_social text,
  add column if not exists nome_fantasia text,
  add column if not exists cidade text,
  add column if not exists uf text,
  add column if not exists celular text;

alter table public.profiles
  add column if not exists rg text,
  add column if not exists oab text,
  add column if not exists cargo text,
  add column if not exists celular text;

create table if not exists public.doc_cliente_complemento (
  advbox_client_id bigint primary key,
  rg text, nacionalidade text, nome_mae text, estado_civil text, profissao text,
  representante_nome text, representante_cpf_cnpj text, representante_rg text,
  representante_data_nascimento date, representante_endereco text, representante_cep text,
  representante_cidade text, representante_uf text, representante_pais text,
  atualizado_por uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.doc_processo_complemento (
  advbox_lawsuit_id bigint primary key,
  tribunal text, vara text, comarca text, segmento_judiciario text,
  processo_originario text, fatos_fundamentos text, honorarios text,
  data_transito date, data_arquivamento date,
  atualizado_por uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

grant select, insert, update, delete on public.doc_cliente_complemento to authenticated;
grant all on public.doc_cliente_complemento to service_role;
grant select, insert, update, delete on public.doc_processo_complemento to authenticated;
grant all on public.doc_processo_complemento to service_role;

alter table public.doc_cliente_complemento enable row level security;
alter table public.doc_processo_complemento enable row level security;

create policy "Autenticados gerenciam complemento de cliente"
  on public.doc_cliente_complemento for all to authenticated
  using (true) with check (true);

create policy "Autenticados gerenciam complemento de processo"
  on public.doc_processo_complemento for all to authenticated
  using (true) with check (true);

create trigger doc_cliente_complemento_updated_at
  before update on public.doc_cliente_complemento
  for each row execute function public.update_updated_at_column();

create trigger doc_processo_complemento_updated_at
  before update on public.doc_processo_complemento
  for each row execute function public.update_updated_at_column();