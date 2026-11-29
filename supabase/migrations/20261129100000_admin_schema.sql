-- Etapa 9 — Painel administrativo: estrutura de gestão.
-- Aditiva: nenhum dado existente é removido e nada é publicado. O campo `published`
-- continua sendo o controle de visibilidade pública; `editorial_status` acrescenta
-- o fluxo rascunho → em revisão → aprovado → publicado → arquivado e fica sempre
-- sincronizado com `published` (publicado ⇔ published = true).

-- ---------------------------------------------------------------------------
-- 1. Fluxo editorial e rastreio de alterações
-- ---------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['professionals', 'organizations', 'specialties', 'insurance_plans', 'cities',
    'articles', 'magazines', 'podcasts', 'health_events', 'pharmacy_shifts'] loop
    execute format('alter table public.%I add column if not exists editorial_status text', t);
    execute format('update public.%I set editorial_status = case when published then ''published'' else ''draft'' end where editorial_status is null', t);
    execute format('alter table public.%I alter column editorial_status set default ''draft'', alter column editorial_status set not null', t);
    if not exists (select 1 from pg_constraint where conname = t || '_editorial_status_check') then
      execute format('alter table public.%I add constraint %I check (editorial_status in (''draft'', ''in_review'', ''approved'', ''published'', ''archived''))', t, t || '_editorial_status_check');
    end if;
    execute format('alter table public.%I add column if not exists created_at timestamptz not null default now()', t);
    execute format('alter table public.%I add column if not exists updated_at timestamptz not null default now()', t);
    execute format('alter table public.%I add column if not exists updated_by uuid', t);
    execute format('alter table public.%I add column if not exists archived_at timestamptz', t);
    execute format('alter table public.%I add column if not exists review_note text', t);
    execute format('create index if not exists %I on public.%I (editorial_status)', t || '_editorial_status_idx', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- 2. Campos de gestão por módulo (todos opcionais; nada é preenchido por suposição)
-- ---------------------------------------------------------------------------
alter table public.professionals
  add column if not exists display_name text,
  add column if not exists whatsapp text,
  add column if not exists website text,
  add column if not exists instagram text,
  add column if not exists verification_status text,
  add column if not exists last_verified_at date;

alter table public.organizations
  add column if not exists gallery_urls text[] not null default '{}';

create table if not exists public.organization_professionals (
  organization_id uuid not null references public.organizations(id) on delete cascade,
  professional_id uuid not null references public.professionals(id) on delete cascade,
  primary key (organization_id, professional_id)
);
create index if not exists organization_professionals_professional_idx on public.organization_professionals (professional_id);

alter table public.specialties
  add column if not exists category text,
  add column if not exists synonyms text[] not null default '{}',
  add column if not exists icon text;

alter table public.cities
  add column if not exists region text,
  add column if not exists institutional_info text;

alter table public.articles
  add column if not exists subtitle text,
  add column if not exists excerpt text,
  add column if not exists author text,
  add column if not exists author_role text,
  add column if not exists category text,
  add column if not exists tags text[] not null default '{}',
  add column if not exists cover_alt text,
  add column if not exists published_on date,
  add column if not exists meta_title text,
  add column if not exists meta_description text,
  add column if not exists canonical_url text,
  add column if not exists body_html text,
  add column if not exists related_professionals uuid[] not null default '{}',
  add column if not exists related_organizations uuid[] not null default '{}',
  add column if not exists related_podcasts uuid[] not null default '{}';

-- O corpo em HTML só aceita a marcação do editor; a sanitização acontece no painel e
-- esta checagem impede que scripts ou manipuladores de evento cheguem ao banco.
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'articles_body_html_safe_check') then
    alter table public.articles add constraint articles_body_html_safe_check check (
      body_html is null or (
        body_html !~* '<\s*(script|style|iframe|object|embed|form|input|svg|math|link|meta)'
        and body_html !~* '\son[a-z]+\s*='
        and body_html !~* 'javascript\s*:'
        and body_html !~* 'data\s*:\s*text/html'
        and char_length(body_html) <= 200000));
  end if;
end $$;

