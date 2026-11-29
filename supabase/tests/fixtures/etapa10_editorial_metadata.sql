create role anon;
create role authenticated;
create role editor;
grant authenticated to editor;

create table public.articles (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  published boolean not null default true,
  editorial_status text not null default 'published',
  archived_at timestamptz,
  review_note text default 'nota interna'
);
create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  published boolean not null default true,
  editorial_status text not null default 'published',
  archived_at timestamptz,
  last_verified_at date default date '2026-09-08',
  review_note text default 'nota interna'
);
create table public.magazines (slug text primary key, sort_order integer);

alter table public.articles enable row level security;
alter table public.organizations enable row level security;
create policy public_read on public.articles for select to anon
  using (published and editorial_status = 'published' and archived_at is null);
create policy public_read on public.organizations for select to anon
  using (published and editorial_status = 'published' and archived_at is null);
create policy staff_read on public.articles for select to editor using (true);
create policy staff_read on public.organizations for select to editor using (true);
grant select (id, slug, published, editorial_status) on public.articles, public.organizations to anon;
grant select on public.articles, public.organizations to authenticated;

create view public.public_articles with (security_invoker = true, security_barrier = true) as
select id, slug from public.articles where published and editorial_status = 'published';
create view public.public_organizations with (security_invoker = true, security_barrier = true) as
select id, slug from public.organizations where published and editorial_status = 'published';
create view public.public_magazines with (security_invoker = true, security_barrier = true) as
select slug, sort_order from public.magazines;
grant select on public.magazines, public.public_articles, public.public_organizations, public.public_magazines to anon, authenticated;
