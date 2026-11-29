-- Etapa 9 — RPCs do painel administrativo.
-- Padrão da etapa 8: funções SECURITY DEFINER no esquema privado `authz`, com a
-- verificação de permissão logo no início, e wrappers SECURITY INVOKER em `public`.
-- Nenhuma função devolve números simulados: tudo é contado no banco no momento da consulta.

create or replace function authz.is_staff_member()
returns boolean language sql stable security definer set search_path = '' as $$
  select authz.is_active_user(auth.uid()) and authz.mfa_ok() and exists (
    select 1 from public.user_roles ur join public.roles r on r.key = ur.role_key
    where ur.user_id = auth.uid() and ur.status = 'active' and r.is_staff
      and (ur.expires_at is null or ur.expires_at > now()))
$$;

-- ---------------------------------------------------------------------------
-- Dashboard: indicadores reais, por seção conforme a permissão de quem consulta
-- ---------------------------------------------------------------------------
create or replace function authz.admin_dashboard()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  d boolean := authz.has_permission('directory.read_private');
  c boolean := authz.has_permission('content.manage');
  m boolean := authz.has_permission('commercial.manage') or authz.has_permission('commercial.read_metrics');
  r boolean := authz.has_permission('requests.review');
  a boolean := authz.has_permission('audit.read');
  result jsonb := '{}'::jsonb;
  visible_types text[] := '{}';
