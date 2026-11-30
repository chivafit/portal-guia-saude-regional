-- Etapa 14 — Medição de uso própria, sem cookies e sem identificar pessoas.
--
-- * Nenhum identificador de visitante, IP, user agent ou horário exato é guardado:
--   o evento tem só o dia, o tipo, a página (tipo + slug) e o detalhe do evento.
-- * Só a Edge Function "collect" (chave de serviço) grava, por analytics_ingest.
--   Ninguém lê os eventos brutos pela API; a leitura é por funções agregadas.
-- * Retenção: eventos brutos 90 dias; agregados diários 5 anos (analytics_rollup).
-- * Termos de busca com 5 ou mais dígitos são descartados (podem ser telefone/CPF).

begin;

create table if not exists public.analytics_events (
  id bigint generated always as identity primary key,
  day date not null default ((now() at time zone 'America/Sao_Paulo')::date),
  kind text not null check (kind in ('view', 'contact_click', 'search', 'lead', 'app_open', 'vital')),
  page_type text not null default 'other' check (page_type in
    ('home', 'professional', 'organization', 'article', 'podcast', 'magazine', 'anuncie', 'search', 'city', 'content', 'other')),
  slug text check (slug ~ '^[a-z0-9][a-z0-9-]{0,159}$'),
  channel text check (channel in ('phone', 'whatsapp', 'map', 'site', 'email')),
  term text check (char_length(term) between 1 and 80),
  results integer check (results between 0 and 100000),
  metric text check (metric in ('LCP', 'INP', 'CLS', 'FCP', 'TTFB')),
  value numeric check (value >= 0 and value < 600000),
  source text not null default 'web' check (source in ('web', 'app'))
);
create index if not exists analytics_events_day_idx on public.analytics_events (day);

create table if not exists public.analytics_daily (
  day date not null,
  kind text not null,
  page_type text not null,
  slug text not null default '',
  channel text not null default '',
  term text not null default '',
  zero_results boolean not null default false,
  metric text not null default '',
  source text not null default 'web',
  events integer not null check (events >= 0),
  -- Distribuição dos Web Vitals do dia em faixas ({"faixa": quantidade}); somável entre dias,
  -- para calcular o p75 de qualquer período sem guardar os eventos brutos.
  value_hist jsonb,
  primary key (day, kind, page_type, slug, channel, term, zero_results, metric, source)
);
create index if not exists analytics_daily_slug_idx on public.analytics_daily (slug, day) where slug <> '';

alter table public.analytics_events enable row level security;
alter table public.analytics_daily enable row level security;
revoke all on public.analytics_events, public.analytics_daily from public, anon, authenticated;

-- Normaliza o termo de busca: minúsculas, espaços simples, até 80 caracteres;
-- descarta termos com 5+ dígitos (telefone, CPF, registro) para não guardar dado pessoal.
create or replace function authz.analytics_clean_term(p text)
returns text language sql immutable set search_path = '' as $$
  select case
    when p is null then null
    when (select count(*) from regexp_matches(p, '[0-9]', 'g')) >= 5 then null
    else nullif(left(btrim(regexp_replace(lower(p), '\s+', ' ', 'g')), 80), '')
  end
$$;

-- Faixa do Web Vital: CLS em centésimos; tempos em 50 ms até 2 s, 100 ms até 6 s, 500 ms acima.
-- O p75 calculado pelas faixas erra no máximo a largura da faixa.
create or replace function authz.analytics_bucket(p_metric text, p_value numeric)
returns numeric language sql immutable set search_path = '' as $$
  select case
    when p_metric = 'CLS' then floor(p_value * 100) / 100
    when p_value < 2000 then floor(p_value / 50) * 50
    when p_value < 6000 then floor(p_value / 100) * 100
    else floor(p_value / 500) * 500
  end
$$;

-- Recebe um lote da Edge Function. Itens inválidos são ignorados, sem erro.
create or replace function public.analytics_ingest(p_events jsonb)
returns integer language plpgsql volatile security definer set search_path = '' as $$
declare
  item jsonb;
  inserted integer := 0;
  v_kind text; v_page text; v_slug text; v_channel text; v_term text; v_results integer;
  v_metric text; v_value numeric; v_source text;
