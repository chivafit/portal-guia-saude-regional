-- Etapa 7 — funções para apontar os cadastros para o Storage e desfazer.
-- Ficam no schema privado "etl" (sem acesso para anon/authenticated).
--
-- etl.apply_media_references(payload jsonb)
--   payload: [{t, s, r, src, b, k, m, n, w, h, sha, ssha}]
--   t = professional|organization|article|magazine|podcast; s = slug; r = papel;
--   src = caminho original; b/k = bucket/objeto; m = MIME; n = bytes;
--   w/h = dimensões; sha/ssha = SHA-256 final/original.
--   * registra/atualiza media_assets (único por bucket+objeto);
--   * atualiza a coluna do cadastro SOMENTE se ela ainda tiver o caminho original
--     (reexecução não muda nada; edição manual não é sobrescrita);
--   * snapshots JSONB não são alterados (registro de origem p/ auditoria e rollback).
-- etl.rollback_media_references()
--   devolve as colunas ao caminho original (media_assets.source_path) onde ainda
--   apontam para o Storage e marca o catálogo como 'archived'.
create schema if not exists etl;
revoke all on schema etl from public, anon, authenticated;

create or replace function etl.apply_media_references(payload jsonb)
returns table (catalogadas integer, colunas_atualizadas integer)
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  base constant text := 'https://mzhoocsabzcfrcyuhjoa.supabase.co/storage/v1/object/public/';
  row_ record;
  url text;
  n_cat integer := 0;
  n_upd integer := 0;
  changed integer;
begin
  for row_ in
    select * from jsonb_to_recordset(payload)
      as x(t text, s text, r text, src text, b text, k text, m text, n integer, w integer, h integer, sha text, ssha text)
  loop
    url := base || row_.b || '/' || row_.k;
    insert into public.media_assets (entity_type, entity_slug, role, source_path, bucket, object_path, public_url,
      mime_type, bytes, width, height, sha256, source_sha256, status)
    values (row_.t, row_.s, row_.r, row_.src, row_.b, row_.k, url, row_.m, row_.n, row_.w, row_.h, row_.sha, row_.ssha, 'approved')
    on conflict (bucket, object_path) do update set
      entity_type = excluded.entity_type, entity_slug = excluded.entity_slug, role = excluded.role,
      source_path = excluded.source_path, public_url = excluded.public_url, mime_type = excluded.mime_type,
      bytes = excluded.bytes, width = excluded.width, height = excluded.height, sha256 = excluded.sha256,
      source_sha256 = excluded.source_sha256, status = 'approved', updated_at = now();
    n_cat := n_cat + 1;

    changed := 0;
    if row_.t = 'professional' and row_.r = 'photo' then
      update public.professionals set photo_url = url where slug = row_.s and photo_url = row_.src;
      get diagnostics changed = row_count;
    elsif row_.t = 'organization' and row_.r = 'logo' then
      update public.organizations set logo_url = url, updated_at = now() where slug = row_.s and logo_url = row_.src;
      get diagnostics changed = row_count;
    elsif row_.t = 'organization' and row_.r = 'cover' then
      update public.organizations set cover_image_url = url, updated_at = now() where slug = row_.s and cover_image_url = row_.src;
      get diagnostics changed = row_count;
    elsif row_.t = 'article' and row_.r = 'cover' then
      update public.articles set cover_url = url where slug = row_.s and cover_url = row_.src;
      get diagnostics changed = row_count;
    elsif row_.t = 'magazine' and row_.r = 'cover' then
      update public.magazines set cover_url = url where slug = row_.s and cover_url = row_.src;
      get diagnostics changed = row_count;
    end if;
    n_upd := n_upd + changed;
  end loop;
  return query select n_cat, n_upd;
end $$;

create or replace function etl.rollback_media_references()
returns table (colunas_restauradas integer, catalogo_arquivado integer)
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  n_rest integer := 0;
  n_arq integer := 0;
  c integer;
begin
  update public.professionals p set photo_url = a.source_path from public.media_assets a
    where a.entity_type = 'professional' and a.role = 'photo' and a.status = 'approved'
      and p.slug = a.entity_slug and p.photo_url = a.public_url;
  get diagnostics c = row_count; n_rest := n_rest + c;
  update public.organizations o set logo_url = a.source_path, updated_at = now() from public.media_assets a
    where a.entity_type = 'organization' and a.role = 'logo' and a.status = 'approved'
      and o.slug = a.entity_slug and o.logo_url = a.public_url;
  get diagnostics c = row_count; n_rest := n_rest + c;
  update public.organizations o set cover_image_url = a.source_path, updated_at = now() from public.media_assets a
    where a.entity_type = 'organization' and a.role = 'cover' and a.status = 'approved'
      and o.slug = a.entity_slug and o.cover_image_url = a.public_url;
  get diagnostics c = row_count; n_rest := n_rest + c;
  update public.articles x set cover_url = a.source_path from public.media_assets a
    where a.entity_type = 'article' and a.role = 'cover' and a.status = 'approved'
      and x.slug = a.entity_slug and x.cover_url = a.public_url;
  get diagnostics c = row_count; n_rest := n_rest + c;
  update public.magazines x set cover_url = a.source_path from public.media_assets a
    where a.entity_type = 'magazine' and a.role = 'cover' and a.status = 'approved'
      and x.slug = a.entity_slug and x.cover_url = a.public_url;
  get diagnostics c = row_count; n_rest := n_rest + c;
  update public.media_assets set status = 'archived', updated_at = now()
    where status = 'approved' and source_path is not null;
  get diagnostics n_arq = row_count;
  return query select n_rest, n_arq;
end $$;

revoke all on function etl.apply_media_references(jsonb) from public, anon, authenticated;
revoke all on function etl.rollback_media_references() from public, anon, authenticated;
