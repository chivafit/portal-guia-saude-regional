-- CRM schema for the commercial launch. Apply after the historical commercial migrations.
begin;
-- Chave composta garante integridade mesmo sob concorrência.
alter table public.commercial_contracts add constraint crm_contract_advertiser_unique unique (id,advertiser_id);
create table public.crm_opportunities (
 id uuid primary key default gen_random_uuid(),
 name text not null check (char_length(trim(name)) between 1 and 160),
 contact text check (char_length(contact)<=200),
 stage text not null default 'prospecting' check (stage in ('prospecting','contacted','proposal','negotiation','won','lost')),
 plan_name text check (char_length(plan_name)<=100),
 amount_cents integer check (amount_cents>=0),
 next_action text check (char_length(next_action)<=500),
 follow_up_on date,
 owner_name text check (char_length(owner_name)<=160),
 advertiser_id uuid references public.advertisers(id) on delete restrict,
 contract_id uuid,
 constraint crm_contract_requires_advertiser check (contract_id is null or advertiser_id is not null),
 constraint crm_contract_matches_advertiser foreign key (contract_id,advertiser_id) references public.commercial_contracts(id,advertiser_id) on delete restrict,
 created_by uuid default auth.uid() references auth.users(id) on delete set null,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 updated_by uuid default auth.uid() references auth.users(id) on delete set null
);
-- Carimba apenas alterações operacionais. A ação referencial que limpa
-- a autoria após exclusão de usuário não dispara este gatilho.
create trigger crm_opportunities_touch
before update of name, contact, stage, plan_name, amount_cents, next_action,
  follow_up_on, owner_name, advertiser_id, contract_id
on public.crm_opportunities
for each row execute function authz.touch_row();

create table public.crm_contacts (
 id uuid primary key default gen_random_uuid(),
 opportunity_id uuid not null references public.crm_opportunities(id),
 note text not null check (char_length(trim(note)) between 1 and 2000),
 created_by uuid default auth.uid() references auth.users(id) on delete set null,
 created_at timestamptz not null default now()
);
create index crm_contacts_opportunity_idx on public.crm_contacts(opportunity_id,created_at desc);
alter table public.crm_opportunities enable row level security;
alter table public.crm_contacts enable row level security;
revoke all on public.crm_opportunities, public.crm_contacts from public, anon, authenticated;
grant select on public.crm_opportunities, public.crm_contacts to authenticated;
grant insert(name,contact,stage,plan_name,amount_cents,next_action,follow_up_on,owner_name,advertiser_id,contract_id) on public.crm_opportunities to authenticated;
grant update(name,contact,stage,plan_name,amount_cents,next_action,follow_up_on,owner_name,advertiser_id,contract_id) on public.crm_opportunities to authenticated;
grant insert(opportunity_id,note) on public.crm_contacts to authenticated;
create policy crm_read on public.crm_opportunities for select to authenticated using ((select authz.has_permission('commercial.manage')));
create policy crm_insert on public.crm_opportunities for insert to authenticated with check ((select authz.has_permission('commercial.manage')) and created_by=(select auth.uid()));
create policy crm_update on public.crm_opportunities for update to authenticated using ((select authz.has_permission('commercial.manage'))) with check ((select authz.has_permission('commercial.manage')));
create policy crm_contacts_read on public.crm_contacts for select to authenticated using ((select authz.has_permission('commercial.manage')));
create policy crm_contacts_insert on public.crm_contacts for insert to authenticated with check ((select authz.has_permission('commercial.manage')) and created_by=(select auth.uid()));
create table public.crm_proposals (
 id uuid primary key default gen_random_uuid(),
 opportunity_id uuid not null references public.crm_opportunities(id),
 revision bigint generated always as identity unique,
 customer text not null check (char_length(trim(customer)) between 1 and 160),
 plan text not null check (char_length(trim(plan)) between 1 and 100),
 amount_cents integer not null check (amount_cents>=0),
 billing text not null check (billing in ('Mensal','Anual','Avulso')),
 validity date not null,
 benefits text not null check (char_length(trim(benefits)) between 1 and 4000),
 terms text not null default '' check (char_length(terms)<=2000),
 created_by uuid default auth.uid() references auth.users(id) on delete set null,
 created_at timestamptz not null default now()
);
create index crm_proposals_opportunity_idx on public.crm_proposals(opportunity_id,revision desc);
alter table public.crm_proposals enable row level security;
revoke all on public.crm_proposals from public, anon, authenticated;
grant select on public.crm_proposals to authenticated;
grant insert(opportunity_id,customer,plan,amount_cents,billing,validity,benefits,terms) on public.crm_proposals to authenticated;
create policy crm_proposals_read on public.crm_proposals for select to authenticated using ((select authz.has_permission('commercial.manage')));
create policy crm_proposals_insert on public.crm_proposals for insert to authenticated with check ((select authz.has_permission('commercial.manage')) and created_by=(select auth.uid()) and validity >= (now() at time zone 'America/Sao_Paulo')::date);
create table public.crm_acceptances (
 proposal_id uuid primary key references public.crm_proposals(id),
 accepted_by_name text not null check (char_length(trim(accepted_by_name)) between 1 and 160),
 evidence text not null check (char_length(trim(evidence)) between 1 and 2000),
 recorded_by uuid default auth.uid() references auth.users(id) on delete set null,
 recorded_at timestamptz not null default now()
);
alter table public.crm_acceptances enable row level security;
revoke all on public.crm_acceptances from public, anon, authenticated;
grant select on public.crm_acceptances to authenticated;
grant insert(proposal_id,accepted_by_name,evidence) on public.crm_acceptances to authenticated;
create policy crm_acceptances_read on public.crm_acceptances for select to authenticated using ((select authz.has_permission('commercial.manage')));
create policy crm_acceptances_insert on public.crm_acceptances for insert to authenticated with check (
 (select authz.has_permission('commercial.manage')) and recorded_by=(select auth.uid())
 and exists(select 1 from public.crm_proposals p where p.id=proposal_id and p.validity >= (now() at time zone 'America/Sao_Paulo')::date)
);
commit;