begin
  if not authz.is_staff_member() then
    raise exception 'Acesso restrito à equipe' using errcode = '42501';
  end if;
  if d then
    visible_types := visible_types || array['professionals', 'organizations', 'specialties', 'insurance_plans', 'cities', 'pharmacy_shifts'];
    result := result || jsonb_build_object('directory', jsonb_build_object(
      'professionals', (select count(*) from public.professionals),
      'professionals_published', (select count(*) from public.professionals where published),
      'professionals_in_review', (select count(*) from public.professionals where editorial_status in ('in_review', 'approved')),
      'professionals_draft', (select count(*) from public.professionals where editorial_status = 'draft'),
      'organizations', (select count(*) from public.organizations),
      'organizations_published', (select count(*) from public.organizations where published),
      'specialties', (select count(*) from public.specialties),
      'incomplete', (select count(*) from public.professionals
                       where coalesce(phone, '') = '' and coalesce(whatsapp, '') = '' and coalesce(public_profile ->> 'primaryWhats', '') = '')
                   + (select count(*) from public.organizations where coalesce(phone, '') = '' and coalesce(whatsapp, '') = ''),
      'without_photo', (select count(*) from public.professionals where coalesce(photo_url, '') = ''),
      'without_logo', (select count(*) from public.organizations where coalesce(logo_url, '') = ''),
      'latest', (select coalesce(jsonb_agg(x order by x ->> 'created_at' desc), '[]'::jsonb) from (
          (select jsonb_build_object('type', 'professional', 'id', id, 'name', name, 'status', editorial_status, 'created_at', created_at) x
             from public.professionals order by created_at desc, name limit 5)
          union all
          (select jsonb_build_object('type', 'organization', 'id', id, 'name', name, 'status', editorial_status, 'created_at', created_at)
             from public.organizations order by created_at desc, name limit 5)) s),
      'sample_without_photo', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name) order by name), '[]'::jsonb)
                                 from (select id, name from public.professionals where coalesce(photo_url, '') = '' order by name limit 5) s),
      'sample_without_logo', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name) order by name), '[]'::jsonb)
                                from (select id, name from public.organizations where coalesce(logo_url, '') = '' order by name limit 5) s),
      'sample_without_contact', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name) order by name), '[]'::jsonb)
                                   from (select id, name from public.professionals
                                         where coalesce(phone, '') = '' and coalesce(whatsapp, '') = '' and coalesce(public_profile ->> 'primaryWhats', '') = ''
                                         order by name limit 5) s)));
  end if;
  if c then
    visible_types := visible_types || array['articles', 'magazines', 'podcasts', 'health_events'];
    result := result || jsonb_build_object('content', jsonb_build_object(
      'articles', (select count(*) from public.articles),
      'articles_published', (select count(*) from public.articles where published),
      'articles_in_review', (select count(*) from public.articles where editorial_status = 'in_review'),
      'magazines', (select count(*) from public.magazines),
      'podcasts', (select count(*) from public.podcasts),
      'podcasts_published', (select count(*) from public.podcasts where published),
      'events_upcoming', (select count(*) from public.health_events where starts_at >= now() and editorial_status <> 'archived')));
  end if;
  if m then
    visible_types := visible_types || array['advertisers', 'commercial_plans'];
    result := result || jsonb_build_object('commercial', jsonb_build_object(
      'advertisers_active', (select count(*) from public.advertisers where active),
      'advertisers', (select count(*) from public.advertisers),
      'expiring_30d', (select count(*) from public.advertisers where active and ends_on between current_date and current_date + 30),
      'commercial_highlights', (select count(*) from public.organizations where featured_kind = 'commercial')
                              + (select count(*) from public.professionals where featured_kind = 'commercial'),
      'editorial_highlights', (select count(*) from public.organizations where featured_kind = 'editorial')
                              + (select count(*) from public.professionals where featured_kind = 'editorial')));
  end if;
  if r then
    visible_types := visible_types || array['inclusion_requests', 'profile_update_requests'];
    result := result || jsonb_build_object('requests', jsonb_build_object(
      'pending', (select count(*) from public.inclusion_requests where status in ('pending', 'in_review', 'awaiting_info'))
               + (select count(*) from public.profile_update_requests where status in ('pending', 'in_review', 'awaiting_info')),
      'latest', (select coalesce(jsonb_agg(x order by x ->> 'created_at' desc), '[]'::jsonb) from (
          (select jsonb_build_object('kind', 'inclusion', 'id', id, 'type', request_type, 'status', status, 'created_at', created_at,
                    'label', coalesce(payload ->> 'name', payload ->> 'nome', 'Solicitação de inclusão')) x
             from public.inclusion_requests where status in ('pending', 'in_review', 'awaiting_info') order by created_at desc limit 5)
          union all
          (select jsonb_build_object('kind', 'update', 'id', id, 'type', target_type, 'status', status, 'created_at', created_at,
                    'label', 'Atualização de cadastro')
             from public.profile_update_requests where status in ('pending', 'in_review', 'awaiting_info') order by created_at desc limit 5)) s)));
  end if;
  -- Atividade recente: apenas tipos de registro que a pessoa pode gerenciar (auditoria completa = audit.read).
  result := result || jsonb_build_object('activity', (
    select coalesce(jsonb_agg(jsonb_build_object('action', l.action, 'entity_type', l.entity_type, 'entity_id', l.entity_id,
             'occurred_at', l.occurred_at, 'actor', coalesce(p.full_name, case when l.actor_id is null then 'Sistema' else 'Equipe' end))
             order by l.occurred_at desc), '[]'::jsonb)
    from (select * from public.audit_logs
          where a or entity_type = any (visible_types)
          order by occurred_at desc limit 12) l
    left join public.user_profiles p on p.user_id = l.actor_id));
  return result;
end $$;

