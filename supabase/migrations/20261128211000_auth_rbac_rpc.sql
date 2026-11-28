-- Etapa 8 — operações privilegiadas (RPC) do RBAC.
-- Todas: SECURITY DEFINER, search_path vazio, checagem de permissão no banco,
-- auditoria, e execução negada a anon. Ninguém altera os próprios papéis.

-- Acesso do usuário atual (usado pela interface; a segurança real fica no RLS).
create or replace function public.my_access()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    return jsonb_build_object('authenticated', false);
  end if;
  return jsonb_build_object(
    'authenticated', true,
    'user_id', uid,
    'status', coalesce((select up.status from public.user_profiles up where up.user_id = uid), 'active'),
    'full_name', (select up.full_name from public.user_profiles up where up.user_id = uid),
    'aal', coalesce(auth.jwt() ->> 'aal', 'aal1'),
    'mfa_required', coalesce((select s.require_mfa_for_staff from public.security_settings s where s.id), false),
    'roles', coalesce((select jsonb_agg(jsonb_build_object('role', ur.role_key, 'label', r.label, 'staff', r.is_staff, 'city_id', ur.city_id) order by r.rank desc)
       from public.user_roles ur join public.roles r on r.key = ur.role_key
       where ur.user_id = uid and ur.status = 'active' and (ur.expires_at is null or ur.expires_at > now())), '[]'::jsonb),
    'permissions', coalesce((select jsonb_agg(distinct rp.permission_key)
       from public.user_roles ur join public.role_permissions rp on rp.role_key = ur.role_key
       where ur.user_id = uid and ur.status = 'active' and (ur.expires_at is null or ur.expires_at > now())
         and authz.is_active_user(uid)), '[]'::jsonb),
    'professionals', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'slug', p.slug, 'name', p.name, 'published', p.published))
       from public.professional_memberships m join public.professionals p on p.id = m.professional_id
       where m.user_id = uid and m.status = 'active'), '[]'::jsonb),
    'organizations', coalesce((select jsonb_agg(jsonb_build_object('id', o.id, 'slug', o.slug, 'name', o.name, 'published', o.published))
       from public.organization_memberships m join public.organizations o on o.id = m.organization_id
       where m.user_id = uid and m.status = 'active'), '[]'::jsonb),
    'advertisers', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'name', a.name, 'plan', a.plan, 'active', a.active))
       from public.advertiser_memberships m join public.advertisers a on a.id = m.advertiser_id
       where m.user_id = uid and m.status = 'active'), '[]'::jsonb)
  );
end $$;

-- Regra central: quem pode conceder/revogar qual papel para quem.
create or replace function authz.can_manage_role(p_actor uuid, p_target uuid, p_role text)
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare
  target_rank integer;
begin
  if p_actor is null or p_target is null or p_actor = p_target then
    return false;                                   -- ninguém altera os próprios papéis
  end if;
  select r.rank into target_rank from public.roles r where r.key = p_role;
  if target_rank is null then return false; end if;
  if p_role in ('superadmin', 'admin') then
    return authz.user_has_permission(p_actor, 'users.manage_admins');
  end if;
  return authz.user_has_permission(p_actor, 'users.manage_roles')
     and target_rank < authz.user_max_rank(p_actor);
end $$;

create or replace function public.can_invite(p_role text)
returns boolean language sql stable security definer set search_path = '' as $$
  select authz.has_permission('users.invite')
     and (case when p_role in ('superadmin', 'admin') then authz.has_permission('users.manage_admins')
               else coalesce((select r.rank from public.roles r where r.key = p_role), 1000) < authz.user_max_rank(auth.uid()) end)
$$;

create or replace function public.admin_grant_role(p_user uuid, p_role text, p_city uuid default null, p_reason text default null)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare
  new_id uuid;
begin
  if not authz.mfa_ok() or not authz.can_manage_role(auth.uid(), p_user, p_role) then
    raise exception 'Sem permissão para conceder este papel' using errcode = '42501';
  end if;
  if not exists (select 1 from auth.users u where u.id = p_user) then
    raise exception 'Usuário não encontrado' using errcode = 'P0002';
  end if;
  insert into public.user_profiles (user_id) values (p_user) on conflict do nothing;
  insert into public.user_roles (user_id, role_key, city_id, granted_by, grant_reason)
  values (p_user, p_role, p_city, auth.uid(), left(p_reason, 500))
  returning id into new_id;
  return new_id;
exception when unique_violation then
  raise exception 'O usuário já possui este papel ativo' using errcode = '23505';
