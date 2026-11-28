-- Etapa 8 — Autenticação, papéis e permissões (RBAC), auditoria e LGPD.
--
-- Princípios
-- * Contas de acesso (auth.users) são separadas dos cadastros públicos
--   (professionals, organizations, advertisers). O vínculo é feito por tabelas de
--   "memberships", aprovadas por administradores.
-- * Papéis e permissões ficam em tabelas, nunca em user_metadata. A checagem é
--   feita no banco a cada requisição: revogar um papel ou suspender um usuário
--   produz efeito imediato, inclusive em sessões já emitidas.
-- * Funções auxiliares no schema privado "authz" (SECURITY DEFINER, search_path
--   vazio) evitam políticas recursivas.
-- * Alterações de papéis só por funções privilegiadas (RPC) com regras: ninguém
--   altera os próprios papéis; só superadministradores concedem admin/superadmin;
--   o último superadministrador não pode ser removido.
-- * Compatível com a autorização anterior (app_metadata.guia_role = 'admin'):
--   as políticas antigas continuam valendo; as novas são adicionais.
-- Idempotente e não destrutiva.

create schema if not exists authz;
revoke all on schema authz from public;
grant usage on schema authz to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 1. Catálogo de papéis e permissões
-- ---------------------------------------------------------------------------
create table if not exists public.roles (
  key text primary key check (key ~ '^[a-z_]+$'),
  label text not null,
  description text not null,
  is_staff boolean not null default false,
  rank smallint not null check (rank between 0 and 100),
  created_at timestamptz not null default now()
);