-- ---------------------------------------------------------------------------
-- Usuários (users.read): conta, perfil, papéis e vínculos — sem dados de senha
-- ---------------------------------------------------------------------------
create or replace function authz.admin_list_users(p_search text default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  q text := nullif(lower(trim(p_search)), '');
begin
  if not authz.has_permission('users.read') then
    raise exception 'Sem permissão para consultar usuários' using errcode = '42501';
  end if;
  return (
    select coalesce(jsonb_agg(row order by row ->> 'email'), '[]'::jsonb) from (
      select jsonb_build_object(
        'user_id', u.id, 'email', u.email, 'created_at', u.created_at, 'last_sign_in_at', u.last_sign_in_at,
        'confirmed', u.email_confirmed_at is not null,
        'full_name', p.full_name, 'status', coalesce(p.status, 'active'),
        'roles', coalesce((select jsonb_agg(jsonb_build_object('id', ur.id, 'role', ur.role_key, 'label', r.label,
                    'city_id', ur.city_id, 'status', ur.status, 'expires_at', ur.expires_at) order by r.rank desc)
                  from public.user_roles ur join public.roles r on r.key = ur.role_key
                  where ur.user_id = u.id and ur.status = 'active'), '[]'::jsonb),
        'memberships', jsonb_build_object(
          'professionals', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name))
              from public.professional_memberships m join public.professionals x on x.id = m.professional_id
              where m.user_id = u.id and m.status = 'active'), '[]'::jsonb),
          'organizations', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name))
              from public.organization_memberships m join public.organizations x on x.id = m.organization_id
              where m.user_id = u.id and m.status = 'active'), '[]'::jsonb),
          'advertisers', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name))
              from public.advertiser_memberships m join public.advertisers x on x.id = m.advertiser_id
              where m.user_id = u.id and m.status = 'active'), '[]'::jsonb))) row
      from auth.users u
      left join public.user_profiles p on p.user_id = u.id
      where q is null or lower(u.email) like '%' || q || '%' or lower(coalesce(p.full_name, '')) like '%' || q || '%'
      order by u.email
      limit 500) s);
end $$;

-- ---------------------------------------------------------------------------
-- Histórico de um registro (auditoria filtrada pela permissão sobre o tipo)
-- ---------------------------------------------------------------------------
create or replace function authz.admin_entity_history(p_table text, p_id text, p_slug text default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  perm text := case
    when p_table in ('professionals', 'organizations', 'specialties', 'insurance_plans', 'cities', 'pharmacy_shifts',
                     'professional_specialties', 'professional_insurance', 'organization_insurance', 'organization_professionals') then 'directory.read_private'
    when p_table in ('articles', 'magazines', 'podcasts', 'health_events') then 'content.manage'
    when p_table in ('advertisers', 'commercial_plans', 'advertiser_professionals', 'advertiser_organizations') then 'commercial.manage'
    when p_table = 'media_assets' then 'media.editorial'
    when p_table in ('inclusion_requests', 'profile_update_requests') then 'requests.review'
    when p_table in ('user_roles', 'user_profiles', 'user_invitations') then 'users.read'
    else null end;
begin
  if perm is null then
    raise exception 'Tipo de registro inválido' using errcode = '22023';
  end if;
  if not (authz.has_permission(perm) or authz.has_permission('audit.read')
          or (p_table = 'media_assets' and authz.has_permission('media.manage'))) then
    raise exception 'Sem permissão para consultar este histórico' using errcode = '42501';
  end if;
  return (
    select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'action', l.action, 'occurred_at', l.occurred_at,
             'actor', coalesce(p.full_name, case when l.actor_id is null then 'Sistema' else 'Equipe' end), 'details', l.details)
             order by l.occurred_at desc), '[]'::jsonb)
    from (select * from public.audit_logs
          where entity_type = p_table and (entity_id = p_id or entity_id like p_id || ':%' or entity_id like '%:' || p_id
                                           or (p_slug is not null and entity_id = p_slug))
          order by occurred_at desc limit 200) l
    left join public.user_profiles p on p.user_id = l.actor_id);
end $$;

