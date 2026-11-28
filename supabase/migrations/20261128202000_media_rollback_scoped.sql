-- Etapa 7 — rollback de referências de mídia com escopo (apontamento do Codex no PR #152).
--
-- etl.rollback_media_references(objects jsonb)
--   objects: lista de "bucket/objeto" a desfazer; null = todos os itens migrados
--   (media_assets.source_path is not null).
--   * devolve a coluna do cadastro ao caminho original SOMENTE onde ela ainda
--     aponta para a URL do Storage daquele item;
--   * arquiva no catálogo SOMENTE os itens efetivamente revertidos e, dentro do
--     escopo, os itens sem coluna de cadastro (imagens de convidados de podcast);
--   * itens fora do escopo — ou cuja coluna foi editada depois — não são tocados.
-- etl.rollback_media_references() continua existindo e equivale a objects = null.
-- Reaplicar (etl.apply_media_references) volta o status para 'approved'.

create or replace function etl.rollback_media_references(objects jsonb)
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
  create temp table if not exists _media_scope (id uuid primary key) on commit drop;
  create temp table if not exists _media_reverted (id uuid primary key) on commit drop;
  truncate _media_scope, _media_reverted;

  insert into _media_scope
  select a.id from public.media_assets a
  where a.status = 'approved' and a.source_path is not null
    and (objects is null or (a.bucket || '/' || a.object_path) in (select jsonb_array_elements_text(objects)));

  with r as (
    update public.professionals p set photo_url = a.source_path
    from public.media_assets a join _media_scope s on s.id = a.id
    where a.entity_type = 'professional' and a.role = 'photo' and p.slug = a.entity_slug and p.photo_url = a.public_url
    returning a.id)
  insert into _media_reverted select id from r on conflict do nothing;
  get diagnostics c = row_count; n_rest := n_rest + c;

  with r as (
    update public.organizations o set logo_url = a.source_path, updated_at = now()
    from public.media_assets a join _media_scope s on s.id = a.id
    where a.entity_type = 'organization' and a.role = 'logo' and o.slug = a.entity_slug and o.logo_url = a.public_url
    returning a.id)
  insert into _media_reverted select id from r on conflict do nothing;
  get diagnostics c = row_count; n_rest := n_rest + c;

  with r as (
    update public.organizations o set cover_image_url = a.source_path, updated_at = now()
    from public.media_assets a join _media_scope s on s.id = a.id
    where a.entity_type = 'organization' and a.role = 'cover' and o.slug = a.entity_slug and o.cover_image_url = a.public_url
    returning a.id)
  insert into _media_reverted select id from r on conflict do nothing;
  get diagnostics c = row_count; n_rest := n_rest + c;

  with r as (
    update public.articles x set cover_url = a.source_path
    from public.media_assets a join _media_scope s on s.id = a.id
    where a.entity_type = 'article' and a.role = 'cover' and x.slug = a.entity_slug and x.cover_url = a.public_url
    returning a.id)
  insert into _media_reverted select id from r on conflict do nothing;
  get diagnostics c = row_count; n_rest := n_rest + c;

  with r as (
    update public.magazines x set cover_url = a.source_path
    from public.media_assets a join _media_scope s on s.id = a.id
    where a.entity_type = 'magazine' and a.role = 'cover' and x.slug = a.entity_slug and x.cover_url = a.public_url
    returning a.id)
  insert into _media_reverted select id from r on conflict do nothing;
  get diagnostics c = row_count; n_rest := n_rest + c;

  -- Itens sem coluna de cadastro (convidados de podcast) dentro do escopo.
  insert into _media_reverted
  select a.id from public.media_assets a join _media_scope s on s.id = a.id
  where a.entity_type = 'podcast' and a.role = 'guest-image'
  on conflict do nothing;

  update public.media_assets set status = 'archived', updated_at = now()
  where id in (select id from _media_reverted);
  get diagnostics n_arq = row_count;
  return query select n_rest, n_arq;
end $$;

create or replace function etl.rollback_media_references()
returns table (colunas_restauradas integer, catalogo_arquivado integer)
language sql
security invoker
set search_path = public, pg_temp
as $$ select * from etl.rollback_media_references(null::jsonb) $$;

revoke all on function etl.rollback_media_references(jsonb) from public, anon, authenticated;
revoke all on function etl.rollback_media_references() from public, anon, authenticated;