alter table public.magazines
  add column if not exists year integer,
  add column if not exists description text,
  add column if not exists flipbook_dir text,
  add column if not exists flipbook_pages integer,
  add column if not exists sort_order integer;

alter table public.podcasts
  add column if not exists guest text,
  add column if not exists description text,
  add column if not exists published_on date,
  add column if not exists duration text,
  add column if not exists cover_url text,
  add column if not exists related_professionals uuid[] not null default '{}',
  add column if not exists related_organizations uuid[] not null default '{}';

alter table public.health_events
  add column if not exists event_type text,
  add column if not exists description text,
  add column if not exists ends_at timestamptz,
  add column if not exists location text,
  add column if not exists organizer text,
  add column if not exists audience text,
  add column if not exists link_url text,
  add column if not exists image_url text;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'health_events_period_check') then
    alter table public.health_events add constraint health_events_period_check check (ends_at is null or ends_at >= starts_at);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'health_events_type_check') then
    alter table public.health_events add constraint health_events_type_check check (event_type is null or event_type in
      ('vacinacao', 'evento', 'palestra', 'mutirao', 'campanha', 'acao-municipal', 'institucional'));
  end if;
end $$;

alter table public.pharmacy_shifts
  add column if not exists verified_at date,
  add column if not exists notes text;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'pharmacy_shifts_period_check') then
    alter table public.pharmacy_shifts add constraint pharmacy_shifts_period_check check (ends_at > starts_at);
  end if;
end $$;

-- Preenche os campos novos a partir dos dados já migrados (sem inventar valores).
update public.articles set
  excerpt = coalesce(excerpt, nullif(public_article ->> 'excerpt', '')),
  author = coalesce(author, nullif(public_article ->> 'author', '')),
  author_role = coalesce(author_role, nullif(public_article ->> 'authorRole', '')),
  category = coalesce(category, nullif(public_article ->> 'category', '')),
  published_on = coalesce(published_on, (
    select make_date(m[3]::int, array_position(array['janeiro','fevereiro','março','abril','maio','junho','julho',
      'agosto','setembro','outubro','novembro','dezembro'], lower(m[2])), m[1]::int)
    from regexp_match(public_article ->> 'date', '^(\d{1,2}) de ([a-zç]+) de (\d{4})$') m))
where public_article is not null;

update public.magazines set
  year = coalesce(year, nullif(public_edition ->> 'year', '')::int),
  description = coalesce(description, nullif(public_edition ->> 'description', '')),
  flipbook_dir = coalesce(flipbook_dir, public_edition -> 'flipbook' ->> 'dir'),
  flipbook_pages = coalesce(flipbook_pages, (public_edition -> 'flipbook' ->> 'pages')::int),
  sort_order = coalesce(sort_order, edition)
where public_edition is not null;

update public.podcasts set
  guest = coalesce(guest, nullif(public_episode ->> 'guest', '')),
  description = coalesce(description, nullif(public_episode ->> 'topic', '')),
  published_on = coalesce(published_on, nullif(public_episode ->> 'publishedAt', '')::date),
  duration = coalesce(duration, nullif(public_episode ->> 'duration', '')),
  cover_url = coalesce(cover_url, nullif(public_episode ->> 'imageUrl', ''))
where public_episode is not null;

-- ---------------------------------------------------------------------------
-- 3. Comercial: planos configuráveis (sem preços inventados) e vínculos
-- ---------------------------------------------------------------------------
create table if not exists public.commercial_plans (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (char_length(name) between 2 and 80),
  description text check (char_length(description) <= 2000),
  benefits text[] not null default '{}',
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid
);

alter table public.advertisers
  add column if not exists contact_name text,
  add column if not exists contact_email text,
  add column if not exists contact_phone text,
  add column if not exists plan_id uuid references public.commercial_plans(id) on delete set null,
  add column if not exists starts_on date,
  add column if not exists ends_on date,
  add column if not exists contracted_highlights text[] not null default '{}',
  add column if not exists internal_notes text,
  add column if not exists updated_by uuid;
create index if not exists advertisers_plan_idx on public.advertisers (plan_id);
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'advertisers_period_check') then
    alter table public.advertisers add constraint advertisers_period_check check (ends_on is null or starts_on is null or ends_on >= starts_on);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'advertisers_notes_check') then
    alter table public.advertisers add constraint advertisers_notes_check check (char_length(internal_notes) <= 5000);
  end if;