-- ---------------------------------------------------------------------------
-- Qualidade de dados (directory.read_private): só aponta, nunca preenche
-- ---------------------------------------------------------------------------
create or replace function authz.admin_data_quality()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not authz.has_permission('directory.read_private') then
    raise exception 'Sem permissão para consultar a qualidade dos dados' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'professionals_without_photo', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'slug', slug) order by name), '[]'::jsonb)
        from public.professionals where coalesce(photo_url, '') = ''),
    'organizations_without_logo', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'slug', slug) order by name), '[]'::jsonb)
        from public.organizations where coalesce(logo_url, '') = ''),
    'professionals_without_phone', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'slug', slug) order by name), '[]'::jsonb)
        from public.professionals where coalesce(phone, '') = '' and coalesce(whatsapp, '') = '' and coalesce(public_profile ->> 'primaryWhats', '') = ''),
    'organizations_without_phone', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'slug', slug) order by name), '[]'::jsonb)
        from public.organizations where coalesce(phone, '') = '' and coalesce(whatsapp, '') = ''),
    'professionals_without_address', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'slug', slug) order by name), '[]'::jsonb)
        from public.professionals where coalesce(address, '') = ''
          and not exists (select 1 from jsonb_array_elements(case when jsonb_typeof(public_profile -> 'locations') = 'array' then public_profile -> 'locations' else '[]'::jsonb end) l
                          where coalesce(l ->> 'address', '') <> '')),
    'organizations_without_address', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'slug', slug) order by name), '[]'::jsonb)
        from public.organizations where coalesce(address, '') = ''),
    'professionals_without_registration', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'slug', slug) order by name), '[]'::jsonb)
        from public.professionals where coalesce(registration, '') = ''),
    'professionals_without_description', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'slug', slug) order by name), '[]'::jsonb)
        from public.professionals where coalesce(bio, '') = ''),
    'organizations_without_description', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'slug', slug) order by name), '[]'::jsonb)
        from public.organizations where coalesce(summary, '') = ''),
    'invalid_links', (select coalesce(jsonb_agg(x order by x ->> 'name'), '[]'::jsonb) from (
        select jsonb_build_object('type', 'professional', 'id', id, 'name', name, 'field', f.k, 'value', f.v) x
          from public.professionals, lateral (values ('website', website), ('instagram', instagram)) f(k, v)
          where coalesce(f.v, '') <> '' and f.v !~* '^https?://[^\s/$.?#][^\s]*$'
        union all
        select jsonb_build_object('type', 'organization', 'id', id, 'name', name, 'field', f.k, 'value', f.v)
          from public.organizations, lateral (values ('website', website), ('instagram', instagram), ('map_url', map_url)) f(k, v)
          where coalesce(f.v, '') <> '' and f.v !~* '^https?://[^\s/$.?#][^\s]*$'
        union all
        select jsonb_build_object('type', 'podcast', 'id', id, 'name', title, 'field', 'media_url', 'value', media_url)
          from public.podcasts where coalesce(media_url, '') <> '' and media_url !~* '^https://(www\.)?(youtube\.com|youtu\.be)/') s),
    'possible_duplicates', (select coalesce(jsonb_agg(x), '[]'::jsonb) from (
        select jsonb_build_object('type', 'professional', 'key', lower(name), 'reason', 'Mesmo nome',
                 'items', jsonb_agg(jsonb_build_object('id', id, 'name', name, 'slug', slug))) x
          from public.professionals group by lower(name) having count(*) > 1
        union all
        select jsonb_build_object('type', 'professional', 'key', regexp_replace(phone, '\D', '', 'g'), 'reason', 'Mesmo telefone',
                 'items', jsonb_agg(jsonb_build_object('id', id, 'name', name, 'slug', slug)))
          from public.professionals where length(regexp_replace(coalesce(phone, ''), '\D', '', 'g')) >= 8
          group by regexp_replace(phone, '\D', '', 'g') having count(*) > 1
        union all
        select jsonb_build_object('type', 'organization', 'key', lower(name), 'reason', 'Mesmo nome',
                 'items', jsonb_agg(jsonb_build_object('id', id, 'name', name, 'slug', slug)))
          from public.organizations group by lower(name) having count(*) > 1) s),
    'low_resolution_images', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'entity_type', entity_type, 'entity_slug', entity_slug,
          'role', role, 'width', width, 'height', height, 'public_url', public_url) order by entity_slug), '[]'::jsonb)
        from public.media_assets where role in ('photo', 'logo', 'cover') and status <> 'archived'
          and width is not null and height is not null and least(width, height) < 300),
    'pending_requests', (select count(*) from public.inclusion_requests where status in ('pending', 'in_review', 'awaiting_info'))
                      + (select count(*) from public.profile_update_requests where status in ('pending', 'in_review', 'awaiting_info')));
end $$;

