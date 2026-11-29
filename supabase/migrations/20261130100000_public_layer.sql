-- Etapa 10.3 — Camada segura de acesso público.
--
-- Antes: o visitante anônimo tinha SELECT na tabela inteira, filtrado só por linha
-- (published). Ao publicar, leria também colunas internas (review_note, updated_by,
-- source_urls, notes, relationship…) e os JSON legados com campos internos.
--
-- Depois:
--  1. `public_data` (coluna GERADA, sem gatilho): projeção do JSON legado por LISTA
--     EXPLÍCITA de campos permitidos. Campo novo no JSON legado não vaza sozinho.
--  2. O visitante anônimo perde o SELECT da tabela e recebe SELECT só nas colunas
--     públicas (privilégio por coluna). `select *`, colunas internas e os JSON legados
--     passam a ser recusados pelo banco.
--  3. A leitura pública exige published + editorial_status = 'published' + não arquivado,
--     e vale só para `anon` (usuários logados sem papel de equipe não leem conteúdo
--     interno de registros publicados).
--  4. Views `public_*` com security_invoker: executam com os privilégios e a RLS de quem
--     consulta (sem bypass de RLS). Nenhuma função SECURITY DEFINER é exposta.
--
-- Nenhum dado é alterado: as colunas geradas são calculadas pelo banco e nenhum registro
-- é publicado. Rollback no fim do arquivo.

-- ---------------------------------------------------------------------------
-- 1. Projeção por lista de campos permitidos
-- ---------------------------------------------------------------------------
create or replace function authz.pick(j jsonb, keys text[])
returns jsonb language sql immutable parallel safe set search_path = '' as $$
  select coalesce((select jsonb_object_agg(e.key, e.value) from jsonb_each(j) e where e.key = any (keys)), '{}'::jsonb)
  where j is not null and jsonb_typeof(j) = 'object'
$$;

create or replace function authz.pick_array(j jsonb, keys text[])
returns jsonb language sql immutable parallel safe set search_path = '' as $$
  select case when jsonb_typeof(j) = 'array'
    then coalesce((select jsonb_agg(authz.pick(x, keys) order by n) from jsonb_array_elements(j) with ordinality t(x, n)
                   where jsonb_typeof(x) = 'object'), '[]'::jsonb)
    else null end
$$;

-- Perfil público do profissional (equivale ao que a página /profissionais/[slug] exibe).
create or replace function authz.public_professional_json(j jsonb)
returns jsonb language sql immutable parallel safe set search_path = '' as $$
  select authz.pick(j, array['slug', 'name', 'city', 'profession', 'professionLabel', 'specialty', 'registration', 'summary',
           'services', 'audience', 'education', 'insuranceInfo', 'imageUrl', 'hasRealPhoto', 'initials', 'verified',
           'confirmedAt', 'canonicalUrl', 'organization', 'primaryPhone', 'primaryPhoneLabel', 'primaryWhats', 'primaryMapHref'])
    || jsonb_strip_nulls(jsonb_build_object(
         'locations', authz.pick_array(j -> 'locations', array['name', 'address', 'phone', 'phoneLabel', 'mapHref', 'whatsappHref', 'organizationSlug']),
         'podcast', case when jsonb_typeof(j -> 'podcast') = 'object' then authz.pick(j -> 'podcast', array['episodeUrl', 'guest', 'role', 'topic']) end))
$$;

-- Estabelecimento. Excluídos de propósito: summary (nota interna; o público é
-- publicSummary), source, sourceUrls, relationship, verificationStatus,
-- lastVerifiedAt, publicationStatus, updatedAt.
create or replace function authz.public_organization_json(j jsonb)
returns jsonb language sql immutable parallel safe set search_path = '' as $$
  select authz.pick(j, array['slug', 'name', 'category', 'categoryKey', 'subcategories', 'city', 'address', 'phone', 'whatsapp',
           'website', 'hours', 'publicSummary', 'services', 'logoUrl', 'coverImageUrl', 'mapUrl', 'aliases', 'keywords', 'displayOrder'])
$$;

create or replace function authz.public_article_json(j jsonb)
returns jsonb language sql immutable parallel safe set search_path = '' as $$
  select authz.pick(j, array['slug', 'title', 'author', 'authorRole', 'category', 'city', 'date', 'episodeSlug', 'excerpt',
           'professionalSlug', 'readingTime', 'body'])
$$;

create or replace function authz.public_episode_json(j jsonb)
returns jsonb language sql immutable parallel safe set search_path = '' as $$
  select authz.pick(j, array['slug', 'topic', 'guest', 'guestArea', 'guestPhoto', 'role', 'imageUrl', 'episodeUrl', 'duration',
           'publishedAt', 'status', 'professionalSlugs'])