end $$;

create or replace function public.admin_revoke_role(p_user_role_id uuid, p_reason text default null)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare
  rec public.user_roles;
begin
  select * into rec from public.user_roles where id = p_user_role_id and status = 'active' for update;
  if rec.id is null then
    raise exception 'Papel ativo não encontrado' using errcode = 'P0002';
  end if;
  if not authz.mfa_ok() or not authz.can_manage_role(auth.uid(), rec.user_id, rec.role_key) then
    raise exception 'Sem permissão para revogar este papel' using errcode = '42501';
  end if;
  if rec.role_key = 'superadmin' and (select count(*) from public.user_roles
      where role_key = 'superadmin' and status = 'active' and id <> rec.id) = 0 then
    raise exception 'Não é possível remover o último superadministrador' using errcode = '42501';
  end if;
  update public.user_roles set status = 'revoked', revoked_by = auth.uid(), revoked_at = now(),
    revoke_reason = left(p_reason, 500) where id = rec.id;
end $$;

-- Suspender/reativar conta (efeito imediato: todas as permissões deixam de valer).
create or replace function public.admin_set_user_status(p_user uuid, p_status text, p_reason text default null)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  if p_status not in ('active', 'suspended') then
    raise exception 'Status inválido' using errcode = '22023';
  end if;
  if p_user = auth.uid() or not authz.mfa_ok() or not authz.has_permission('users.manage_roles') then
    raise exception 'Sem permissão para alterar o status desta conta' using errcode = '42501';
  end if;
  if authz.user_max_rank(p_user) >= authz.user_max_rank(auth.uid()) and not authz.has_permission('users.manage_admins') then
    raise exception 'Sem permissão para alterar o status desta conta' using errcode = '42501';
  end if;
  insert into public.user_profiles (user_id) values (p_user) on conflict do nothing;
  update public.user_profiles set status = p_status, status_reason = left(p_reason, 500), updated_by = auth.uid()
  where user_id = p_user;
end $$;

-- Vincular/desvincular conta a cadastro público (profissional, estabelecimento, anunciante).
create or replace function public.admin_set_membership(p_kind text, p_user uuid, p_target uuid, p_active boolean)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  if p_kind not in ('professional', 'organization', 'advertiser') then
    raise exception 'Tipo de vínculo inválido' using errcode = '22023';
  end if;
  if p_user = auth.uid() or not authz.mfa_ok() or not (
       (p_kind in ('professional', 'organization') and authz.has_permission('directory.manage'))
    or (p_kind = 'advertiser' and authz.has_permission('commercial.manage'))) then
    raise exception 'Sem permissão para alterar vínculos' using errcode = '42501';
  end if;
  if p_kind = 'professional' then
    if p_active then
      insert into public.professional_memberships (user_id, professional_id, status, verified_by, verified_at)
      values (p_user, p_target, 'active', auth.uid(), now())
      on conflict (user_id, professional_id) where status <> 'revoked'
      do update set status = 'active', verified_by = auth.uid(), verified_at = now();
    else
      update public.professional_memberships set status = 'revoked', revoked_by = auth.uid(), revoked_at = now()
      where user_id = p_user and professional_id = p_target and status <> 'revoked';
    end if;
  elsif p_kind = 'organization' then
    if p_active then
      insert into public.organization_memberships (user_id, organization_id, status, verified_by, verified_at)
      values (p_user, p_target, 'active', auth.uid(), now())
      on conflict (user_id, organization_id) where status <> 'revoked'
      do update set status = 'active', verified_by = auth.uid(), verified_at = now();
    else
      update public.organization_memberships set status = 'revoked', revoked_by = auth.uid(), revoked_at = now()
      where user_id = p_user and organization_id = p_target and status <> 'revoked';
    end if;
  else
    if p_active then
      insert into public.advertiser_memberships (user_id, advertiser_id, status, verified_by, verified_at)
      values (p_user, p_target, 'active', auth.uid(), now())
      on conflict (user_id, advertiser_id) where status <> 'revoked'
      do update set status = 'active', verified_by = auth.uid(), verified_at = now();
    else
      update public.advertiser_memberships set status = 'revoked', revoked_by = auth.uid(), revoked_at = now()
      where user_id = p_user and advertiser_id = p_target and status <> 'revoked';
    end if;
  end if;
end $$;

