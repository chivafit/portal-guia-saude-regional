-- Etapa 9 — Módulo comercial e financeiro (controle interno, sem cobrança automática).
-- Nenhum plano, preço, contrato, pagamento ou anunciante é criado por esta migration:
-- os valores são cadastrados pela equipe no painel. Nenhum profissional recebe plano.

-- ---------------------------------------------------------------------------
-- 1. Planos: público, preços mensal/anual e situação
-- ---------------------------------------------------------------------------
alter table public.commercial_plans
  add column if not exists audience text not null default 'professional',
  add column if not exists price_monthly numeric(10,2),
  add column if not exists price_yearly numeric(10,2),
  add column if not exists currency text not null default 'BRL',
  add column if not exists status text not null default 'draft',
  add column if not exists sort_order integer;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'commercial_plans_audience_check') then
    alter table public.commercial_plans add constraint commercial_plans_audience_check check (audience in ('professional', 'organization', 'any'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'commercial_plans_status_check') then
    alter table public.commercial_plans add constraint commercial_plans_status_check check (status in ('draft', 'active', 'archived'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'commercial_plans_price_check') then
    alter table public.commercial_plans add constraint commercial_plans_price_check check (
      (price_monthly is null or price_monthly >= 0) and (price_yearly is null or price_yearly >= 0) and currency = 'BRL');
  end if;
end $$;
-- `active` (legado) acompanha a situação.
create or replace function authz.plan_status_sync()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.status is not distinct from old.status and new.active is distinct from old.active then
    new.status := case when new.active then 'active' else 'archived' end;
  end if;
  new.active := (new.status = 'active');
  return new;
end $$;
drop trigger if exists plan_status_sync on public.commercial_plans;
create trigger plan_status_sync before insert or update on public.commercial_plans for each row execute function authz.plan_status_sync();
update public.commercial_plans set status = case when active then 'active' else 'archived' end where status = 'draft' and active;

create table if not exists public.plan_benefits (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.commercial_plans(id) on delete cascade,
  label text not null check (char_length(label) between 2 and 160),
  description text check (char_length(description) <= 1000),
  quantity integer check (quantity is null or quantity >= 0),
  sort_order integer,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid
);
create index if not exists plan_benefits_plan_idx on public.plan_benefits (plan_id);

-- ---------------------------------------------------------------------------
-- 2. Promoções, campanhas e condições de parceiros fundadores
-- ---------------------------------------------------------------------------
create table if not exists public.commercial_promotions (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 120),
  kind text not null default 'discount' check (kind in ('discount', 'campaign', 'founder')),
  discount_type text check (discount_type in ('percent', 'amount')),
  discount_value numeric(10,2) check (discount_value is null or discount_value >= 0),
  plan_id uuid references public.commercial_plans(id) on delete set null,
  starts_on date,
  ends_on date,
  max_redemptions integer check (max_redemptions is null or max_redemptions > 0),
  conditions text check (char_length(conditions) <= 3000),
  status text not null default 'draft' check (status in ('draft', 'active', 'archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid,
  constraint commercial_promotions_period_check check (ends_on is null or starts_on is null or ends_on >= starts_on),
  constraint commercial_promotions_percent_check check (discount_type is distinct from 'percent' or discount_value <= 100)
);
create index if not exists commercial_promotions_plan_idx on public.commercial_promotions (plan_id);

-- ---------------------------------------------------------------------------
-- 3. Contratos (vigência, valor acordado, renovação) e pagamentos manuais
-- ---------------------------------------------------------------------------
create table if not exists public.commercial_contracts (
  id uuid primary key default gen_random_uuid(),
  advertiser_id uuid not null references public.advertisers(id) on delete restrict,
  plan_id uuid references public.commercial_plans(id) on delete set null,
  promotion_id uuid references public.commercial_promotions(id) on delete set null,
  professional_id uuid references public.professionals(id) on delete set null,
  organization_id uuid references public.organizations(id) on delete set null,
  billing_cycle text not null default 'monthly' check (billing_cycle in ('monthly', 'yearly', 'one_time')),
  amount numeric(10,2) not null check (amount >= 0),
  starts_on date not null,
  ends_on date,
  auto_renew boolean not null default false,
  status text not null default 'draft' check (status in ('draft', 'active', 'suspended', 'cancelled', 'ended')),
  renewed_from uuid references public.commercial_contracts(id) on delete set null,
  notes text check (char_length(notes) <= 5000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid,
  constraint commercial_contracts_period_check check (ends_on is null or ends_on >= starts_on)
);
create index if not exists commercial_contracts_advertiser_idx on public.commercial_contracts (advertiser_id);
create index if not exists commercial_contracts_plan_idx on public.commercial_contracts (plan_id);
create index if not exists commercial_contracts_promotion_idx on public.commercial_contracts (promotion_id);
create index if not exists commercial_contracts_professional_idx on public.commercial_contracts (professional_id);
create index if not exists commercial_contracts_organization_idx on public.commercial_contracts (organization_id);
create index if not exists commercial_contracts_renewed_idx on public.commercial_contracts (renewed_from);

create table if not exists public.commercial_payments (
  id uuid primary key default gen_random_uuid(),
  contract_id uuid not null references public.commercial_contracts(id) on delete restrict,
  due_date date not null,
  amount numeric(10,2) not null check (amount >= 0),
  status text not null default 'pending' check (status in ('pending', 'paid', 'cancelled', 'refunded')),
  paid_at date,
  method text check (method in ('pix', 'boleto', 'cartao', 'transferencia', 'dinheiro', 'outro')),
  reference text check (char_length(reference) <= 200),
  notes text check (char_length(notes) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid,
  constraint commercial_payments_paid_check check (status <> 'paid' or paid_at is not null)
);
create index if not exists commercial_payments_contract_idx on public.commercial_payments (contract_id);
create index if not exists commercial_payments_due_idx on public.commercial_payments (status, due_date);

-- ---------------------------------------------------------------------------
-- 4. Espaços publicitários (inventário) e reservas com controle de quantidade
-- ---------------------------------------------------------------------------
create table if not exists public.ad_inventory (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 120),
  channel text not null check (channel in ('portal_banner', 'portal_highlight', 'sponsored_content', 'magazine', 'podcast', 'instagram', 'one_off')),
  description text check (char_length(description) <= 2000),
  capacity integer not null default 1 check (capacity > 0),
  unit text not null default 'espaço' check (char_length(unit) <= 40),
  reference_price numeric(10,2) check (reference_price is null or reference_price >= 0),
  status text not null default 'draft' check (status in ('draft', 'active', 'archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid
);

create table if not exists public.ad_bookings (
  id uuid primary key default gen_random_uuid(),
  inventory_id uuid not null references public.ad_inventory(id) on delete restrict,
  advertiser_id uuid not null references public.advertisers(id) on delete restrict,
  contract_id uuid references public.commercial_contracts(id) on delete set null,
  starts_on date not null,
  ends_on date not null,
  quantity integer not null default 1 check (quantity > 0),
  status text not null default 'reserved' check (status in ('reserved', 'active', 'finished', 'cancelled')),
  creative_url text check (creative_url is null or creative_url ~* '^https://'),
  link_url text check (link_url is null or link_url ~* '^https?://'),
  notes text check (char_length(notes) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid,
  constraint ad_bookings_period_check check (ends_on >= starts_on)
);
create index if not exists ad_bookings_inventory_idx on public.ad_bookings (inventory_id, starts_on, ends_on);
create index if not exists ad_bookings_advertiser_idx on public.ad_bookings (advertiser_id);
create index if not exists ad_bookings_contract_idx on public.ad_bookings (contract_id);

-- Impede vender mais espaços do que existem no mesmo período (serializado por espaço).
create or replace function authz.ad_capacity_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  cap integer;
  used integer;
begin
  if new.status in ('cancelled', 'finished') then return new; end if;
  select capacity into cap from public.ad_inventory where id = new.inventory_id for update;
  select coalesce(max(day_total), 0) into used from (
    select d::date as day, sum(b.quantity) as day_total
    from generate_series(new.starts_on, new.ends_on, interval '1 day') d
    join public.ad_bookings b on b.inventory_id = new.inventory_id and b.id <> new.id
      and b.status in ('reserved', 'active') and d::date between b.starts_on and b.ends_on
    group by d::date) s;
  if used + new.quantity > cap then
    raise exception 'Sem espaço disponível: % de % já reservados no período', used, cap using errcode = '23514';
  end if;
  return new;
end $$;
drop trigger if exists ad_capacity_guard on public.ad_bookings;
create trigger ad_capacity_guard before insert or update on public.ad_bookings for each row execute function authz.ad_capacity_guard();

-- ---------------------------------------------------------------------------
-- 5. Autoria, auditoria e RLS (somente equipe comercial; leitura de indicadores)
-- ---------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['plan_benefits', 'commercial_promotions', 'commercial_contracts', 'commercial_payments', 'ad_inventory', 'ad_bookings'] loop
    execute format('drop trigger if exists touch_row on public.%I', t);
    execute format('create trigger touch_row before update on public.%I for each row execute function authz.touch_row()', t);
    if not exists (select 1 from pg_trigger where tgname = 'audit_row' and tgrelid = ('public.' || t)::regclass) then
      execute format('create trigger audit_row after insert or update or delete on public.%I for each row execute function authz.audit_row()', t);
    end if;
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('drop policy if exists rbac_manage on public.%I', t);
    execute format('create policy rbac_manage on public.%I for all to authenticated
      using ((select authz.has_permission(''commercial.manage''))) with check ((select authz.has_permission(''commercial.manage'')))', t);
    execute format('drop policy if exists rbac_metrics_read on public.%I', t);
    execute format('create policy rbac_metrics_read on public.%I for select to authenticated
      using ((select authz.has_permission(''commercial.read_metrics'')))', t);
  end loop;
end $$;
-- Pagamentos não são excluídos: cancela-se ou estorna-se (histórico financeiro íntegro).
revoke delete on public.commercial_payments, public.commercial_contracts from authenticated;

-- ---------------------------------------------------------------------------
-- 6. Resumo financeiro (MRR/ARR a partir de contratos reais; nada estimado)
-- ---------------------------------------------------------------------------
create or replace function authz.admin_finance_summary()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  today date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  if not (authz.has_permission('commercial.manage') or authz.has_permission('commercial.read_metrics')) then
    raise exception 'Sem permissão para consultar o financeiro' using errcode = '42501';
  end if;
  return (
    with active_contracts as (
      select c.*, case c.billing_cycle when 'monthly' then c.amount when 'yearly' then round(c.amount / 12, 2) else 0 end as monthly_value
      from public.commercial_contracts c
      where c.status = 'active' and c.starts_on <= today and (c.ends_on is null or c.ends_on >= today)
    ), overdue as (
      select p.*, c.advertiser_id from public.commercial_payments p join public.commercial_contracts c on c.id = p.contract_id
      where p.status = 'pending' and p.due_date < today
    )
    select jsonb_build_object(
      'today', today,
      'mrr', coalesce((select sum(monthly_value) from active_contracts), 0),
      'arr', coalesce((select sum(monthly_value) from active_contracts), 0) * 12,
      'active_contracts', (select count(*) from active_contracts),
      'one_time_this_month', coalesce((select sum(amount) from public.commercial_contracts
          where billing_cycle = 'one_time' and status in ('active', 'ended') and date_trunc('month', starts_on) = date_trunc('month', today)), 0),
      'received_this_month', coalesce((select sum(amount) from public.commercial_payments
          where status = 'paid' and date_trunc('month', paid_at) = date_trunc('month', today)), 0),
      'received_this_year', coalesce((select sum(amount) from public.commercial_payments
          where status = 'paid' and date_trunc('year', paid_at) = date_trunc('year', today)), 0),
      'overdue_total', coalesce((select sum(amount) from overdue), 0),
      'overdue', coalesce((select jsonb_agg(jsonb_build_object('id', o.id, 'contract_id', o.contract_id, 'advertiser', a.name,
          'due_date', o.due_date, 'amount', o.amount, 'days', today - o.due_date) order by o.due_date) from overdue o
          join public.advertisers a on a.id = o.advertiser_id), '[]'::jsonb),
      'renewals', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'advertiser', a.name, 'ends_on', c.ends_on,
          'auto_renew', c.auto_renew, 'amount', c.amount, 'billing_cycle', c.billing_cycle) order by c.ends_on)
          from public.commercial_contracts c join public.advertisers a on a.id = c.advertiser_id
          where c.status = 'active' and c.ends_on between today - 30 and today + 60), '[]'::jsonb),
      'by_plan', coalesce((select jsonb_agg(jsonb_build_object('plan', coalesce(p.name, 'Sem plano'), 'contracts', s.n, 'mrr', s.mrr) order by s.mrr desc)
          from (select plan_id, count(*) n, sum(monthly_value) mrr from active_contracts group by plan_id) s
          left join public.commercial_plans p on p.id = s.plan_id), '[]'::jsonb),
      'recent_payments', coalesce((select jsonb_agg(x order by x ->> 'date' desc) from (
          select jsonb_build_object('id', p.id, 'advertiser', a.name, 'amount', p.amount, 'status', p.status,
                   'date', coalesce(p.paid_at, p.due_date), 'method', p.method, 'contract_id', p.contract_id) x
          from public.commercial_payments p join public.commercial_contracts c on c.id = p.contract_id
          join public.advertisers a on a.id = c.advertiser_id
          order by coalesce(p.paid_at, p.due_date) desc limit 20) r), '[]'::jsonb),
      'inventory', coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'name', i.name, 'channel', i.channel, 'capacity', i.capacity,
          'in_use_today', coalesce((select sum(b.quantity) from public.ad_bookings b where b.inventory_id = i.id
              and b.status in ('reserved', 'active') and today between b.starts_on and b.ends_on), 0)) order by i.channel, i.name)
          from public.ad_inventory i where i.status = 'active'), '[]'::jsonb))
  );
end $$;

revoke all on function authz.admin_finance_summary(), authz.ad_capacity_guard(), authz.plan_status_sync() from public, anon;
grant execute on function authz.admin_finance_summary() to authenticated;
revoke all on function authz.ad_capacity_guard(), authz.plan_status_sync() from authenticated;
create or replace function public.admin_finance_summary() returns jsonb
language sql stable security invoker set search_path = '' as $$ select authz.admin_finance_summary() $$;
revoke all on function public.admin_finance_summary() from public, anon;
grant execute on function public.admin_finance_summary() to authenticated;

-- O histórico de um registro financeiro segue a permissão comercial.
create or replace function authz.admin_entity_history(p_table text, p_id text, p_slug text default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  perm text := case
    when p_table in ('professionals', 'organizations', 'specialties', 'insurance_plans', 'cities', 'pharmacy_shifts',
                     'professional_specialties', 'professional_insurance', 'organization_insurance', 'organization_professionals') then 'directory.read_private'
    when p_table in ('articles', 'magazines', 'podcasts', 'health_events') then 'content.manage'
    when p_table in ('advertisers', 'commercial_plans', 'advertiser_professionals', 'advertiser_organizations', 'plan_benefits',
                     'commercial_promotions', 'commercial_contracts', 'commercial_payments', 'ad_inventory', 'ad_bookings') then 'commercial.manage'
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

-- Valores financeiros entram na auditoria (sem dados pessoais) e, em exclusões de
-- tabelas de vínculo, o identificador composto vem da linha antiga.
create or replace function authz.audit_row()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  safe_columns constant text[] := array['status', 'role_key', 'city_id', 'published', 'featured', 'featured_kind',
    'sponsored', 'relationship', 'active', 'plan', 'target_type', 'request_type', 'require_mfa_for_staff',
    'expires_at', 'bucket', 'object_path', 'editorial_status', 'slug', 'plan_id', 'starts_on', 'ends_on',
    'amount', 'price_monthly', 'price_yearly', 'billing_cycle', 'due_date', 'paid_at', 'discount_value', 'capacity', 'quantity', 'auto_renew'];
  old_j jsonb := case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) else '{}'::jsonb end;
  new_j jsonb := case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) else '{}'::jsonb end;
  changed text[];
  values_j jsonb := '{}'::jsonb;
  col text;
  -- Em DELETE new_j é '{}' (não NULL): o identificador composto vem da linha antiga.
  cur_j jsonb := case when tg_op = 'DELETE' then old_j else new_j end;
  row_id text := coalesce(new_j ->> 'id', old_j ->> 'id', new_j ->> 'user_id', old_j ->> 'user_id',
    concat_ws(':', cur_j ->> 'advertiser_id', cur_j ->> 'organization_id',
      cur_j ->> 'professional_id', cur_j ->> 'specialty_id', cur_j ->> 'insurance_id'));
