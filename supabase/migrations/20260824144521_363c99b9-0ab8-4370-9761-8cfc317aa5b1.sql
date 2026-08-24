create or replace function public.dashboard_principal(p_days integer default 30)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_today date := (now() at time zone 'America/Sao_Paulo')::date;
  v_month_start date := date_trunc('month', (now() at time zone 'America/Sao_Paulo'))::date;
  v_from date := v_today - greatest(coalesce(p_days,30),0);
  v_res jsonb;
begin
  if auth.uid() is null or not public.is_approved(auth.uid()) then
    raise exception 'not authorized';
  end if;

  with lw as (
    select
      advbox_id,
      area,
      customer_id,
      customer_name,
      responsible_name,
      number,
      phase,
      coalesce(raw->>'status_closure','') <> '' as encerrado,
      lower(coalesce(raw->>'step','') || ' ' || coalesce(raw->>'stage','') || ' ' || coalesce(phase,'')) as etapa,
      nullif(raw->>'process_date','')::date as prazo,
      nullif(raw->>'created_at','')::timestamptz as criado
    from advbox_lawsuits
  ),
  ativos as (select * from lw where not encerrado),
  -- mesma regra da tela de Prazos (src/lib/prazo-utils.ts): etapas finalizadas não contam prazo
  prazo_base as (
    select * from ativos
    where prazo is not null
      and etapa !~ '(conclu|encerrad|arquivad|baixad|trânsito|transito)'
  ),
  proc as (
    select
      (select count(*) from ativos) ativos,
      (select count(*) from lw where encerrado) arquivados,
      (select count(*) from lw where criado::date >= v_month_start) novos_mes
  ),
  cli as (
    select
      (select count(distinct customer_id) from ativos where customer_id is not null) ativos,
      (select count(*) from advbox_clients
         where coalesce(nullif(raw->>'created_at','')::timestamptz, created_at)::date >= v_month_start) novos_mes,
      (select count(*) from advbox_clients) cadastrados
  ),
  pz as (
    select
      count(*) filter (where prazo = v_today) hoje,
      count(*) filter (where prazo < v_today) atrasados,
      count(*) filter (where prazo between v_today and v_today + 3) urgentes,
      count(*) filter (where prazo = v_today + 1) amanha
    from prazo_base
  ),
  tk as (
    select
      count(*) filter (where lower(coalesce(status,'')) = 'pending'
        and (nullif(date_deadline,'')::date is null or nullif(date_deadline,'')::date >= v_today)) pendentes,
      count(*) filter (where lower(coalesce(status,'')) = 'pending'
        and nullif(date_deadline,'')::date < v_today) atrasadas,
      count(*) filter (where lower(coalesce(status,'')) <> 'pending') concluidas_total,
      count(*) filter (where lower(coalesce(status,'')) <> 'pending' and nullif(date_deadline,'')::date = v_today) concluidas_hoje,
      count(*) filter (where lower(coalesce(status,'')) <> 'pending' and nullif(date_deadline,'')::date >= v_from) concluidas_periodo,
      max(synced_at) sincronizado_em,
      count(*) total
    from advbox_tarefas_cache
  ),
  pub as (
    select
      (select count(*) from publicacoes_dje p
        where not exists (select 1 from publicacoes_dje_reads r where r.publicacao_id = p.id)) novas,
      (select count(*) from publicacoes_dje where coalesce(data_disponibilizacao, created_at::date) = v_today) hoje,
      (select count(*) from publicacoes_dje where coalesce(data_disponibilizacao, created_at::date) >= v_today - 6) semana,
      (select count(*) from publicacoes_dje) total
  ),
  areas as (
    select coalesce(nullif(trim(area),''),'Não informado') nome, count(*) qtd
    from ativos group by 1 order by 2 desc
  ),
  resp_concluidas as (
    select coalesce(nullif(trim(responsible),''),'Sem responsável') nome, count(*) qtd
    from advbox_tarefas_cache
    where lower(coalesce(status,'')) <> 'pending' and nullif(date_deadline,'')::date >= v_from
    group by 1 order by 2 desc limit 5
  ),
  resp_pendentes as (
    select coalesce(nullif(trim(responsible),''),'Sem responsável') nome, count(*) qtd
    from advbox_tarefas_cache
    where lower(coalesce(status,'')) = 'pending'
    group by 1 order by 2 desc limit 5
  ),
  prazos_lista as (
    select advbox_id, number, customer_name, responsible_name, phase, prazo
    from prazo_base
    where prazo <= v_today + 7
    order by abs(prazo - v_today) asc, prazo desc
    limit 12
  ),
  atencao as (
    select
      (select count(*) from ativos where responsible_name is null or trim(responsible_name) = '') sem_responsavel,
      (select count(*) from ativos where number is null or trim(number) = '') sem_numero
  )
  select jsonb_build_object(
    'gerado_em', now(),
    'hoje', v_today,
    'periodo_dias', coalesce(p_days,30),
    'processos', (select to_jsonb(p) from proc p),
    'clientes', (select to_jsonb(c) from cli c),
    'prazos', (select to_jsonb(x) from pz x),
    'tarefas', (select to_jsonb(t) from tk t),
    'publicacoes', (select to_jsonb(u) from pub u),
    'areas', (select coalesce(jsonb_agg(to_jsonb(a)), '[]'::jsonb) from areas a),
    'top_responsaveis_concluidas', (select coalesce(jsonb_agg(to_jsonb(r)), '[]'::jsonb) from resp_concluidas r),
    'top_responsaveis_pendentes', (select coalesce(jsonb_agg(to_jsonb(r)), '[]'::jsonb) from resp_pendentes r),
    'prazos_urgentes', (select coalesce(jsonb_agg(to_jsonb(l)), '[]'::jsonb) from prazos_lista l),
    'atencao', (select to_jsonb(a) from atencao a),
    'fontes', jsonb_build_object(
      'processos_atualizado_em', (select max(updated_at) from advbox_lawsuits),
      'clientes_atualizado_em', (select max(updated_at) from advbox_clients),
      'tarefas_atualizado_em', (select max(synced_at) from advbox_tarefas_cache),
      'publicacoes_atualizado_em', (select max(created_at) from publicacoes_dje)
    )
  ) into v_res;

  return v_res;
end;
$$;

revoke all on function public.dashboard_principal(integer) from public;
grant execute on function public.dashboard_principal(integer) to authenticated;