$$;

create or replace function authz.public_edition_json(j jsonb)
returns jsonb language sql immutable parallel safe set search_path = '' as $$
  select authz.pick(j, array['slug', 'number', 'title', 'year', 'description', 'editorial', 'coverUrl', 'flipbook', 'featured', 'articleSlugs'])
$$;

alter table public.professionals add column if not exists public_data jsonb generated always as (authz.public_professional_json(public_profile)) stored;
alter table public.organizations add column if not exists public_data jsonb generated always as (authz.public_organization_json(public_record)) stored;
alter table public.articles add column if not exists public_data jsonb generated always as (authz.public_article_json(public_article)) stored;
alter table public.podcasts add column if not exists public_data jsonb generated always as (authz.public_episode_json(public_episode)) stored;
alter table public.magazines add column if not exists public_data jsonb generated always as (authz.public_edition_json(public_edition)) stored;

-- ---------------------------------------------------------------------------
-- 2. Privilégios do visitante anônimo: só colunas públicas
-- ---------------------------------------------------------------------------
do $$
declare
  cols constant jsonb := jsonb_build_object(
    'professionals', 'id, slug, city_id, name, display_name, featured, featured_kind, published, editorial_status, public_data',
    'organizations', 'id, slug, city_id, name, category_key, featured, featured_kind, display_order, portal_position, published, editorial_status, public_data',
    'articles', 'id, slug, title, subtitle, excerpt, author, author_role, category, tags, cover_url, cover_alt, published_on, meta_title, meta_description, canonical_url, body_html, related_professionals, related_organizations, related_podcasts, published, editorial_status, public_data',
    'podcasts', 'id, slug, title, guest, description, published_on, duration, media_url, cover_url, related_professionals, related_organizations, published, editorial_status, public_data',
    'magazines', 'id, slug, title, edition, year, description, cover_url, media_url, flipbook_dir, flipbook_pages, sort_order, published, editorial_status, public_data',
    'specialties', 'id, slug, name, category, synonyms, icon, published, editorial_status',
    'cities', 'id, slug, name, state, region, institutional_info, published, editorial_status',
    'insurance_plans', 'id, name, published, editorial_status',
    'pharmacy_shifts', 'id, organization_id, starts_at, ends_at, source_url, verified_at, published, editorial_status',
    'health_events', 'id, city_id, title, event_type, description, starts_at, ends_at, location, organizer, audience, source_url, link_url, image_url, published, editorial_status');
  t text;