begin
  if tg_op = 'UPDATE' then
    select array_agg(k) into changed from jsonb_object_keys(new_j) k
      where k not in ('updated_at', 'updated_by') and new_j -> k is distinct from old_j -> k;
    if changed is null then return new; end if;
  else
    select array_agg(k) into changed from jsonb_object_keys(cur_j) k;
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
    nullif(cur_j ->> 'city_id', '')::uuid);
  return coalesce(new, old);
end $$;

-- Rótulo legível do contrato (listas de seleção e títulos no painel).
alter table public.commercial_contracts add column if not exists title text;
create or replace function authz.contract_title()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  new.title := concat_ws(' · ', (select a.name from public.advertisers a where a.id = new.advertiser_id),
    (select p.name from public.commercial_plans p where p.id = new.plan_id),
    case new.billing_cycle when 'monthly' then 'Mensal' when 'yearly' then 'Anual' else 'Avulso' end,
    to_char(new.starts_on, 'DD/MM/YYYY'));
  return new;
end $$;
revoke all on function authz.contract_title() from public, anon, authenticated;
drop trigger if exists contract_title on public.commercial_contracts;
create trigger contract_title before insert or update on public.commercial_contracts for each row execute function authz.contract_title();

-- Reduzir a capacidade de um espaço não pode deixar reservas existentes acima do limite.
create or replace function authz.ad_inventory_capacity_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  peak integer;
begin
  if new.capacity >= old.capacity then return new; end if;
  -- Serializa com ad_capacity_guard (que bloqueia a mesma linha do inventário).
  perform 1 from public.ad_inventory where id = new.id for update;
  select coalesce(max(day_total), 0) into peak from (
    select d::date, sum(b.quantity) as day_total
    from public.ad_bookings b
    cross join lateral generate_series(greatest(b.starts_on, current_date), b.ends_on, interval '1 day') d
    where b.inventory_id = new.id and b.status in ('reserved', 'active') and b.ends_on >= current_date
    group by d::date) s;
  if peak > new.capacity then
    raise exception 'Capacidade menor que as reservas existentes: % unidade(s) já reservadas no mesmo período', peak using errcode = '23514';
  end if;
  return new;
end $$;
revoke all on function authz.ad_inventory_capacity_guard() from public, anon, authenticated;
drop trigger if exists ad_inventory_capacity_guard on public.ad_inventory;
create trigger ad_inventory_capacity_guard before update of capacity on public.ad_inventory for each row execute function authz.ad_inventory_capacity_guard();