end $$;

create table if not exists public.advertiser_professionals (
  advertiser_id uuid not null references public.advertisers(id) on delete cascade,
  professional_id uuid not null references public.professionals(id) on delete cascade,
  primary key (advertiser_id, professional_id)
);
create index if not exists advertiser_professionals_professional_idx on public.advertiser_professionals (professional_id);
create table if not exists public.advertiser_organizations (
  advertiser_id uuid not null references public.advertisers(id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  primary key (advertiser_id, organization_id)
);
create index if not exists advertiser_organizations_organization_idx on public.advertiser_organizations (organization_id);

-- ---------------------------------------------------------------------------
-- 4. Solicitações: estados unificados
-- ---------------------------------------------------------------------------
alter table public.inclusion_requests
  add column if not exists request_type text not null default 'inclusion',
  add column if not exists review_note text,
  add column if not exists reviewed_by uuid,
  add column if not exists reviewed_at timestamptz,
  add column if not exists updated_at timestamptz not null default now();
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'inclusion_requests_status_check') then
    alter table public.inclusion_requests add constraint inclusion_requests_status_check check (status in
      ('pending', 'in_review', 'awaiting_info', 'approved', 'rejected', 'completed'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'inclusion_requests_type_check') then
    alter table public.inclusion_requests add constraint inclusion_requests_type_check check (request_type in ('inclusion', 'correction', 'commercial'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'inclusion_requests_note_check') then
    alter table public.inclusion_requests add constraint inclusion_requests_note_check check (char_length(review_note) <= 2000);
  end if;
end $$;

alter table public.profile_update_requests drop constraint if exists profile_update_requests_status_check;
alter table public.profile_update_requests add constraint profile_update_requests_status_check check (status in
  ('pending', 'in_review', 'awaiting_info', 'approved', 'rejected', 'completed', 'cancelled'));

-- ---------------------------------------------------------------------------
-- 5. Biblioteca de mídia: texto alternativo, substituição e mais tipos
-- ---------------------------------------------------------------------------
alter table public.media_assets
  add column if not exists alt_text text,
  add column if not exists replaced_by uuid references public.media_assets(id) on delete set null,
  add column if not exists notes text;
alter table public.media_assets drop constraint if exists media_assets_entity_type_check;
alter table public.media_assets add constraint media_assets_entity_type_check check (entity_type in
  ('professional', 'organization', 'article', 'magazine', 'podcast', 'event', 'advertiser', 'city', 'general'));
alter table public.media_assets drop constraint if exists media_assets_role_check;
alter table public.media_assets add constraint media_assets_role_check check (role in
  ('photo', 'logo', 'cover', 'pdf', 'page', 'guest-image', 'gallery', 'image'));
create index if not exists media_assets_sha256_idx on public.media_assets (sha256);

-- ---------------------------------------------------------------------------
-- 6. Histórico de slugs (preserva URLs públicas e prepara redirecionamentos)
-- ---------------------------------------------------------------------------
create table if not exists public.slug_history (
  id bigint generated always as identity primary key,
  entity_type text not null,
  entity_id uuid not null,
  old_slug text not null,
  new_slug text not null,
  changed_by uuid,
  changed_at timestamptz not null default now()
);
create index if not exists slug_history_lookup_idx on public.slug_history (entity_type, old_slug);
create index if not exists slug_history_entity_idx on public.slug_history (entity_type, entity_id);

create or replace function authz.track_slug()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' or new.slug is distinct from old.slug then
    if new.slug is null or new.slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' or char_length(new.slug) > 120 then
      raise exception 'Slug inválido: use letras minúsculas, números e hífens' using errcode = '22023';
    end if;
    if exists (select 1 from public.slug_history h
               where h.entity_type = tg_table_name and h.old_slug = new.slug and h.entity_id <> new.id) then
      raise exception 'Este endereço já pertenceu a outro registro e continua reservado para redirecionamento' using errcode = '23505';
    end if;
  end if;
  if tg_op = 'UPDATE' and new.slug is distinct from old.slug then
    insert into public.slug_history (entity_type, entity_id, old_slug, new_slug, changed_by)
    values (tg_table_name, new.id, old.slug, new.slug, auth.uid());
  end if;
  return new;
end $$;

-- ---------------------------------------------------------------------------
-- 7. Sincronização de status, autoria e JSON público (sem divergência)
-- ---------------------------------------------------------------------------
create or replace function authz.editorial_sync()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if new.editorial_status is null or (new.published and new.editorial_status = 'draft') then
      new.editorial_status := case when new.published then 'published' else 'draft' end;
    end if;
  elsif new.editorial_status is distinct from old.editorial_status then
    null;  -- o status manda
  elsif new.published is distinct from old.published then
    new.editorial_status := case when new.published then 'published'
                                 when old.editorial_status = 'published' then 'approved'
                                 else old.editorial_status end;
  end if;
  new.published := (new.editorial_status = 'published');
  if new.editorial_status = 'archived' then
    if tg_op = 'INSERT' or old.editorial_status is distinct from 'archived' then new.archived_at := now(); end if;
  else
    new.archived_at := null;
  end if;
  new.updated_at := now();
  new.updated_by := coalesce(auth.uid(), new.updated_by);
  -- Conteúdo editorial: aprovar, publicar ou arquivar exige content.publish (editor só envia para revisão).
  if auth.uid() is not null and tg_table_name in ('articles', 'magazines', 'podcasts', 'health_events')
     and new.editorial_status in ('approved', 'published', 'archived')
     and (tg_op = 'INSERT' or new.editorial_status is distinct from old.editorial_status)
     and not (authz.has_permission('content.publish', nullif(to_jsonb(new) ->> 'city_id', '')::uuid) or authz.is_legacy_admin()) then
    raise exception 'Sem permissão para aprovar, publicar ou arquivar conteúdo' using errcode = '42501';
  end if;
  return new;
end $$;

create or replace function authz.public_json_sync()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'professionals' then
    new.public_profile := coalesce(new.public_profile, '{}'::jsonb) || jsonb_build_object(
      'name', new.name, 'slug', new.slug,
      'registration', coalesce(new.registration, ''),
      'primaryPhone', coalesce(new.phone, ''),
      'summary', coalesce(new.bio, ''),
      'canonicalUrl', 'https://www.guiasaude.app.br/profissionais/' || new.slug || '/');
  elsif tg_table_name = 'organizations' then
    new.public_record := coalesce(new.public_record, '{}'::jsonb) || jsonb_build_object(
      'name', new.name, 'slug', new.slug, 'category', new.category,
      'phone', coalesce(new.phone, ''), 'address', coalesce(new.address, ''),
      'whatsapp', coalesce(new.whatsapp, ''), 'website', coalesce(new.website, ''),
      'hours', coalesce(new.hours, ''), 'summary', coalesce(new.summary, ''),
      'services', to_jsonb(coalesce(new.services, '{}'::text[])));
  elsif tg_table_name = 'articles' then
    new.public_article := coalesce(new.public_article, '{}'::jsonb) || jsonb_build_object(
      'title', new.title, 'slug', new.slug,
      'excerpt', coalesce(new.excerpt, ''), 'author', coalesce(new.author, ''),
      'authorRole', coalesce(new.author_role, ''), 'category', coalesce(new.category, ''));
  elsif tg_table_name = 'magazines' then
    new.public_edition := coalesce(new.public_edition, '{}'::jsonb) || jsonb_build_object(
      'title', new.title, 'slug', new.slug, 'description', coalesce(new.description, ''))
      || case when new.year is not null then jsonb_build_object('year', new.year::text) else '{}'::jsonb end;
  elsif tg_table_name = 'podcasts' then
    new.public_episode := coalesce(new.public_episode, '{}'::jsonb) || jsonb_build_object(
      'slug', new.slug, 'guest', coalesce(new.guest, ''), 'topic', coalesce(new.description, new.title),
      'duration', coalesce(new.duration, ''), 'episodeUrl', coalesce(new.media_url, ''),
      'imageUrl', coalesce(new.cover_url, ''))
      || case when new.published_on is not null then jsonb_build_object('publishedAt', new.published_on::text) else '{}'::jsonb end;
  end if;
  return new;
end $$;

create or replace function authz.touch_row()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  new.updated_at := now();
  new.updated_by := coalesce(auth.uid(), new.updated_by);
  return new;
end $$;

-- Auditoria: inclui status editorial e slug entre os valores registrados.
create or replace function authz.audit_row()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  safe_columns constant text[] := array['status', 'role_key', 'city_id', 'published', 'featured', 'featured_kind',
    'sponsored', 'relationship', 'active', 'plan', 'target_type', 'request_type', 'require_mfa_for_staff',
    'expires_at', 'bucket', 'object_path', 'editorial_status', 'slug', 'plan_id', 'starts_on', 'ends_on'];
  old_j jsonb := case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) else '{}'::jsonb end;
  new_j jsonb := case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) else '{}'::jsonb end;
  changed text[];
  values_j jsonb := '{}'::jsonb;
  col text;
  row_id text := coalesce(new_j ->> 'id', old_j ->> 'id', new_j ->> 'user_id', old_j ->> 'user_id',
    concat_ws(':', coalesce(new_j, old_j) ->> 'advertiser_id', coalesce(new_j, old_j) ->> 'organization_id',
      coalesce(new_j, old_j) ->> 'professional_id', coalesce(new_j, old_j) ->> 'specialty_id', coalesce(new_j, old_j) ->> 'insurance_id'));