create table if not exists public.permissions (
  key text primary key check (key ~ '^[a-z_]+(\.[a-z_]+)+$'),
  description text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.role_permissions (
  role_key text not null references public.roles (key) on update cascade,
  permission_key text not null references public.permissions (key) on update cascade,
  primary key (role_key, permission_key)
);
create index if not exists role_permissions_permission_idx on public.role_permissions (permission_key);

insert into public.roles (key, label, description, is_staff, rank) values
  ('superadmin', 'Superadministrador', 'Acesso integral: usuários, permissões, cidades, cadastros, editorial, comercial e auditoria.', true, 100),
  ('admin', 'Administrador', 'Cadastros, conteúdo, mídia, aprovação de solicitações e operação. Não concede papéis administrativos.', true, 80),
  ('editor', 'Editor', 'Matérias, revistas, podcasts e conteúdo editorial. Publicação depende de aprovação.', true, 50),
  ('commercial', 'Comercial', 'Anunciantes, planos, destaques e indicadores comerciais.', true, 50),
  ('professional', 'Profissional de saúde', 'Próprio perfil, solicitações de atualização e envio de materiais.', false, 10),
  ('organization', 'Estabelecimento', 'Estabelecimentos vinculados, solicitações de atualização e envio de materiais.', false, 10),
  ('advertiser', 'Anunciante', 'Perfis comerciais vinculados, plano contratado e envio de materiais para moderação.', false, 10)
on conflict (key) do update set label = excluded.label, description = excluded.description,
  is_staff = excluded.is_staff, rank = excluded.rank;

insert into public.permissions (key, description) values
  ('users.read', 'Consultar usuários, papéis e vínculos'),
  ('users.invite', 'Convidar usuários'),
  ('users.manage_roles', 'Conceder e revogar papéis não administrativos'),
  ('users.manage_admins', 'Conceder e revogar papéis administrativos'),
  ('audit.read', 'Consultar registros de auditoria'),
  ('security.settings', 'Alterar configurações de segurança'),
  ('cities.manage', 'Gerenciar cidades'),
  ('directory.manage', 'Gerenciar profissionais, estabelecimentos e especialidades'),
  ('directory.read_private', 'Consultar cadastros não publicados'),
  ('content.manage', 'Criar e editar matérias, podcasts, revistas e eventos'),
  ('content.publish', 'Publicar e despublicar conteúdo'),
  ('media.manage', 'Gerenciar todos os arquivos públicos'),
  ('media.editorial', 'Gerenciar arquivos editoriais (matérias, revistas, podcasts)'),
  ('media.commercial', 'Gerenciar arquivos comerciais (logos e capas de estabelecimentos)'),
  ('commercial.manage', 'Gerenciar anunciantes e planos'),
  ('commercial.highlights', 'Gerenciar destaques comerciais'),
  ('commercial.read_metrics', 'Consultar indicadores comerciais'),
  ('requests.review', 'Aprovar ou rejeitar solicitações de atualização e inclusão'),
  ('submissions.review', 'Moderar arquivos enviados por usuários'),
  ('privacy.review', 'Atender solicitações de privacidade (LGPD)'),
  ('profile.own', 'Consultar o próprio perfil vinculado'),
  ('requests.create', 'Solicitar atualização do próprio cadastro'),
  ('submissions.create', 'Enviar arquivos para moderação'),
  ('metrics.own', 'Consultar os próprios indicadores'),
  ('commercial.own', 'Consultar o próprio plano comercial')
on conflict (key) do update set description = excluded.description;

insert into public.role_permissions (role_key, permission_key)
select r, p from (values
  -- superadmin: tudo
  ('superadmin','users.read'),('superadmin','users.invite'),('superadmin','users.manage_roles'),('superadmin','users.manage_admins'),
  ('superadmin','audit.read'),('superadmin','security.settings'),('superadmin','cities.manage'),('superadmin','directory.manage'),
  ('superadmin','directory.read_private'),('superadmin','content.manage'),('superadmin','content.publish'),('superadmin','media.manage'),
  ('superadmin','media.editorial'),('superadmin','media.commercial'),('superadmin','commercial.manage'),('superadmin','commercial.highlights'),
  ('superadmin','commercial.read_metrics'),('superadmin','requests.review'),('superadmin','submissions.review'),('superadmin','privacy.review'),
  -- admin: operação, sem papéis administrativos, auditoria, segurança ou cidades
  ('admin','users.read'),('admin','users.invite'),('admin','users.manage_roles'),('admin','directory.manage'),('admin','directory.read_private'),
  ('admin','content.manage'),('admin','content.publish'),('admin','media.manage'),('admin','media.editorial'),('admin','media.commercial'),
  ('admin','requests.review'),('admin','submissions.review'),('admin','privacy.review'),
  -- editor: conteúdo editorial, sem publicar
  ('editor','content.manage'),('editor','media.editorial'),('editor','directory.read_private'),
  -- comercial
  ('commercial','commercial.manage'),('commercial','commercial.highlights'),('commercial','commercial.read_metrics'),('commercial','media.commercial'),
  -- contas externas
  ('professional','profile.own'),('professional','requests.create'),('professional','submissions.create'),('professional','metrics.own'),
  ('organization','profile.own'),('organization','requests.create'),('organization','submissions.create'),('organization','metrics.own'),
  ('advertiser','profile.own'),('advertiser','requests.create'),('advertiser','submissions.create'),('advertiser','metrics.own'),('advertiser','commercial.own')
) as v(r, p)
on conflict do nothing;

-- ---------------------------------------------------------------------------
-- 2. Perfis de usuário, papéis e vínculos
-- ---------------------------------------------------------------------------
create table if not exists public.user_profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  full_name text check (char_length(full_name) <= 160),
  status text not null default 'active' check (status in ('active', 'suspended', 'anonymized')),
  status_reason text check (char_length(status_reason) <= 500),
  terms_accepted_at timestamptz,
  privacy_policy_version text check (char_length(privacy_policy_version) <= 40),
  marketing_consent boolean not null default false,
  marketing_consent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null
);