-- Solicitações de atualização: o solicitante pode cancelar; revisores aprovam/rejeitam.
-- (A aplicação das mudanças aprovadas no cadastro público fica para o painel da etapa 9.)
create or replace function public.cancel_profile_update_request(p_request uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  update public.profile_update_requests set status = 'cancelled'
  where id = p_request and requester_id = auth.uid() and status = 'pending';
  if not found then
    raise exception 'Solicitação não encontrada ou já analisada' using errcode = 'P0002';
  end if;
end $$;

create or replace function public.review_profile_update_request(p_request uuid, p_approve boolean, p_note text default null)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  if not authz.mfa_ok() or not authz.has_permission('requests.review') then
    raise exception 'Sem permissão para analisar solicitações' using errcode = '42501';
  end if;
  update public.profile_update_requests
  set status = case when p_approve then 'approved' else 'rejected' end,
      reviewed_by = auth.uid(), reviewed_at = now(), review_note = left(p_note, 1000)
  where id = p_request and status = 'pending' and requester_id <> auth.uid();
  if not found then
    raise exception 'Solicitação não encontrada, já analisada ou própria' using errcode = 'P0002';
  end if;
end $$;

create or replace function public.review_privacy_request(p_request uuid, p_status text, p_note text default null)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  if p_status not in ('in_progress', 'completed', 'rejected') then
    raise exception 'Status inválido' using errcode = '22023';
  end if;
  if not authz.mfa_ok() or not authz.has_permission('privacy.review') then
    raise exception 'Sem permissão para atender solicitações de privacidade' using errcode = '42501';
  end if;
  update public.privacy_requests set status = p_status, handled_by = auth.uid(), handled_at = now(),
    resolution_note = left(p_note, 2000)
  where id = p_request and status in ('pending', 'in_progress');
  if not found then
    raise exception 'Solicitação não encontrada ou encerrada' using errcode = 'P0002';
  end if;
end $$;

-- Destaques comerciais sem dar ao comercial acesso amplo de edição aos cadastros.
create or replace function public.commercial_set_highlight(p_kind text, p_slug text, p_featured boolean, p_sponsored boolean default false)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  if not authz.mfa_ok() or not authz.has_permission('commercial.highlights') then
    raise exception 'Sem permissão para alterar destaques comerciais' using errcode = '42501';
  end if;
  if p_kind = 'organization' then
    update public.organizations
    set featured = p_featured, featured_kind = case when p_featured then 'commercial' end,
        sponsored = coalesce(p_sponsored, false), updated_at = now()
    where slug = p_slug and (featured_kind is distinct from 'editorial' or not p_featured);
  elsif p_kind = 'professional' then
    update public.professionals
    set featured = p_featured, featured_kind = case when p_featured then 'commercial' end
    where slug = p_slug and (featured_kind is distinct from 'editorial');
  else
    raise exception 'Tipo inválido' using errcode = '22023';
  end if;
  if not found then
    raise exception 'Cadastro não encontrado ou com destaque editorial' using errcode = 'P0002';
  end if;
end $$;

create or replace function public.admin_set_require_mfa(p_required boolean)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  if not authz.has_permission('security.settings') then
    raise exception 'Sem permissão para alterar configurações de segurança' using errcode = '42501';
  end if;
  -- Ao ativar, quem ativa precisa já estar com MFA (evita trancar a si mesmo).
  if p_required and coalesce(auth.jwt() ->> 'aal', '') <> 'aal2' then
    raise exception 'Ative e confirme o MFA na sua conta antes de exigir para a equipe' using errcode = '42501';
  end if;
  update public.security_settings set require_mfa_for_staff = p_required, updated_by = auth.uid() where id;
end $$;

-- Usado pela Edge Function de convites (somente service_role).
create or replace function public.service_register_invitation(
  p_invited_by uuid, p_email text, p_role text, p_user uuid, p_city uuid default null,
  p_professional uuid default null, p_organization uuid default null, p_advertiser uuid default null, p_note text default null)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare
  inv uuid;
begin
  if coalesce(auth.jwt() ->> 'role', '') <> 'service_role' then
    raise exception 'Somente o serviço de convites pode registrar convites' using errcode = '42501';
  end if;
  if not authz.user_has_permission(p_invited_by, 'users.invite') or not authz.can_manage_role(p_invited_by, p_user, p_role) then
    raise exception 'Convidante sem permissão para este papel' using errcode = '42501';
  end if;
  insert into public.user_profiles (user_id) values (p_user) on conflict do nothing;
  insert into public.user_invitations (email, role_key, city_id, professional_id, organization_id, advertiser_id,
    status, invited_by, invited_user_id, note)
  values (lower(p_email), p_role, p_city, p_professional, p_organization, p_advertiser, 'sent', p_invited_by, p_user, left(p_note, 500))
  returning id into inv;
  insert into public.user_roles (user_id, role_key, city_id, granted_by, grant_reason)
  values (p_user, p_role, p_city, p_invited_by, 'convite ' || inv)
  on conflict do nothing;
  if p_professional is not null then
    insert into public.professional_memberships (user_id, professional_id, status, verified_by, verified_at)
    values (p_user, p_professional, 'active', p_invited_by, now()) on conflict do nothing;
  end if;
  if p_organization is not null then
    insert into public.organization_memberships (user_id, organization_id, status, verified_by, verified_at)
    values (p_user, p_organization, 'active', p_invited_by, now()) on conflict do nothing;
  end if;
  if p_advertiser is not null then
    insert into public.advertiser_memberships (user_id, advertiser_id, status, verified_by, verified_at)
    values (p_user, p_advertiser, 'active', p_invited_by, now()) on conflict do nothing;
  end if;
  perform authz.write_audit('invitation.sent', 'user_invitations', inv::text,
    jsonb_build_object('role', p_role, 'invited_by', p_invited_by, 'city_id', p_city));
  return inv;
end $$;

-- Marca convite como aceito no primeiro acesso (chamado pela interface).
create or replace function public.accept_my_invitation()
returns void language sql volatile security definer set search_path = '' as $$
  update public.user_invitations set status = 'accepted', accepted_at = now()
  where invited_user_id = auth.uid() and status = 'sent'
$$;

-- Primeiros superadministradores: SOMENTE pelo proprietário do banco (SQL Editor).
-- A conta deve existir (convite enviado pelo painel do Supabase). Não cria senha.
create or replace function authz.bootstrap_superadmin(p_email text, p_full_name text default null)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare
  uid uuid;
  rid uuid;
begin
  select u.id into uid from auth.users u where lower(u.email) = lower(p_email);
  if uid is null then
    raise exception 'Conta % não encontrada. Envie o convite pelo painel do Supabase primeiro.', p_email;
  end if;
  insert into public.user_profiles (user_id, full_name) values (uid, p_full_name)
  on conflict (user_id) do update set full_name = coalesce(excluded.full_name, public.user_profiles.full_name);
  insert into public.user_roles (user_id, role_key, grant_reason)
  values (uid, 'superadmin', 'bootstrap pelo proprietário do projeto')
  on conflict do nothing
  returning id into rid;
  perform authz.write_audit('role.bootstrap_superadmin', 'user_roles', coalesce(rid::text, uid::text),
    jsonb_build_object('user_id', uid));
  return uid;
end $$;

-- Permissões de execução
revoke all on function public.my_access(), public.can_invite(text),
  public.admin_grant_role(uuid, text, uuid, text), public.admin_revoke_role(uuid, text),
  public.admin_set_user_status(uuid, text, text), public.admin_set_membership(text, uuid, uuid, boolean),
  public.cancel_profile_update_request(uuid), public.review_profile_update_request(uuid, boolean, text),
  public.review_privacy_request(uuid, text, text), public.commercial_set_highlight(text, text, boolean, boolean),
  public.admin_set_require_mfa(boolean), public.accept_my_invitation(),
  public.service_register_invitation(uuid, text, text, uuid, uuid, uuid, uuid, uuid, text)
  from public, anon;
grant execute on function public.my_access(), public.can_invite(text),
  public.admin_grant_role(uuid, text, uuid, text), public.admin_revoke_role(uuid, text),
  public.admin_set_user_status(uuid, text, text), public.admin_set_membership(text, uuid, uuid, boolean),
  public.cancel_profile_update_request(uuid), public.review_profile_update_request(uuid, boolean, text),
  public.review_privacy_request(uuid, text, text), public.commercial_set_highlight(text, text, boolean, boolean),
  public.admin_set_require_mfa(boolean), public.accept_my_invitation()
  to authenticated;
revoke execute on function public.service_register_invitation(uuid, text, text, uuid, uuid, uuid, uuid, uuid, text) from authenticated;
grant execute on function public.service_register_invitation(uuid, text, text, uuid, uuid, uuid, uuid, uuid, text) to service_role;
revoke all on function authz.can_manage_role(uuid, uuid, text), authz.bootstrap_superadmin(text, text) from public, anon, authenticated;
grant execute on function authz.can_manage_role(uuid, uuid, text) to service_role;
