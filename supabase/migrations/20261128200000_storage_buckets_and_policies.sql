-- Etapa 7 — Supabase Storage: buckets, políticas e catálogo de mídia.
-- Idempotente e não destrutiva: upsert de buckets, políticas criadas só se não
-- existirem, nenhum objeto removido.
--
-- Modelo de acesso
-- * Buckets públicos guardam SOMENTE material aprovado para publicação. A leitura
--   é feita pela URL pública (/storage/v1/object/public/...), sem política de
--   SELECT: ninguém consegue listar o conteúdo dos buckets.
-- * Upload, alteração e exclusão: apenas administradores
--   (auth.jwt() -> app_metadata ->> guia_role = 'admin'; nunca user_metadata).
-- * Anônimos: nenhuma permissão de escrita.
-- * media-submissions (privado): envios futuros de anunciantes, cada um na pasta
--   do próprio usuário, aguardando moderação. Só depois de aprovado o arquivo é
--   copiado por um administrador para o bucket público.

-- 1) Buckets com limite de tamanho e tipos MIME permitidos.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('professional-photos', 'professional-photos', true, 5242880,
     array['image/webp', 'image/jpeg', 'image/png', 'image/avif']),
  ('organization-media', 'organization-media', true, 5242880,
     array['image/webp', 'image/jpeg', 'image/png', 'image/avif', 'image/svg+xml']),
  ('article-media', 'article-media', true, 10485760,
     array['image/webp', 'image/jpeg', 'image/png', 'image/avif']),
  ('magazine-media', 'magazine-media', true, 52428800,
     array['image/webp', 'image/jpeg', 'image/png', 'image/avif', 'application/pdf']),
  ('podcast-media', 'podcast-media', true, 10485760,
     array['image/webp', 'image/jpeg', 'image/png', 'image/avif']),
  ('media-submissions', 'media-submissions', false, 5242880,
     array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- 2) Políticas em storage.objects.
do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects'
                 and policyname = 'guia_media_admin_manage') then
    create policy guia_media_admin_manage on storage.objects
      for all to authenticated
      using (
        bucket_id in ('professional-photos', 'organization-media', 'article-media',
                      'magazine-media', 'podcast-media', 'media-submissions')
        and ((select auth.jwt()) -> 'app_metadata' ->> 'guia_role') = 'admin'
      )
      with check (
        bucket_id in ('professional-photos', 'organization-media', 'article-media',
                      'magazine-media', 'podcast-media', 'media-submissions')
        and ((select auth.jwt()) -> 'app_metadata' ->> 'guia_role') = 'admin'
      );
  end if;

  -- Anunciante autorizado envia para a própria pasta (moderação posterior).
  if not exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects'
                 and policyname = 'guia_submissions_advertiser_insert') then
    create policy guia_submissions_advertiser_insert on storage.objects
      for insert to authenticated
      with check (
        bucket_id = 'media-submissions'
        and ((select auth.jwt()) -> 'app_metadata' ->> 'guia_role') = 'advertiser'
        and (storage.foldername(name))[1] = (select auth.uid())::text
      );
  end if;

  -- Anunciante vê apenas os próprios envios (para pré-visualização).
  if not exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects'
                 and policyname = 'guia_submissions_advertiser_read_own') then
    create policy guia_submissions_advertiser_read_own on storage.objects
      for select to authenticated
      using (
        bucket_id = 'media-submissions'
        and ((select auth.jwt()) -> 'app_metadata' ->> 'guia_role') = 'advertiser'
        and (storage.foldername(name))[1] = (select auth.uid())::text
      );
  end if;
end $$;

-- 3) Catálogo de mídia: relaciona cadastro ↔ arquivo original ↔ objeto no Storage.
--    Base para rollback, auditoria e o futuro painel administrativo/moderação.
create table if not exists public.media_assets (
  id uuid primary key default gen_random_uuid(),
  entity_type text not null check (entity_type in ('professional', 'organization', 'article', 'magazine', 'podcast')),
  entity_slug text not null,
  role text not null check (role in ('photo', 'logo', 'cover', 'pdf', 'page', 'guest-image')),
  source_path text,                 -- caminho original no portal (rollback)
  bucket text not null,
  object_path text not null,
  public_url text,
  mime_type text not null,
  bytes integer not null check (bytes > 0),
  width integer,
  height integer,
  sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  source_sha256 text check (source_sha256 ~ '^[0-9a-f]{64}$'),
  status text not null default 'approved' check (status in ('pending', 'approved', 'rejected', 'archived')),
  submitted_by uuid,                -- anunciante (futuro), quando aplicável
  reviewed_by uuid,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (bucket, object_path)
);
create index if not exists media_assets_entity_idx on public.media_assets (entity_type, entity_slug);
alter table public.media_assets enable row level security;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'media_assets'
                 and policyname = 'admin_manage') then
    create policy admin_manage on public.media_assets
      for all to authenticated
      using (((select auth.jwt()) -> 'app_metadata' ->> 'guia_role') = 'admin')
      with check (((select auth.jwt()) -> 'app_metadata' ->> 'guia_role') = 'admin');
  end if;
end $$;

revoke all on public.media_assets from anon;

comment on table public.media_assets is 'Etapa 7: catálogo de mídia no Storage (origem, destino, checksum, moderação). Somente administradores.';