begin
  if tg_op = 'UPDATE' then
    select array_agg(k) into changed from jsonb_object_keys(new_j) k
      where k not in ('updated_at', 'updated_by') and new_j -> k is distinct from old_j -> k;
    if changed is null then return new; end if;
  else
    select array_agg(k) into changed from jsonb_object_keys(case when tg_op = 'INSERT' then new_j else old_j end) k;
  end if;
  foreach col in array coalesce(changed, '{}') loop
    if col = any (safe_columns) then
      values_j := values_j || jsonb_build_object(col, jsonb_build_object(
        'old', case when tg_op = 'INSERT' then null else old_j -> col end,
        'new', case when tg_op = 'DELETE' then null else new_j -> col end));
    end if;
  end loop;
  perform authz.write_audit(tg_table_name || '.' || lower(tg_op), tg_table_name, row_id,
    jsonb_build_object('changed', to_jsonb(coalesce(changed, '{}')), 'values', values_j),
    nullif(coalesce(new_j ->> 'city_id', old_j ->> 'city_id'), '')::uuid);
  return coalesce(new, old);
end $$;

do $$
declare t text;
begin
  -- Status editorial (o nome garante execução antes de enforce_content_publish).
  foreach t in array array['professionals', 'organizations', 'specialties', 'insurance_plans', 'cities',
    'articles', 'magazines', 'podcasts', 'health_events', 'pharmacy_shifts'] loop
    execute format('drop trigger if exists editorial_sync on public.%I', t);
    execute format('create trigger editorial_sync before insert or update on public.%I for each row execute function authz.editorial_sync()', t);
    if not exists (select 1 from pg_trigger where tgname = 'audit_row' and tgrelid = ('public.' || t)::regclass) then
      execute format('create trigger audit_row after insert or update or delete on public.%I for each row execute function authz.audit_row()', t);
    end if;
  end loop;
  -- Slug controlado.
  foreach t in array array['professionals', 'organizations', 'specialties', 'cities', 'articles', 'magazines', 'podcasts'] loop
    execute format('drop trigger if exists track_slug on public.%I', t);
    execute format('create trigger track_slug before insert or update of slug on public.%I for each row execute function authz.track_slug()', t);
  end loop;
  -- JSON público coerente com as colunas.
  foreach t in array array['professionals', 'organizations', 'articles', 'magazines', 'podcasts'] loop
    execute format('drop trigger if exists public_json_sync on public.%I', t);
    execute format('create trigger public_json_sync before insert or update on public.%I for each row execute function authz.public_json_sync()', t);
  end loop;
  -- Tabelas auxiliares: autoria e auditoria.
  foreach t in array array['commercial_plans'] loop
    execute format('drop trigger if exists touch_row on public.%I', t);
    execute format('create trigger touch_row before update on public.%I for each row execute function authz.touch_row()', t);
  end loop;
  foreach t in array array['commercial_plans', 'advertiser_professionals', 'advertiser_organizations', 'organization_professionals',
    'professional_specialties', 'professional_insurance', 'organization_insurance', 'inclusion_requests', 'profile_update_requests'] loop
    if not exists (select 1 from pg_trigger where tgname = 'audit_row' and tgrelid = ('public.' || t)::regclass) then
      execute format('create trigger audit_row after insert or update or delete on public.%I for each row execute function authz.audit_row()', t);
    end if;
  end loop;
