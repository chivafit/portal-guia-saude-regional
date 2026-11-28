-- Etapa 8 — apontamentos do Codex no PR #153.
-- 1) Último superadmin: revogações e suspensões de superadmin são serializadas por
--    um advisory lock da transação antes de contar os superadmins ativos restantes
--    (evita que dois superadmins se removam ao mesmo tempo).
-- 2) Destaques comerciais nunca alteram cadastros com destaque editorial.

create or replace function authz.active_superadmins_except(p_user uuid)
returns bigint language sql stable security definer set search_path = '' as $$
  select count(distinct ur.user_id) from public.user_roles ur
  where ur.role_key = 'superadmin' and ur.status = 'active'
    and (ur.expires_at is null or ur.expires_at > now())
    and ur.user_id <> p_user and authz.is_active_user(ur.user_id)
$$;
revoke all on function authz.active_superadmins_except(uuid) from public, anon, authenticated;

create or replace function authz.admin_revoke_role(p_user_role_id uuid, p_reason text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  rec public.user_roles;
begin
  perform pg_advisory_xact_lock(hashtext('guia.superadmin_guard'));
  select * into rec from public.user_roles where id = p_user_role_id and status = 'active' for update;
  if rec.id is null then
    raise exception 'Papel ativo não encontrado' using errcode = 'P0002';
  end if;
  if not authz.mfa_ok() or not authz.can_manage_role(auth.uid(), rec.user_id, rec.role_key) then
    raise exception 'Sem permissão para revogar este papel' using errcode = '42501';
  end if;
  if rec.role_key = 'superadmin' and authz.active_superadmins_except(rec.user_id) = 0 then
    raise exception 'Não é possível remover o último superadministrador' using errcode = '42501';
  end if;
  update public.user_roles set status = 'revoked', revoked_by = auth.uid(), revoked_at = now(),
    revoke_reason = left(p_reason, 500) where id = rec.id;
end $$;

create or replace function authz.admin_set_user_status(p_user uuid, p_status text, p_reason text default null)
returns void language plpgsql security definer set search_path = '' as $$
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
  if p_status = 'suspended' and authz.user_has_role(p_user, 'superadmin') then
    perform pg_advisory_xact_lock(hashtext('guia.superadmin_guard'));
    if authz.active_superadmins_except(p_user) = 0 then
      raise exception 'Não é possível suspender o último superadministrador' using errcode = '42501';
    end if;
  end if;
  insert into public.user_profiles (user_id) values (p_user) on conflict do nothing;
  update public.user_profiles set status = p_status, status_reason = left(p_reason, 500), updated_by = auth.uid()
  where user_id = p_user;
end $$;

create or replace function authz.commercial_set_highlight(p_kind text, p_slug text, p_featured boolean, p_sponsored boolean default false)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not authz.mfa_ok() or not authz.has_permission('commercial.highlights') then
    raise exception 'Sem permissão para alterar destaques comerciais' using errcode = '42501';
  end if;
  if p_kind = 'organization' then
    update public.organizations
    set featured = p_featured, featured_kind = case when p_featured then 'commercial' end,
        sponsored = coalesce(p_sponsored, false), updated_at = now()
    where slug = p_slug and featured_kind is distinct from 'editorial';
  elsif p_kind = 'professional' then
    update public.professionals
    set featured = p_featured, featured_kind = case when p_featured then 'commercial' end
    where slug = p_slug and featured_kind is distinct from 'editorial';
  else
    raise exception 'Tipo inválido' using errcode = '22023';
  end if;
  if not found then
    raise exception 'Cadastro não encontrado ou com destaque editorial' using errcode = 'P0002';
  end if;
end $$;