-- ---------------------------------------------------------------------------
-- Relatórios operacionais (somente contagens reais)
-- ---------------------------------------------------------------------------
create or replace function authz.admin_reports()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  d boolean := authz.has_permission('directory.read_private');
  c boolean := authz.has_permission('content.manage');
  m boolean := authz.has_permission('commercial.manage') or authz.has_permission('commercial.read_metrics');
  r boolean := authz.has_permission('requests.review');
  result jsonb := '{}'::jsonb;
begin
  if not (d or c or m or r) then
    raise exception 'Sem permissão para consultar relatórios' using errcode = '42501';
  end if;
  if d then
    result := result || jsonb_build_object(
      'professionals_by_city', (select coalesce(jsonb_agg(jsonb_build_object('label', ci.name, 'total', s.total, 'published', s.published) order by s.total desc), '[]'::jsonb)
          from (select city_id, count(*) total, count(*) filter (where published) published from public.professionals group by city_id) s
          join public.cities ci on ci.id = s.city_id),
      'professionals_by_profession', (select coalesce(jsonb_agg(jsonb_build_object('label', label, 'total', total) order by total desc, label), '[]'::jsonb)
          from (select coalesce(nullif(public_profile ->> 'profession', ''), 'Não informada') label, count(*) total
                from public.professionals group by 1) s),
      'professionals_by_specialty', (select coalesce(jsonb_agg(jsonb_build_object('label', sp.name, 'total', s.total) order by s.total desc, sp.name), '[]'::jsonb)
          from (select specialty_id, count(*) total from public.professional_specialties group by specialty_id) s
          join public.specialties sp on sp.id = s.specialty_id),
      'organizations_by_category', (select coalesce(jsonb_agg(jsonb_build_object('label', category, 'total', total, 'published', published) order by total desc, category), '[]'::jsonb)
          from (select category, count(*) total, count(*) filter (where published) published from public.organizations group by category) s),
      'records_by_status', (select jsonb_object_agg(t, s) from (
          select 'professionals' t, jsonb_object_agg(editorial_status, n) s from (select editorial_status, count(*) n from public.professionals group by 1) x
          union all
          select 'organizations', jsonb_object_agg(editorial_status, n) from (select editorial_status, count(*) n from public.organizations group by 1) x) y),
      'incomplete', jsonb_build_object(
          'professionals_without_phone', (select count(*) from public.professionals where coalesce(phone, '') = '' and coalesce(whatsapp, '') = '' and coalesce(public_profile ->> 'primaryWhats', '') = ''),
          'professionals_without_photo', (select count(*) from public.professionals where coalesce(photo_url, '') = ''),
          'professionals_without_registration', (select count(*) from public.professionals where coalesce(registration, '') = ''),
          'organizations_without_logo', (select count(*) from public.organizations where coalesce(logo_url, '') = ''),
          'organizations_without_address', (select count(*) from public.organizations where coalesce(address, '') = '')));
  end if;
  if c then
    result := result || jsonb_build_object('content', jsonb_build_object(
      'articles', (select jsonb_object_agg(editorial_status, n) from (select editorial_status, count(*) n from public.articles group by 1) x),
      'magazines', (select jsonb_object_agg(editorial_status, n) from (select editorial_status, count(*) n from public.magazines group by 1) x),
      'podcasts', (select jsonb_object_agg(editorial_status, n) from (select editorial_status, count(*) n from public.podcasts group by 1) x),
      'events', (select coalesce(jsonb_object_agg(editorial_status, n), '{}'::jsonb) from (select editorial_status, count(*) n from public.health_events group by 1) x)));
  end if;
  if m then
    result := result || jsonb_build_object('commercial', jsonb_build_object(
      'advertisers_active', (select count(*) from public.advertisers where active),
      'advertisers_inactive', (select count(*) from public.advertisers where not active),
      'expiring', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'ends_on', ends_on) order by ends_on), '[]'::jsonb)
          from public.advertisers where active and ends_on is not null and ends_on <= current_date + 60)));
  end if;
  if r then
    result := result || jsonb_build_object('requests', jsonb_build_object(
      'inclusion', (select coalesce(jsonb_object_agg(status, n), '{}'::jsonb) from (select status, count(*) n from public.inclusion_requests group by 1) x),
      'update', (select coalesce(jsonb_object_agg(status, n), '{}'::jsonb) from (select status, count(*) n from public.profile_update_requests group by 1) x)));
  end if;
  return result;