end $$;

drop trigger if exists touch_updated_by on public.advertisers;
create trigger touch_updated_by before update on public.advertisers for each row execute function authz.touch_row();

-- ---------------------------------------------------------------------------
-- 8. RLS das tabelas novas
-- ---------------------------------------------------------------------------
alter table public.commercial_plans enable row level security;
alter table public.advertiser_professionals enable row level security;
alter table public.advertiser_organizations enable row level security;
alter table public.organization_professionals enable row level security;
alter table public.slug_history enable row level security;
revoke all on public.commercial_plans, public.advertiser_professionals, public.advertiser_organizations,
  public.organization_professionals, public.slug_history from anon;
revoke insert, update, delete, truncate on public.slug_history from authenticated;
grant select, insert, update, delete on public.commercial_plans, public.advertiser_professionals,
  public.advertiser_organizations, public.organization_professionals to authenticated;
grant select on public.slug_history to authenticated;

drop policy if exists rbac_manage on public.commercial_plans;
create policy rbac_manage on public.commercial_plans for all to authenticated
  using ((select authz.has_permission('commercial.manage'))) with check ((select authz.has_permission('commercial.manage')));
drop policy if exists rbac_read on public.commercial_plans;
create policy rbac_read on public.commercial_plans for select to authenticated
  using ((select authz.has_permission('commercial.read_metrics')) or (select authz.has_permission('directory.read_private')));