begin
  for t in select jsonb_object_keys(cols) loop
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select (%s) on public.%I to anon', cols ->> t, t);
    -- Leitura pública só para anon, só o que está efetivamente publicado.
    execute format('drop policy if exists public_read on public.%I', t);
    execute format('create policy public_read on public.%I for select to anon
      using (published and editorial_status = ''published'' and archived_at is null)', t);
  end loop;
end $$;

-- Tabelas de vínculo: só identificadores; a linha só aparece se os dois lados estão publicados.
do $$
declare t text;
begin
  foreach t in array array['professional_specialties', 'professional_insurance', 'organization_insurance'] loop
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select on public.%I to anon', t);
  end loop;
end $$;
drop policy if exists public_read on public.professional_specialties;
create policy public_read on public.professional_specialties for select to anon using (
  exists (select 1 from public.professionals p where p.id = professional_id and p.published and p.editorial_status = 'published')
  and exists (select 1 from public.specialties s where s.id = specialty_id and s.published and s.editorial_status = 'published'));
drop policy if exists public_read on public.professional_insurance;
create policy public_read on public.professional_insurance for select to anon using (
  exists (select 1 from public.professionals p where p.id = professional_id and p.published and p.editorial_status = 'published')
  and exists (select 1 from public.insurance_plans i where i.id = insurance_id and i.published and i.editorial_status = 'published'));
drop policy if exists public_read on public.organization_insurance;
create policy public_read on public.organization_insurance for select to anon using (
  exists (select 1 from public.organizations o where o.id = organization_id and o.published and o.editorial_status = 'published')
  and exists (select 1 from public.insurance_plans i where i.id = insurance_id and i.published and i.editorial_status = 'published'));

-- ---------------------------------------------------------------------------
-- 3. Views públicas (security_invoker: RLS e privilégios de quem consulta)
-- ---------------------------------------------------------------------------
create or replace view public.public_professionals with (security_invoker = true, security_barrier = true) as
  select p.id, p.slug, c.slug as city_slug, p.featured, p.featured_kind, p.public_data as data,
    coalesce((select array_agg(s.slug order by s.slug) from public.professional_specialties ps
              join public.specialties s on s.id = ps.specialty_id where ps.professional_id = p.id), '{}') as specialty_slugs
  from public.professionals p left join public.cities c on c.id = p.city_id
  where p.published and p.editorial_status = 'published';

create or replace view public.public_organizations with (security_invoker = true, security_barrier = true) as
  select o.id, o.slug, c.slug as city_slug, o.category_key, o.featured, o.featured_kind, o.display_order, o.portal_position, o.public_data as data
  from public.organizations o left join public.cities c on c.id = o.city_id
  where o.published and o.editorial_status = 'published';

create or replace view public.public_articles with (security_invoker = true, security_barrier = true) as
  select a.id, a.slug, a.title, a.subtitle, a.excerpt, a.author, a.author_role, a.category, a.tags, a.cover_url, a.cover_alt,
    a.published_on, a.meta_title, a.meta_description, a.canonical_url, a.body_html,
    a.related_professionals, a.related_organizations, a.related_podcasts, a.public_data as data
  from public.articles a where a.published and a.editorial_status = 'published';

create or replace view public.public_podcasts with (security_invoker = true, security_barrier = true) as
  select e.id, e.slug, e.title, e.guest, e.description, e.published_on, e.duration, e.media_url, e.cover_url,
    e.related_professionals, e.related_organizations, e.public_data as data
  from public.podcasts e where e.published and e.editorial_status = 'published';

create or replace view public.public_magazines with (security_invoker = true, security_barrier = true) as
  select m.id, m.slug, m.title, m.edition, m.year, m.description, m.cover_url, m.media_url, m.flipbook_dir, m.flipbook_pages, m.sort_order, m.public_data as data
  from public.magazines m where m.published and m.editorial_status = 'published';

create or replace view public.public_specialties with (security_invoker = true, security_barrier = true) as
  select s.id, s.slug, s.name, s.category, s.synonyms, s.icon from public.specialties s where s.published and s.editorial_status = 'published';

create or replace view public.public_cities with (security_invoker = true, security_barrier = true) as
  select c.id, c.slug, c.name, c.state, c.region, c.institutional_info from public.cities c where c.published and c.editorial_status = 'published';

create or replace view public.public_pharmacy_shifts with (security_invoker = true, security_barrier = true) as
  select f.id, o.slug as organization_slug, f.starts_at, f.ends_at, f.source_url, f.verified_at
  from public.pharmacy_shifts f join public.organizations o on o.id = f.organization_id
  where f.published and f.editorial_status = 'published';

create or replace view public.public_health_events with (security_invoker = true, security_barrier = true) as
  select e.id, c.slug as city_slug, e.title, e.event_type, e.description, e.starts_at, e.ends_at, e.location, e.organizer,
    e.audience, e.source_url, e.link_url, e.image_url
  from public.health_events e left join public.cities c on c.id = e.city_id
  where e.published and e.editorial_status = 'published';

do $$
declare v text;
begin
  foreach v in array array['public_professionals', 'public_organizations', 'public_articles', 'public_podcasts', 'public_magazines',
                           'public_specialties', 'public_cities', 'public_pharmacy_shifts', 'public_health_events'] loop
    execute format('revoke all on public.%I from public, anon, authenticated', v);
    execute format('grant select on public.%I to anon, authenticated', v);
  end loop;
end $$;

-- Funções auxiliares (puras, sem acesso a tabelas): calculam as colunas geradas quando
-- a equipe grava pelo painel, por isso `authenticated` mantém EXECUTE; `anon` não grava.
revoke all on function authz.pick(jsonb, text[]), authz.pick_array(jsonb, text[]), authz.public_professional_json(jsonb),
  authz.public_organization_json(jsonb), authz.public_article_json(jsonb), authz.public_episode_json(jsonb),
  authz.public_edition_json(jsonb) from public, anon;
grant execute on function authz.pick(jsonb, text[]), authz.pick_array(jsonb, text[]), authz.public_professional_json(jsonb),
  authz.public_organization_json(jsonb), authz.public_article_json(jsonb), authz.public_episode_json(jsonb),
  authz.public_edition_json(jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- Rollback (manual, se necessário):
--   drop view public.public_professionals, public.public_organizations, public.public_articles, public.public_podcasts,
--     public.public_magazines, public.public_specialties, public.public_cities, public.public_pharmacy_shifts, public.public_health_events;
--   alter table public.<tabela> drop column public_data;  (professionals, organizations, articles, podcasts, magazines)
--   Para cada tabela: revoke select on public.<tabela> from anon; grant select on public.<tabela> to anon;
--   e recriar public_read "for select to anon, authenticated using (published)" (estado anterior, menos seguro).
-- ---------------------------------------------------------------------------
