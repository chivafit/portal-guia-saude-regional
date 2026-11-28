-- Etapa 8 — apontamentos do Codex no PR #153.
-- 1) Escopo por cidade: um papel de EQUIPE com city_id só vale para linhas daquela
--    cidade. Verificações sem cidade (RPCs, tabelas sem city_id) só aceitam papéis
--    globais da equipe. Papéis externos (profissional, estabelecimento, anunciante)
--    são limitados pelos vínculos, então o city_id deles não restringe.
-- 2) Exclusão de conteúdo publicado exige content.publish (o editor não remove
--    o que não pode despublicar).

create or replace function authz.user_has_permission(p_uid uuid, p_permission text, p_city uuid default null)
returns boolean language sql stable security definer set search_path = '' as $$
  select authz.is_active_user(p_uid) and exists (
    select 1
    from public.user_roles ur
    join public.role_permissions rp on rp.role_key = ur.role_key
    join public.roles r on r.key = ur.role_key
    where ur.user_id = p_uid
      and ur.status = 'active'
      and (ur.expires_at is null or ur.expires_at > now())
      and rp.permission_key = p_permission
      and (ur.city_id is null or not r.is_staff or ur.city_id = p_city))
$$;

create or replace function authz.has_permission(p_permission text, p_city uuid default null)
returns boolean language sql stable security definer set search_path = '' as $$
  select authz.is_active_user(auth.uid()) and exists (
    select 1
    from public.user_roles ur
    join public.role_permissions rp on rp.role_key = ur.role_key
    join public.roles r on r.key = ur.role_key
    where ur.user_id = auth.uid()
      and ur.status = 'active'
      and (ur.expires_at is null or ur.expires_at > now())
      and rp.permission_key = p_permission
      and (ur.city_id is null or not r.is_staff or ur.city_id = p_city)
      and (not r.is_staff or authz.mfa_ok()))
$$;

-- Políticas com a cidade da linha (USING = linha atual, WITH CHECK = linha nova).
-- A checagem global vem primeiro, avaliada uma vez por consulta.
do $$
declare
  rec record;
begin
  for rec in select * from (values
      ('professionals', 'directory.manage'), ('organizations', 'directory.manage'),
      ('advertisers', 'commercial.manage'), ('health_events', 'content.manage')) v(t, perm)
  loop
    execute format('drop policy if exists rbac_manage on public.%I', rec.t);
    execute format(
      'create policy rbac_manage on public.%I for all to authenticated
         using ((select authz.has_permission(%L)) or authz.has_permission(%L, city_id))
         with check ((select authz.has_permission(%L)) or authz.has_permission(%L, city_id))',
      rec.t, rec.perm, rec.perm, rec.perm, rec.perm);
  end loop;
end $$;

drop policy if exists rbac_private_read on public.professionals;
create policy rbac_private_read on public.professionals for select to authenticated
  using ((select authz.has_permission('directory.read_private')) or authz.has_permission('directory.read_private', city_id)
         or authz.is_professional_member(id));
drop policy if exists rbac_private_read on public.organizations;
create policy rbac_private_read on public.organizations for select to authenticated
  using ((select authz.has_permission('directory.read_private')) or authz.has_permission('directory.read_private', city_id)
         or authz.is_organization_member(id));
drop policy if exists rbac_member_read on public.advertisers;
create policy rbac_member_read on public.advertisers for select to authenticated
  using (authz.is_advertiser_member(id) or (select authz.has_permission('commercial.read_metrics'))
         or authz.has_permission('commercial.read_metrics', city_id));

-- Trava de publicação também na exclusão.
create or replace function authz.enforce_content_publish()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then  -- migrations, serviço e SQL do proprietário
    return case when tg_op = 'DELETE' then old else new end;
  end if;
  if (tg_op = 'INSERT' and new.published)
     or (tg_op = 'UPDATE' and new.published is distinct from old.published)
     or (tg_op = 'DELETE' and old.published) then
    if not (authz.has_permission('content.publish') or authz.is_legacy_admin()) then
      raise exception 'Sem permissão para publicar, despublicar ou excluir conteúdo publicado' using errcode = '42501';
    end if;
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;

do $$
declare t text;
begin
  foreach t in array array['articles', 'podcasts', 'magazines', 'health_events'] loop
    execute format('drop trigger if exists enforce_content_publish on public.%I', t);
    execute format('create trigger enforce_content_publish before insert or update or delete on public.%I
                      for each row execute function authz.enforce_content_publish()', t);
  end loop;
end $$;
