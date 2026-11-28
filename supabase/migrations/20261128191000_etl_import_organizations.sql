-- Etapa 6 — função de importação idempotente dos estabelecimentos (upsert por slug).
-- Fica no schema privado "etl" (não exposto pela API); sem acesso para anon/authenticated.
-- Entrada: array de objetos {p: registro público do portal, ck, cl, nb, pos, f, fk}.
create schema if not exists etl;
revoke all on schema etl from public, anon, authenticated;

create or replace function etl.import_organizations(payload jsonb)
returns integer
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  piumhi uuid := (select id from public.cities where slug = 'piumhi');
  n integer;
begin
  if piumhi is null then raise exception 'Cidade piumhi não encontrada'; end if;
  insert into public.organizations as o (
    city_id, slug, name, category, category_key, category_label, subcategories, aliases, keywords,
    address, neighborhood, phone, whatsapp, website, instagram, hours, summary, services,
    logo_url, cover_image_url, map_url, verification_status, last_verified_at, source_urls,
    display_order, portal_position, relationship, featured, featured_kind, sponsored, public_record, published, updated_at)
  select piumhi, x.p->>'slug', x.p->>'name', x.p->>'category', x.ck, x.cl,
    coalesce(array(select jsonb_array_elements_text(x.p->'subcategories')), '{}'),
    coalesce(array(select jsonb_array_elements_text(x.p->'aliases')), '{}'),
    coalesce(array(select jsonb_array_elements_text(x.p->'keywords')), '{}'),
    nullif(x.p->>'address', ''), x.nb,
    case when regexp_replace(coalesce(x.p->>'phone', ''), '\D', '', 'g') ~ '^\d{8,}$' then x.p->>'phone' end,
    case when regexp_replace(coalesce(x.p->>'whatsapp', ''), '\D', '', 'g') ~ '\d{8,}' then x.p->>'whatsapp' end,
    nullif(x.p->>'website', ''), nullif(x.p->>'instagram', ''), nullif(x.p->>'hours', ''),
    coalesce(nullif(x.p->>'publicSummary', ''), nullif(x.p->>'summary', '')),
    coalesce(array(select jsonb_array_elements_text(x.p->'services')), '{}'),
    nullif(x.p->>'logoUrl', ''), nullif(x.p->>'coverImageUrl', ''), nullif(x.p->>'mapUrl', ''),
    x.p->>'verificationStatus', (x.p->>'lastVerifiedAt')::date,
    coalesce(array(select jsonb_array_elements_text(x.p->'sourceUrls')), '{}'),
    (x.p->>'displayOrder')::int, x.pos, coalesce(x.p->>'relationship', 'organic'),
    x.f, x.fk, coalesce((x.p->>'sponsored')::boolean, false), x.p, false, now()
  from jsonb_to_recordset(payload) as x(p jsonb, ck text, cl text, nb text, pos int, f boolean, fk text)
  on conflict (slug) do update set
    city_id = excluded.city_id, name = excluded.name, category = excluded.category, category_key = excluded.category_key,
    category_label = excluded.category_label, subcategories = excluded.subcategories, aliases = excluded.aliases,
    keywords = excluded.keywords, address = excluded.address, neighborhood = excluded.neighborhood, phone = excluded.phone,
    whatsapp = excluded.whatsapp, website = excluded.website, instagram = excluded.instagram, hours = excluded.hours,
    summary = excluded.summary, services = excluded.services, logo_url = excluded.logo_url,
    cover_image_url = excluded.cover_image_url, map_url = excluded.map_url, verification_status = excluded.verification_status,
    last_verified_at = excluded.last_verified_at, source_urls = excluded.source_urls, display_order = excluded.display_order,
    portal_position = excluded.portal_position, relationship = excluded.relationship, featured = excluded.featured,
    featured_kind = excluded.featured_kind, sponsored = excluded.sponsored, public_record = excluded.public_record,
    updated_at = now();
    -- "published" não é alterado em atualizações: publicação é decisão editorial.
  get diagnostics n = row_count;
  return n;
end $$;

revoke all on function etl.import_organizations(jsonb) from public, anon, authenticated;