begin
  if jsonb_typeof(p_events) <> 'array' then return 0; end if;
  for item in select value from jsonb_array_elements(p_events) with ordinality as e(value, n) where n <= 50 loop
    begin
      if jsonb_typeof(item) <> 'object' then continue; end if;
      v_kind := item ->> 'kind';
      v_page := coalesce(item ->> 'page_type', 'other');
      v_slug := nullif(item ->> 'slug', '');
      v_channel := case when v_kind = 'contact_click' then item ->> 'channel' end;
      v_term := case when v_kind = 'search' then authz.analytics_clean_term(item ->> 'term') end;
      v_results := case when v_kind = 'search' and (item ->> 'results') ~ '^[0-9]{1,6}$' then (item ->> 'results')::integer end;
      v_metric := case when v_kind = 'vital' then item ->> 'metric' end;
      v_value := case when v_kind = 'vital' and (item ->> 'value') ~ '^[0-9]{1,6}(\.[0-9]{1,6})?$' then (item ->> 'value')::numeric end;
      v_source := coalesce(item ->> 'source', 'web');
      if v_kind = 'contact_click' and v_channel is null then continue; end if;
      if v_kind = 'vital' and (v_metric is null or v_value is null) then continue; end if;
      insert into public.analytics_events (kind, page_type, slug, channel, term, results, metric, value, source)
      values (v_kind, v_page, v_slug, v_channel, v_term, v_results, v_metric, v_value, v_source);
      inserted := inserted + 1;
    exception when check_violation or not_null_violation or invalid_text_representation or numeric_value_out_of_range then
      continue;
    end;
  end loop;
  return inserted;
end $$;

-- Recalcula os agregados diários do período (idempotente) e aplica a retenção.
-- Roda pela equipe (botão no painel) ou junto com a publicação, enquanto não há agendador.
create or replace function public.analytics_rollup(p_from date default null, p_to date default null)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  today date := (now() at time zone 'America/Sao_Paulo')::date;
  d_from date := coalesce(p_from, today - 7);
  d_to date := coalesce(p_to, today);
  n integer;
  purged integer;
begin
  if coalesce(auth.role(), '') <> 'service_role'
     and not (authz.has_permission('commercial.read_metrics') or authz.has_permission('content.publish')) then
    raise exception 'Sem permissão para atualizar os indicadores' using errcode = '42501';
  end if;
  if d_from > d_to or d_to - d_from > 366 then
    raise exception 'Período inválido' using errcode = '22023';
  end if;
  -- Só recalcula dias que ainda têm eventos brutos (90 dias): os agregados mais antigos
  -- não podem ser refeitos e ficam preservados.
  d_from := greatest(d_from, today - 90);
  if d_from > d_to then
    return jsonb_build_object('from', d_from, 'to', d_to, 'rows', 0, 'purged_events', 0, 'note', 'período fora da janela de 90 dias');
  end if;
  delete from public.analytics_daily where day between d_from and d_to;
  insert into public.analytics_daily (day, kind, page_type, slug, channel, term, zero_results, metric, source, events, value_hist)
  select day, kind, page_type, slug, channel, term, zero_results, metric, source, sum(cnt)::integer,
         case when kind = 'vital' then jsonb_object_agg(bucket::text, cnt) end
  from (
    select day, kind, page_type, coalesce(slug, '') as slug, coalesce(channel, '') as channel, coalesce(term, '') as term,
           coalesce(kind = 'search' and results = 0, false) as zero_results, coalesce(metric, '') as metric, source,
           case when kind = 'vital' then authz.analytics_bucket(metric, value) else 0 end as bucket,
           count(*) as cnt
    from public.analytics_events
    where day between d_from and d_to
    group by 1, 2, 3, 4, 5, 6, 7, 8, 9, 10
  ) b
  group by day, kind, page_type, slug, channel, term, zero_results, metric, source;
  get diagnostics n = row_count;
  delete from public.analytics_events where day < today - 90;
  get diagnostics purged = row_count;
  delete from public.analytics_daily where day < (today - interval '5 years')::date;
  return jsonb_build_object('from', d_from, 'to', d_to, 'rows', n, 'purged_events', purged);
end $$;

