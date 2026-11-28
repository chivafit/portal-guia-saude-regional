-- Etapa 8 — reforços apontados na revisão de segurança (sem alteração de dados).
-- 1) Convite: vínculos exigem a mesma permissão de admin_set_membership e não
--    atribuem papel a contas preexistentes.
-- 2) Solicitações: o solicitante não pode preencher campos de revisão.
-- 3) health_events: mesma trava de publicação de matérias, podcasts e revistas.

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
  if (p_professional is not null or p_organization is not null) and not authz.user_has_permission(p_invited_by, 'directory.manage') then
    raise exception 'Convidante sem permissão para vincular cadastros do diretório' using errcode = '42501';
  end if;
  if p_advertiser is not null and not authz.user_has_permission(p_invited_by, 'commercial.manage') then
    raise exception 'Convidante sem permissão para vincular anunciantes' using errcode = '42501';
  end if;
  if exists (select 1 from auth.users u where u.id = p_user and u.created_at < now() - interval '10 minutes') then
    raise exception 'Conta preexistente: conceda o papel pela administração' using errcode = '42501';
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
revoke all on function public.service_register_invitation(uuid, text, text, uuid, uuid, uuid, uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.service_register_invitation(uuid, text, text, uuid, uuid, uuid, uuid, uuid, text) to service_role;

drop policy if exists own_insert on public.profile_update_requests;
create policy own_insert on public.profile_update_requests for insert to authenticated
  with check (requester_id = (select auth.uid()) and status = 'pending'
              and reviewed_by is null and reviewed_at is null and review_note is null
              and (select authz.has_permission('requests.create'))
              and ((target_type = 'professional' and authz.is_professional_member(target_id))
                or (target_type = 'organization' and authz.is_organization_member(target_id))
                or (target_type = 'advertiser' and authz.is_advertiser_member(target_id))));

drop policy if exists own_insert on public.privacy_requests;
create policy own_insert on public.privacy_requests for insert to authenticated
  with check (requester_id = (select auth.uid()) and status = 'pending'
              and handled_by is null and handled_at is null and resolution_note is null
              and (select authz.is_active_user(auth.uid())));

do $$ begin
  if not exists (select 1 from pg_trigger where tgname = 'enforce_content_publish' and tgrelid = 'public.health_events'::regclass) then
    create trigger enforce_content_publish before insert or update on public.health_events
      for each row execute function authz.enforce_content_publish();
  end if;
end $$;
