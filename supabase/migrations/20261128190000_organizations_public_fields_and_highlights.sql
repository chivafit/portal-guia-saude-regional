-- Etapa 6 — estabelecimentos e destaques.
-- Não destrutiva: só adiciona colunas, restrições e índices; idempotente (IF NOT EXISTS).

alter table public.organizations
  add column if not exists category_key text,
  add column if not exists category_label text,
  add column if not exists subcategories text[] not null default '{}',
  add column if not exists aliases text[] not null default '{}',
  add column if not exists keywords text[] not null default '{}',
  add column if not exists neighborhood text,
  add column if not exists whatsapp text,
  add column if not exists website text,
  add column if not exists instagram text,
  add column if not exists hours text,
  add column if not exists summary text,
  add column if not exists services text[] not null default '{}',
  add column if not exists cover_image_url text,
  add column if not exists map_url text,
  add column if not exists verification_status text,
  add column if not exists last_verified_at date,
  add column if not exists source_urls text[] not null default '{}',
  add column if not exists display_order integer,
  add column if not exists portal_position integer,
  add column if not exists relationship text not null default 'organic',
  add column if not exists featured_kind text,
  add column if not exists sponsored boolean not null default false,
  add column if not exists public_record jsonb,
  add column if not exists updated_at timestamptz not null default now();

alter table public.professionals
  add column if not exists featured_kind text;

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'organizations_relationship_check') then
    alter table public.organizations add constraint organizations_relationship_check
      check (relationship in ('organic', 'partner', 'sponsored'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'organizations_featured_kind_check') then
    alter table public.organizations add constraint organizations_featured_kind_check
      check ((featured = false and featured_kind is null) or (featured = true and featured_kind in ('editorial', 'commercial')));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'professionals_featured_kind_check') then
    alter table public.professionals add constraint professionals_featured_kind_check
      check ((featured = false and featured_kind is null) or (featured = true and featured_kind in ('editorial', 'commercial')));
  end if;
end $$;

comment on column public.organizations.featured_kind is 'editorial = curadoria do Guia; commercial = destaque comercial no portal (sem contrato registrado no código).';
comment on column public.organizations.public_record is 'Registro público completo do portal (publishedOrganizations), para auditoria e migração.';
comment on column public.organizations.portal_position is 'Posição de exibição no portal no momento da importação (ordenado por displayOrder).';
comment on column public.professionals.featured_kind is 'editorial = Profissionais em destaque (lib/featured-professionals.ts).';

create index if not exists organizations_city_id_idx on public.organizations (city_id);
create index if not exists organizations_category_key_idx on public.organizations (category_key);
create index if not exists professionals_city_id_idx on public.professionals (city_id);
create index if not exists professional_specialties_specialty_id_idx on public.professional_specialties (specialty_id);