drop policy if exists rbac_manage on public.advertiser_professionals;
create policy rbac_manage on public.advertiser_professionals for all to authenticated
  using ((select authz.has_permission('commercial.manage'))) with check ((select authz.has_permission('commercial.manage')));
drop policy if exists rbac_member_read on public.advertiser_professionals;
create policy rbac_member_read on public.advertiser_professionals for select to authenticated
  using (authz.is_advertiser_member(advertiser_id));
drop policy if exists rbac_manage on public.advertiser_organizations;
create policy rbac_manage on public.advertiser_organizations for all to authenticated
  using ((select authz.has_permission('commercial.manage'))) with check ((select authz.has_permission('commercial.manage')));
drop policy if exists rbac_member_read on public.advertiser_organizations;
create policy rbac_member_read on public.advertiser_organizations for select to authenticated
  using (authz.is_advertiser_member(advertiser_id));

drop policy if exists rbac_manage on public.organization_professionals;
create policy rbac_manage on public.organization_professionals for all to authenticated
  using ((select authz.has_permission('directory.manage'))) with check ((select authz.has_permission('directory.manage')));
drop policy if exists rbac_private_read on public.organization_professionals;
create policy rbac_private_read on public.organization_professionals for select to authenticated
  using ((select authz.has_permission('directory.read_private')));

drop policy if exists staff_read on public.slug_history;
create policy staff_read on public.slug_history for select to authenticated
  using ((select authz.has_permission('directory.read_private')) or (select authz.has_permission('content.manage')));

-- Equipe editorial lê cadastros não publicados para relacionar matérias e podcasts
-- (somente leitura; edição do diretório continua com directory.manage).
drop policy if exists rbac_editorial_read on public.specialties;
create policy rbac_editorial_read on public.specialties for select to authenticated
  using ((select authz.has_permission('directory.read_private')));
drop policy if exists rbac_editorial_read on public.cities;
create policy rbac_editorial_read on public.cities for select to authenticated
  using ((select authz.has_permission('directory.read_private')) or (select authz.has_permission('content.manage')));
drop policy if exists rbac_editorial_read on public.insurance_plans;
create policy rbac_editorial_read on public.insurance_plans for select to authenticated
  using ((select authz.has_permission('directory.read_private')));