create table if not exists public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  role_key text not null references public.roles (key) on update cascade,
  city_id uuid references public.cities (id) on delete cascade,   -- null = todas as cidades
  status text not null default 'active' check (status in ('active', 'revoked')),
  expires_at timestamptz,
  granted_by uuid references auth.users (id) on delete set null,
  granted_at timestamptz not null default now(),
  grant_reason text check (char_length(grant_reason) <= 500),
  revoked_by uuid references auth.users (id) on delete set null,
  revoked_at timestamptz,
  revoke_reason text check (char_length(revoke_reason) <= 500),
  updated_at timestamptz not null default now(),
  check ((status = 'revoked') = (revoked_at is not null))
);
create unique index if not exists user_roles_active_unique
  on public.user_roles (user_id, role_key, coalesce(city_id, '00000000-0000-0000-0000-000000000000'::uuid))
  where status = 'active';
create index if not exists user_roles_user_idx on public.user_roles (user_id) where status = 'active';
create index if not exists user_roles_role_idx on public.user_roles (role_key);
create index if not exists user_roles_city_idx on public.user_roles (city_id);
create index if not exists user_roles_granted_by_idx on public.user_roles (granted_by);
create index if not exists user_roles_revoked_by_idx on public.user_roles (revoked_by);

-- Vínculos conta ↔ cadastro público (um profissional pode existir sem conta).
create table if not exists public.professional_memberships (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  professional_id uuid not null references public.professionals (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'active', 'revoked')),
  verified_by uuid references auth.users (id) on delete set null,
  verified_at timestamptz,
  revoked_by uuid references auth.users (id) on delete set null,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists professional_memberships_unique on public.professional_memberships (user_id, professional_id) where status <> 'revoked';
create index if not exists professional_memberships_professional_idx on public.professional_memberships (professional_id);
create index if not exists professional_memberships_verified_by_idx on public.professional_memberships (verified_by);
create index if not exists professional_memberships_revoked_by_idx on public.professional_memberships (revoked_by);

create table if not exists public.organization_memberships (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'active', 'revoked')),
  verified_by uuid references auth.users (id) on delete set null,
  verified_at timestamptz,
  revoked_by uuid references auth.users (id) on delete set null,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists organization_memberships_unique on public.organization_memberships (user_id, organization_id) where status <> 'revoked';
create index if not exists organization_memberships_organization_idx on public.organization_memberships (organization_id);
create index if not exists organization_memberships_verified_by_idx on public.organization_memberships (verified_by);
create index if not exists organization_memberships_revoked_by_idx on public.organization_memberships (revoked_by);

-- Aproveita a tabela advertisers existente.
alter table public.advertisers
  add column if not exists city_id uuid references public.cities (id) on delete set null,
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();
create index if not exists advertisers_city_id_idx on public.advertisers (city_id);

create table if not exists public.advertiser_memberships (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  advertiser_id uuid not null references public.advertisers (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'active', 'revoked')),
  verified_by uuid references auth.users (id) on delete set null,
  verified_at timestamptz,
  revoked_by uuid references auth.users (id) on delete set null,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists advertiser_memberships_unique on public.advertiser_memberships (user_id, advertiser_id) where status <> 'revoked';
create index if not exists advertiser_memberships_advertiser_idx on public.advertiser_memberships (advertiser_id);
create index if not exists advertiser_memberships_verified_by_idx on public.advertiser_memberships (verified_by);
create index if not exists advertiser_memberships_revoked_by_idx on public.advertiser_memberships (revoked_by);