-- Painel da equipe: indicadores agregados do período.
create or replace function public.admin_analytics(p_from date, p_to date)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not (authz.has_permission('commercial.read_metrics') or authz.has_permission('content.manage')
          or authz.has_permission('directory.read_private')) then
    raise exception 'Sem permissão para consultar os indicadores' using errcode = '42501';
  end if;
  if p_from is null or p_to is null or p_from > p_to or p_to - p_from > 366 then
    raise exception 'Período inválido' using errcode = '22023';
  end if;
  return (
    with d as (select * from public.analytics_daily where day between p_from and p_to)
    select jsonb_build_object(
      'updated_until', (select max(day) from public.analytics_daily),
      'by_day', coalesce((select jsonb_agg(x order by x.day) from (
          select day, sum(events) filter (where kind = 'view') as views,
                 sum(events) filter (where kind = 'contact_click') as contacts,
                 sum(events) filter (where kind = 'search') as searches,
                 sum(events) filter (where kind = 'lead') as leads
          from d group by day) x), '[]'),
      'views_by_section', coalesce((select jsonb_agg(x order by x.total desc) from (
          select page_type as label, sum(events)::integer as total from d where kind = 'view' group by 1) x), '[]'),
      'top_profiles', coalesce((select jsonb_agg(x order by x.total desc, x.label) from (
          select slug as label, page_type, sum(events)::integer as total from d
          where kind = 'view' and page_type in ('professional', 'organization') and slug <> ''
          group by 1, 2 order by 3 desc, 1 limit 20) x), '[]'),
      'contacts_by_channel', coalesce((select jsonb_agg(x order by x.total desc) from (
          select channel as label, sum(events)::integer as total from d where kind = 'contact_click' group by 1) x), '[]'),
      'top_contacted', coalesce((select jsonb_agg(x order by x.total desc, x.label) from (
          select slug as label, page_type, sum(events)::integer as total from d
          where kind = 'contact_click' and slug <> '' group by 1, 2 order by 3 desc, 1 limit 20) x), '[]'),
      'searches_without_results', coalesce((select jsonb_agg(x order by x.total desc, x.label) from (
          select term as label, sum(events)::integer as total from d
          where kind = 'search' and zero_results and term <> '' group by 1 order by 2 desc, 1 limit 30) x), '[]'),
      'top_searches', coalesce((select jsonb_agg(x order by x.total desc, x.label) from (
          select term as label, sum(events)::integer as total from d
          where kind = 'search' and term <> '' group by 1 order by 2 desc, 1 limit 30) x), '[]'),
      'leads', coalesce((select sum(events)::integer from d where kind = 'lead'), 0),
      'app_opens', coalesce((select sum(events)::integer from d where kind = 'app_open'), 0),
      'vitals', coalesce((select jsonb_agg(x order by x.label) from (
          -- p75 do período a partir das faixas somadas de todos os dias, páginas e origens.
          select metric as label, sum(n)::integer as samples,
                 min(bucket) filter (where cumulative >= 0.75 * total) as p75
          from (
            select metric, bucket, n,
                   sum(n) over (partition by metric order by bucket) as cumulative,
                   sum(n) over (partition by metric) as total
            from (
              select d.metric, h.key::numeric as bucket, sum(h.value::integer) as n
              from d, jsonb_each_text(d.value_hist) h
              where d.kind = 'vital' group by 1, 2
            ) per_bucket
          ) dist group by metric) x), '[]')
    ));
end $$;

-- Relatório do titular: só os cadastros com vínculo ativo, por mês.
create or replace function public.my_metrics(p_from date, p_to date)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not authz.has_permission('metrics.own') then
    raise exception 'Sem permissão para consultar indicadores' using errcode = '42501';
  end if;
  if p_from is null or p_to is null or p_from > p_to or p_to - p_from > 730 then
    raise exception 'Período inválido' using errcode = '22023';
  end if;
  return coalesce((
    with mine as (
      select 'professional'::text as page_type, p.slug, p.name from public.professionals p
        where authz.is_professional_member(p.id)
      union all
      select 'organization', o.slug, o.name from public.organizations o
        where authz.is_organization_member(o.id)
    )
    select jsonb_agg(x order by x.month desc, x.name) from (
      select to_char(date_trunc('month', d.day), 'YYYY-MM') as month, m.name, m.page_type, m.slug,
             sum(d.events) filter (where d.kind = 'view')::integer as views,
             sum(d.events) filter (where d.kind = 'contact_click' and d.channel = 'phone')::integer as phone,
             sum(d.events) filter (where d.kind = 'contact_click' and d.channel = 'whatsapp')::integer as whatsapp,
             sum(d.events) filter (where d.kind = 'contact_click' and d.channel = 'map')::integer as map,
             sum(d.events) filter (where d.kind = 'contact_click' and d.channel in ('site', 'email'))::integer as other_contacts
      from mine m
      join public.analytics_daily d on d.page_type = m.page_type and d.slug = m.slug
      where d.day between p_from and p_to
      group by 1, 2, 3, 4
    ) x), '[]'::jsonb);
end $$;

revoke all on function public.analytics_ingest(jsonb), public.analytics_rollup(date, date),
  public.admin_analytics(date, date), public.my_metrics(date, date) from public, anon, authenticated;
grant execute on function public.analytics_ingest(jsonb) to service_role;
grant execute on function public.analytics_rollup(date, date) to authenticated, service_role;
grant execute on function public.admin_analytics(date, date), public.my_metrics(date, date) to authenticated;

commit;
