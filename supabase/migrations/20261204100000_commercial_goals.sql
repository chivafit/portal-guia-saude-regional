begin;

create table public.crm_commercial_goals (
 id uuid primary key default gen_random_uuid(),
 period_start date not null check (extract(day from period_start)=1),
 scope text not null check (scope in ('collective','individual')),
 responsible_name text check (responsible_name is null or char_length(trim(responsible_name)) between 1 and 160),
 indicator text not null check (indicator in ('mrr','arr','received','delinquency','renewal')),
 target_cents integer not null check (target_cents between 0 and 2147483647),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 created_by uuid references auth.users(id) on delete set null,
 updated_by uuid references auth.users(id) on delete set null,
 constraint crm_commercial_goal_scope_owner check ((scope='collective' and responsible_name is null) or (scope='individual' and responsible_name is not null)),
 constraint crm_commercial_goal_unique unique nulls not distinct (period_start,scope,responsible_name,indicator)
);
create index crm_commercial_goals_period_idx on public.crm_commercial_goals(period_start desc);

insert into public.crm_commercial_goals(period_start,scope,responsible_name,indicator,target_cents)
values ('2027-01-01','collective',null,'mrr',359650),
       ('2027-02-01','collective',null,'mrr',609500),
       ('2027-03-01','collective',null,'mrr',859350)
on conflict (period_start,scope,responsible_name,indicator) do nothing;

commit;