end $$;

-- ---------------------------------------------------------------------------
-- Central de solicitações: troca de estado com observação (nunca publica nada)
-- ---------------------------------------------------------------------------
create or replace function authz.admin_set_request_status(p_kind text, p_id uuid, p_status text, p_note text default null)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare
  requester uuid;
begin
  if not authz.mfa_ok() or not authz.has_permission('requests.review') then
    raise exception 'Sem permissão para analisar solicitações' using errcode = '42501';
  end if;
  if p_status not in ('pending', 'in_review', 'awaiting_info', 'approved', 'rejected', 'completed') then
    raise exception 'Situação inválida' using errcode = '22023';
  end if;
  if p_kind = 'inclusion' then
    update public.inclusion_requests
      set status = p_status, review_note = left(p_note, 2000), reviewed_by = auth.uid(), reviewed_at = now(), updated_at = now()
      where id = p_id;
  elsif p_kind = 'update' then
    select requester_id into requester from public.profile_update_requests where id = p_id;
    if requester = auth.uid() then
      raise exception 'Não é possível analisar a própria solicitação' using errcode = '42501';
    end if;
    update public.profile_update_requests
      set status = p_status, review_note = left(p_note, 1000), reviewed_by = auth.uid(), reviewed_at = now()
      where id = p_id and status <> 'cancelled';
  else
    raise exception 'Tipo de solicitação inválido' using errcode = '22023';
  end if;
  if not found then
    raise exception 'Solicitação não encontrada' using errcode = 'P0002';
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Permissões e wrappers públicos
-- ---------------------------------------------------------------------------
revoke all on function authz.is_staff_member(), authz.admin_dashboard(), authz.admin_list_users(text),
  authz.admin_entity_history(text, text, text), authz.admin_data_quality(), authz.admin_reports(),
  authz.admin_set_request_status(text, uuid, text, text) from public, anon;
grant execute on function authz.is_staff_member(), authz.admin_dashboard(), authz.admin_list_users(text),
  authz.admin_entity_history(text, text, text), authz.admin_data_quality(), authz.admin_reports(),
  authz.admin_set_request_status(text, uuid, text, text) to authenticated;
revoke all on function authz.track_slug(), authz.editorial_sync(), authz.public_json_sync(), authz.touch_row() from public, anon, authenticated;

create or replace function public.admin_dashboard() returns jsonb
language sql stable security invoker set search_path = '' as $$ select authz.admin_dashboard() $$;
create or replace function public.admin_list_users(p_search text default null) returns jsonb
language sql stable security invoker set search_path = '' as $$ select authz.admin_list_users(p_search) $$;
create or replace function public.admin_entity_history(p_table text, p_id text, p_slug text default null) returns jsonb
language sql stable security invoker set search_path = '' as $$ select authz.admin_entity_history(p_table, p_id, p_slug) $$;
create or replace function public.admin_data_quality() returns jsonb
language sql stable security invoker set search_path = '' as $$ select authz.admin_data_quality() $$;
create or replace function public.admin_reports() returns jsonb
language sql stable security invoker set search_path = '' as $$ select authz.admin_reports() $$;
create or replace function public.admin_set_request_status(p_kind text, p_id uuid, p_status text, p_note text default null) returns void
language sql volatile security invoker set search_path = '' as $$ select authz.admin_set_request_status(p_kind, p_id, p_status, p_note) $$;

revoke all on function public.admin_dashboard(), public.admin_list_users(text), public.admin_entity_history(text, text, text),
  public.admin_data_quality(), public.admin_reports(), public.admin_set_request_status(text, uuid, text, text) from public, anon;
grant execute on function public.admin_dashboard(), public.admin_list_users(text), public.admin_entity_history(text, text, text),
  public.admin_data_quality(), public.admin_reports(), public.admin_set_request_status(text, uuid, text, text) to authenticated;
