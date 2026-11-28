-- Etapa 7 — apply_media_references usa a URL validada do manifesto
-- (apontamento do Codex no PR #152).
--
-- O payload passa a trazer "u" = publicUrl do manifesto (URL efetivamente
-- enviada e conferida por SHA-256 no projeto configurado em SUPABASE_URL).
-- A URL só é aceita se for https e terminar exatamente em
-- /storage/v1/object/public/<bucket>/<objeto> do próprio item. Sem "u"
-- (payloads antigos), mantém o comportamento anterior.
create or replace function etl.apply_media_references(payload jsonb)
returns table (catalogadas integer, colunas_atualizadas integer)
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  fallback_base constant text := 'https://mzhoocsabzcfrcyuhjoa.supabase.co/storage/v1/object/public/';
  row_ record;
  url text;
  suffix text;
  n_cat integer := 0;
  n_upd integer := 0;
  changed integer;
begin
  for row_ in
    select * from jsonb_to_recordset(payload)
      as x(t text, s text, r text, src text, b text, k text, m text, n integer, w integer, h integer, sha text, ssha text, u text)
  loop
    suffix := '/storage/v1/object/public/' || row_.b || '/' || row_.k;
    if row_.u is null then
      url := fallback_base || row_.b || '/' || row_.k;
    elsif row_.u ~ '^https://[a-z0-9.-]+(:[0-9]+)?/' and right(row_.u, length(suffix)) = suffix then
      url := row_.u;
    else
      raise exception 'URL inválida para %/%: %', row_.b, row_.k, row_.u;
    end if;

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

revoke all on function etl.apply_media_references(jsonb) from public, anon, authenticated;
