alter table public.doc_variaveis
  add column if not exists negrito boolean not null default false,
  add column if not exists caixa text not null default 'nenhuma',
  add column if not exists prefixo text,
  add column if not exists sufixo text,
  add column if not exists fallback text,
  add column if not exists obrigatoria boolean not null default false,
  add column if not exists papel text;

alter table public.doc_config_global
  add column if not exists formatacao_v2 boolean not null default false;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'doc_variaveis_caixa_check') then
    alter table public.doc_variaveis
      add constraint doc_variaveis_caixa_check
      check (caixa in ('nenhuma','maiuscula','minuscula','titulo'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'doc_variaveis_papel_check') then
    alter table public.doc_variaveis
      add constraint doc_variaveis_papel_check
      check (papel is null or papel in ('outorgante','outorgado','contratante','contratado','requerente','requerido','autor','reu','exequente','executado','inventariante','representante','representado','advogado','sociedade'));
  end if;
end $$;

-- Seed nominal: negrito somente em nome próprio / razão social. Uma chave por vez.
-- Libera o novo formato bloco_rich (nome próprio em negrito, resto normal).
alter table public.doc_variaveis drop constraint if exists doc_variaveis_formato_chk;
alter table public.doc_variaveis
  add constraint doc_variaveis_formato_chk
  check (formato in ('texto','bloco','bloco_rich','numero','data','data_extenso','moeda','moeda_extenso','documento','telefone','email','url','processo'));

update public.doc_variaveis set negrito = false;
update public.doc_variaveis set negrito = true where chave = 'cli_nome_completo';
update public.doc_variaveis set negrito = true where chave = 'cli_primeiro_nome';
update public.doc_variaveis set negrito = true where chave = 'cli_sobrenome';
update public.doc_variaveis set negrito = true where chave = 'rep_nome';
update public.doc_variaveis set negrito = true where chave = 'esc_razao_social';
update public.doc_variaveis set negrito = true where chave = 'esc_nome_fantasia';
update public.doc_variaveis set negrito = true where chave = 'esc_outorgados';
update public.doc_variaveis set negrito = true where chave = 'esc_gestores';
update public.doc_variaveis set negrito = true where chave = 'usr_nome';
update public.doc_variaveis set negrito = true where chave = 'prc_parte_contraria';
update public.doc_variaveis set negrito = true where chave = 'man_nome_falecido';
update public.doc_variaveis set negrito = true where chave = 'man_nome_credor';

-- Qualificação já devolve o nome próprio em negrito (formato bloco_rich).
update public.doc_variaveis set negrito = false, formato = 'bloco_rich' where chave = 'cli_qualificacao';
update public.doc_variaveis set formato = 'bloco_rich' where chave = 'esc_outorgados';

update public.doc_variaveis set papel = 'sociedade' where chave in ('esc_razao_social','esc_nome_fantasia','esc_outorgados');
update public.doc_variaveis set papel = 'advogado' where chave = 'usr_nome';

-- Proteção: qualquer escrita em doc_templates.conteudo grava a versão anterior.
create or replace function public.doc_templates_versionar_conteudo()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'UPDATE'
     and coalesce(new.conteudo, '') <> coalesce(old.conteudo, '')
     and coalesce(old.conteudo, '') <> '' then
    insert into public.doc_template_versoes (template_id, conteudo, criado_por, versao)
    values (
      old.id,
      old.conteudo,
      auth.uid(),
      coalesce((select max(versao) + 1 from public.doc_template_versoes where template_id = old.id), 1)
    );
  end if;
  return new;
end $$;

drop trigger if exists trg_doc_templates_versionar_conteudo on public.doc_templates;
create trigger trg_doc_templates_versionar_conteudo
  before update on public.doc_templates
  for each row execute function public.doc_templates_versionar_conteudo();