-- Convites (o token fica no Supabase Auth; aqui só o registro administrativo).
create table if not exists public.user_invitations (
  id uuid primary key default gen_random_uuid(),
  email text not null check (email = lower(email) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(email) <= 254),
  role_key text not null references public.roles (key) on update cascade,
  city_id uuid references public.cities (id) on delete set null,
  professional_id uuid references public.professionals (id) on delete set null,
  organization_id uuid references public.organizations (id) on delete set null,
  advertiser_id uuid references public.advertisers (id) on delete set null,
  status text not null default 'sent' check (status in ('sent', 'accepted', 'revoked', 'expired', 'failed')),
  invited_by uuid references auth.users (id) on delete set null,
  invited_user_id uuid references auth.users (id) on delete set null,
  note text check (char_length(note) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  accepted_at timestamptz,
  expires_at timestamptz not null default (now() + interval '7 days')
);
create index if not exists user_invitations_email_idx on public.user_invitations (email);
create index if not exists user_invitations_invited_by_idx on public.user_invitations (invited_by);
create index if not exists user_invitations_invited_user_idx on public.user_invitations (invited_user_id);
create index if not exists user_invitations_role_idx on public.user_invitations (role_key);
create index if not exists user_invitations_city_idx on public.user_invitations (city_id);
create index if not exists user_invitations_professional_idx on public.user_invitations (professional_id);
create index if not exists user_invitations_organization_idx on public.user_invitations (organization_id);
create index if not exists user_invitations_advertiser_idx on public.user_invitations (advertiser_id);

-- ---------------------------------------------------------------------------
-- 3. Solicitações (atualização cadastral e LGPD) e configurações de segurança
-- ---------------------------------------------------------------------------
create table if not exists public.profile_update_requests (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references auth.users (id) on delete cascade,
  target_type text not null check (target_type in ('professional', 'organization', 'advertiser')),
  target_id uuid not null,
  changes jsonb not null default '{}'::jsonb check (jsonb_typeof(changes) = 'object' and pg_column_size(changes) <= 20000),
  attachments jsonb not null default '[]'::jsonb check (jsonb_typeof(attachments) = 'array' and jsonb_array_length(attachments) <= 10),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'cancelled')),
  reviewed_by uuid references auth.users (id) on delete set null,
  reviewed_at timestamptz,
  review_note text check (char_length(review_note) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists profile_update_requests_requester_idx on public.profile_update_requests (requester_id);
create index if not exists profile_update_requests_status_idx on public.profile_update_requests (status);
create index if not exists profile_update_requests_reviewed_by_idx on public.profile_update_requests (reviewed_by);

create table if not exists public.privacy_requests (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid references auth.users (id) on delete set null,
  request_type text not null check (request_type in ('access', 'rectification', 'deletion', 'anonymization', 'consent_revocation')),
  details text check (char_length(details) <= 2000),
  status text not null default 'pending' check (status in ('pending', 'in_progress', 'completed', 'rejected')),
  handled_by uuid references auth.users (id) on delete set null,
  handled_at timestamptz,
  resolution_note text check (char_length(resolution_note) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists privacy_requests_requester_idx on public.privacy_requests (requester_id);
create index if not exists privacy_requests_handled_by_idx on public.privacy_requests (handled_by);

create table if not exists public.security_settings (
  id boolean primary key default true check (id),
  require_mfa_for_staff boolean not null default false,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null
);
insert into public.security_settings (id) values (true) on conflict do nothing;
create index if not exists security_settings_updated_by_idx on public.security_settings (updated_by);

-- ---------------------------------------------------------------------------
-- 4. Auditoria (somente inserção por funções privilegiadas; leitura: audit.read)
-- ---------------------------------------------------------------------------
create table if not exists public.audit_logs (
  id bigint generated always as identity primary key,
  occurred_at timestamptz not null default now(),
  actor_id uuid,                -- sem FK: o registro sobrevive à exclusão da conta
  actor_role text,              -- papel do token (authenticated, service_role, postgres)
  action text not null check (char_length(action) <= 80),
  entity_type text not null check (char_length(entity_type) <= 60),
  entity_id text check (char_length(entity_id) <= 120),
  city_id uuid,
  details jsonb not null default '{}'::jsonb check (pg_column_size(details) <= 8000)
);
create index if not exists audit_logs_occurred_idx on public.audit_logs (occurred_at desc);
create index if not exists audit_logs_actor_idx on public.audit_logs (actor_id);
create index if not exists audit_logs_entity_idx on public.audit_logs (entity_type, entity_id);

-- ---------------------------------------------------------------------------
-- 5. Funções de autorização (schema privado authz)
-- ---------------------------------------------------------------------------
create or replace function authz.is_active_user(p_uid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_uid is not null and coalesce(
    (select up.status = 'active' from public.user_profiles up where up.user_id = p_uid), true)
$$;

create or replace function authz.mfa_ok()
returns boolean language sql stable security definer set search_path = '' as $$
  select not coalesce((select s.require_mfa_for_staff from public.security_settings s where s.id), false)
      or coalesce(auth.jwt() ->> 'aal', '') = 'aal2'
$$;

-- Permissão de um usuário específico (sem checar MFA: usada por funções de serviço).
create or replace function authz.user_has_permission(p_uid uuid, p_permission text, p_city uuid default null)
returns boolean language sql stable security definer set search_path = '' as $$
  select authz.is_active_user(p_uid) and exists (
    select 1
    from public.user_roles ur
    join public.role_permissions rp on rp.role_key = ur.role_key
    where ur.user_id = p_uid
      and ur.status = 'active'
      and (ur.expires_at is null or ur.expires_at > now())
      and rp.permission_key = p_permission
      and (ur.city_id is null or p_city is null or ur.city_id = p_city))
$$;

-- Permissão do usuário da requisição (exige MFA para papéis de equipe quando ativado).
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
      and (ur.city_id is null or p_city is null or ur.city_id = p_city)
      and (not r.is_staff or authz.mfa_ok()))
$$;

create or replace function authz.user_has_role(p_uid uuid, p_role text)
returns boolean language sql stable security definer set search_path = '' as $$
  select authz.is_active_user(p_uid) and exists (
    select 1 from public.user_roles ur
    where ur.user_id = p_uid and ur.role_key = p_role and ur.status = 'active'
      and (ur.expires_at is null or ur.expires_at > now()))
$$;

create or replace function authz.user_max_rank(p_uid uuid)
returns integer language sql stable security definer set search_path = '' as $$
  select coalesce(max(r.rank), 0)::integer
  from public.user_roles ur join public.roles r on r.key = ur.role_key
  where ur.user_id = p_uid and ur.status = 'active' and (ur.expires_at is null or ur.expires_at > now())
$$;

create or replace function authz.is_professional_member(p_professional uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select authz.is_active_user(auth.uid()) and exists (
    select 1 from public.professional_memberships m
    where m.user_id = auth.uid() and m.professional_id = p_professional and m.status = 'active')
$$;

create or replace function authz.is_organization_member(p_organization uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select authz.is_active_user(auth.uid()) and exists (
    select 1 from public.organization_memberships m
    where m.user_id = auth.uid() and m.organization_id = p_organization and m.status = 'active')
$$;

create or replace function authz.is_advertiser_member(p_advertiser uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select authz.is_active_user(auth.uid()) and exists (
    select 1 from public.advertiser_memberships m
    where m.user_id = auth.uid() and m.advertiser_id = p_advertiser and m.status = 'active')
$$;

-- Compatibilidade com a autorização da etapa 6 (app_metadata.guia_role = 'admin').
create or replace function authz.is_legacy_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((auth.jwt() -> 'app_metadata' ->> 'guia_role') = 'admin', false)
$$;

-- Registro de auditoria (sem senhas, tokens ou dados pessoais desnecessários).
create or replace function authz.write_audit(p_action text, p_entity_type text, p_entity_id text,
  p_details jsonb default '{}'::jsonb, p_city uuid default null)
returns void language sql volatile security definer set search_path = '' as $$
  insert into public.audit_logs (actor_id, actor_role, action, entity_type, entity_id, city_id, details)
  values (auth.uid(), coalesce(auth.jwt() ->> 'role', current_user), left(p_action, 80), left(p_entity_type, 60),
          left(p_entity_id, 120), p_city, coalesce(p_details, '{}'::jsonb))
$$;

-- Gatilho genérico: registra apenas colunas alteradas e valores de colunas não sensíveis.
create or replace function authz.audit_row()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  safe_columns constant text[] := array['status', 'role_key', 'city_id', 'published', 'featured', 'featured_kind',
    'sponsored', 'relationship', 'active', 'plan', 'target_type', 'request_type', 'require_mfa_for_staff',
    'expires_at', 'bucket', 'object_path'];
  old_j jsonb := case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) else '{}'::jsonb end;
  new_j jsonb := case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) else '{}'::jsonb end;
  changed text[];
  values_j jsonb := '{}'::jsonb;
  col text;
  row_id text := coalesce(new_j ->> 'id', old_j ->> 'id', new_j ->> 'user_id', old_j ->> 'user_id');
begin
  if tg_op = 'UPDATE' then
    select array_agg(k) into changed from jsonb_object_keys(new_j) k
      where k not in ('updated_at') and new_j -> k is distinct from old_j -> k;
    if changed is null then return new; end if;
  else
    select array_agg(k) into changed from jsonb_object_keys(case when tg_op = 'INSERT' then new_j else old_j end) k;
  end if;
  foreach col in array coalesce(changed, '{}') loop
    if col = any (safe_columns) then
      values_j := values_j || jsonb_build_object(col, jsonb_build_object(
        'old', case when tg_op = 'INSERT' then null else old_j -> col end,
        'new', case when tg_op = 'DELETE' then null else new_j -> col end));
    end if;
  end loop;
  perform authz.write_audit(tg_table_name || '.' || lower(tg_op), tg_table_name, row_id,
    jsonb_build_object('changed', to_jsonb(coalesce(changed, '{}')), 'values', values_j),
    nullif(coalesce(new_j ->> 'city_id', old_j ->> 'city_id'), '')::uuid);
  return coalesce(new, old);
end $$;

-- Publicação, despublicação e destaques no conteúdo público.
create or replace function authz.audit_publication()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  old_j jsonb := to_jsonb(old);
  new_j jsonb := to_jsonb(new);
  diff jsonb := '{}'::jsonb;
  col text;
begin
  foreach col in array array['published', 'featured', 'featured_kind', 'sponsored', 'relationship'] loop
    if new_j ? col and new_j -> col is distinct from old_j -> col then
      diff := diff || jsonb_build_object(col, jsonb_build_object('old', old_j -> col, 'new', new_j -> col));
    end if;
  end loop;
  if diff <> '{}'::jsonb then
    perform authz.write_audit(tg_table_name || '.publication', tg_table_name, new_j ->> 'slug',
      jsonb_build_object('values', diff), nullif(new_j ->> 'city_id', '')::uuid);
  end if;
  return new;
end $$;

-- Editores criam e editam conteúdo, mas publicar exige content.publish.
create or replace function authz.enforce_content_publish()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then return new; end if;  -- migrations, serviço e SQL do proprietário
  if (tg_op = 'INSERT' and new.published) or (tg_op = 'UPDATE' and new.published is distinct from old.published) then
    if not (authz.has_permission('content.publish') or authz.is_legacy_admin()) then
      raise exception 'Sem permissão para publicar ou despublicar conteúdo' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;

-- Perfil criado automaticamente para cada nova conta.
create or replace function authz.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.user_profiles (user_id) values (new.id) on conflict do nothing;
  perform authz.write_audit('auth.user_created', 'auth.users', new.id::text,
    jsonb_build_object('invited', new.invited_at is not null));
  return new;
end $$;

create or replace function authz.touch_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- Gatilhos
do $$
declare t text;
begin
  -- updated_at
  foreach t in array array['user_profiles', 'user_roles', 'professional_memberships', 'organization_memberships',
    'advertiser_memberships', 'user_invitations', 'profile_update_requests', 'privacy_requests', 'security_settings', 'advertisers'] loop
    if not exists (select 1 from pg_trigger where tgname = 'touch_updated_at' and tgrelid = ('public.' || t)::regclass) then
      execute format('create trigger touch_updated_at before update on public.%I for each row execute function authz.touch_updated_at()', t);
    end if;
  end loop;
  -- auditoria de linhas administrativas
  foreach t in array array['user_roles', 'professional_memberships', 'organization_memberships', 'advertiser_memberships',
    'user_invitations', 'profile_update_requests', 'privacy_requests', 'security_settings', 'advertisers', 'media_assets'] loop
    if not exists (select 1 from pg_trigger where tgname = 'audit_row' and tgrelid = ('public.' || t)::regclass) then
      execute format('create trigger audit_row after insert or update or delete on public.%I for each row execute function authz.audit_row()', t);
    end if;
  end loop;
  -- mudança de status do perfil (suspensão/anonimização)
  if not exists (select 1 from pg_trigger where tgname = 'audit_row' and tgrelid = 'public.user_profiles'::regclass) then
    create trigger audit_row after update of status on public.user_profiles for each row execute function authz.audit_row();
  end if;
  -- publicação e destaques
  foreach t in array array['professionals', 'organizations', 'articles', 'podcasts', 'magazines', 'specialties', 'cities'] loop
    if not exists (select 1 from pg_trigger where tgname = 'audit_publication' and tgrelid = ('public.' || t)::regclass) then
      execute format('create trigger audit_publication after update on public.%I for each row execute function authz.audit_publication()', t);
    end if;
  end loop;
  -- publicação de conteúdo editorial exige content.publish
  foreach t in array array['articles', 'podcasts', 'magazines'] loop
    if not exists (select 1 from pg_trigger where tgname = 'enforce_content_publish' and tgrelid = ('public.' || t)::regclass) then
      execute format('create trigger enforce_content_publish before insert or update on public.%I for each row execute function authz.enforce_content_publish()', t);
    end if;
  end loop;
  -- novo usuário
  if not exists (select 1 from pg_trigger where tgname = 'guia_on_auth_user_created' and tgrelid = 'auth.users'::regclass) then
    create trigger guia_on_auth_user_created after insert on auth.users for each row execute function authz.handle_new_user();
  end if;
end $$;

-- Funções do authz: execução apenas por quem precisa.
revoke all on all functions in schema authz from public;
grant execute on function authz.is_active_user(uuid), authz.mfa_ok(), authz.has_permission(text, uuid),
  authz.is_professional_member(uuid), authz.is_organization_member(uuid), authz.is_advertiser_member(uuid),
  authz.is_legacy_admin() to anon, authenticated;
grant execute on function authz.user_has_permission(uuid, text, uuid), authz.user_has_role(uuid, text),
  authz.user_max_rank(uuid) to service_role;

-- ---------------------------------------------------------------------------
-- 6. RLS das novas tabelas
-- ---------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['roles', 'permissions', 'role_permissions', 'user_profiles', 'user_roles',
    'professional_memberships', 'organization_memberships', 'advertiser_memberships', 'user_invitations',
    'profile_update_requests', 'privacy_requests', 'security_settings', 'audit_logs'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('revoke insert, update, delete, truncate on public.%I from authenticated', t);
  end loop;
end $$;

-- Escritas permitidas diretamente (o resto só por RPC):
grant update (full_name, terms_accepted_at, privacy_policy_version, marketing_consent, marketing_consent_at)
  on public.user_profiles to authenticated;
grant insert on public.profile_update_requests, public.privacy_requests to authenticated;
revoke update, delete, truncate on public.audit_logs from authenticated, service_role;

do $$
begin
  -- catálogo: leitura para contas autenticadas
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='roles' and policyname='authenticated_read') then
    create policy authenticated_read on public.roles for select to authenticated using (true);
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='permissions' and policyname='authenticated_read') then
    create policy authenticated_read on public.permissions for select to authenticated using (true);
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='role_permissions' and policyname='authenticated_read') then
    create policy authenticated_read on public.role_permissions for select to authenticated using (true);
  end if;

  -- perfis
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='user_profiles' and policyname='own_or_staff_read') then
    create policy own_or_staff_read on public.user_profiles for select to authenticated
      using (user_id = (select auth.uid()) or (select authz.has_permission('users.read')));
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='user_profiles' and policyname='own_update') then
    create policy own_update on public.user_profiles for update to authenticated
      using (user_id = (select auth.uid()) and (select authz.is_active_user(auth.uid())))
      with check (user_id = (select auth.uid()));
  end if;

  -- papéis e vínculos: leitura própria ou de quem administra usuários
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='user_roles' and policyname='own_or_staff_read') then
    create policy own_or_staff_read on public.user_roles for select to authenticated
      using (user_id = (select auth.uid()) or (select authz.has_permission('users.read')));
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='professional_memberships' and policyname='own_or_staff_read') then
    create policy own_or_staff_read on public.professional_memberships for select to authenticated
      using (user_id = (select auth.uid()) or (select authz.has_permission('users.read')));
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='organization_memberships' and policyname='own_or_staff_read') then
    create policy own_or_staff_read on public.organization_memberships for select to authenticated
      using (user_id = (select auth.uid()) or (select authz.has_permission('users.read')));
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='advertiser_memberships' and policyname='own_or_staff_read') then
    create policy own_or_staff_read on public.advertiser_memberships for select to authenticated
      using (user_id = (select auth.uid()) or (select authz.has_permission('users.read'))
             or (select authz.has_permission('commercial.manage')));
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='user_invitations' and policyname='staff_read') then
    create policy staff_read on public.user_invitations for select to authenticated
      using ((select authz.has_permission('users.read')));
  end if;

  -- solicitações de atualização: criar somente para cadastro vinculado
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='profile_update_requests' and policyname='own_insert') then
    create policy own_insert on public.profile_update_requests for insert to authenticated
      with check (
        requester_id = (select auth.uid()) and status = 'pending' and reviewed_by is null and reviewed_at is null
        and (select authz.has_permission('requests.create'))
        and ((target_type = 'professional' and authz.is_professional_member(target_id))
          or (target_type = 'organization' and authz.is_organization_member(target_id))
          or (target_type = 'advertiser' and authz.is_advertiser_member(target_id))));
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='profile_update_requests' and policyname='own_or_reviewer_read') then
    create policy own_or_reviewer_read on public.profile_update_requests for select to authenticated
      using (requester_id = (select auth.uid()) or (select authz.has_permission('requests.review')));
  end if;

  -- LGPD
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='privacy_requests' and policyname='own_insert') then
    create policy own_insert on public.privacy_requests for insert to authenticated
      with check (requester_id = (select auth.uid()) and status = 'pending' and handled_by is null
                  and (select authz.is_active_user(auth.uid())));
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='privacy_requests' and policyname='own_or_reviewer_read') then
    create policy own_or_reviewer_read on public.privacy_requests for select to authenticated
      using (requester_id = (select auth.uid()) or (select authz.has_permission('privacy.review')));
  end if;

  -- segurança e auditoria
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='security_settings' and policyname='staff_read') then
    create policy staff_read on public.security_settings for select to authenticated
      using ((select authz.has_permission('users.read')) or (select authz.has_permission('security.settings')));
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='audit_logs' and policyname='auditor_read') then
    create policy auditor_read on public.audit_logs for select to authenticated
      using ((select authz.has_permission('audit.read')));
  end if;
end $$;

comment on schema authz is 'Etapa 8: funções de autorização (RBAC) usadas pelas políticas RLS. Privado.';
comment on table public.user_roles is 'Papéis por conta. Escrita somente por RPC (admin_grant_role/admin_revoke_role) ou serviço.';
comment on table public.audit_logs is 'Auditoria imutável: inserção somente por funções privilegiadas; leitura com audit.read.';
