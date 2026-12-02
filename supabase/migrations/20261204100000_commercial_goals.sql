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

create table public.crm_commercial_goal_history (
 id bigint generated always as identity primary key,
 goal_id uuid not null references public.crm_commercial_goals(id) on delete restrict,
 action text not null check (action in ('insert','update')),
 changed_at timestamptz not null default now(),
 changed_by uuid references auth.users(id) on delete set null,
 responsible_name text,
 old_target_cents integer,
 new_target_cents integer not null,
 old_indicator text,
 new_indicator text not null
);
create index crm_commercial_goal_history_goal_idx on public.crm_commercial_goal_history(goal_id,changed_at desc);

create function authz.audit_commercial_goal_change() returns trigger
language plpgsql security definer set search_path=''
as $$
begin
 if tg_op='INSERT' then
  insert into public.crm_commercial_goal_history(goal_id,action,changed_by,responsible_name,new_target_cents,new_indicator)
  values(new.id,'insert',auth.uid(),new.responsible_name,new.target_cents,new.indicator);
  new.created_by := auth.uid();
  new.updated_by := auth.uid();
  return new;
 end if;
 insert into public.crm_commercial_goal_history(goal_id,action,changed_by,responsible_name,old_target_cents,new_target_cents,old_indicator,new_indicator)
 values(new.id,'update',auth.uid(),new.responsible_name,old.target_cents,new.target_cents,old.indicator,new.indicator);
 new.updated_at := now();
 new.updated_by := auth.uid();
 return new;
end
$$;
revoke all on function authz.audit_commercial_goal_change() from public,anon,authenticated;
create trigger crm_commercial_goals_audit before insert or update on public.crm_commercial_goals
for each row execute function authz.audit_commercial_goal_change();

alter table public.crm_commercial_goals enable row level security;
alter table public.crm_commercial_goal_history enable row level security;
revoke all on public.crm_commercial_goals,public.crm_commercial_goal_history from public,anon,authenticated;
grant select on public.crm_commercial_goals to authenticated;
grant insert(period_start,scope,responsible_name,indicator,target_cents) on public.crm_commercial_goals to authenticated;
grant update(period_start,scope,responsible_name,indicator,target_cents) on public.crm_commercial_goals to authenticated;
grant select on public.crm_commercial_goal_history to authenticated;
create policy crm_commercial_goals_read on public.crm_commercial_goals for select to authenticated using ((select authz.has_permission('commercial.manage')));
create policy crm_commercial_goals_insert on public.crm_commercial_goals for insert to authenticated with check ((select authz.has_permission('commercial.manage')));
create policy crm_commercial_goals_update on public.crm_commercial_goals for update to authenticated using ((select authz.has_permission('commercial.manage'))) with check ((select authz.has_permission('commercial.manage')));
create policy crm_commercial_goal_history_read on public.crm_commercial_goal_history for select to authenticated using ((select authz.has_permission('commercial.manage')));

insert into public.crm_commercial_goals(period_start,scope,responsible_name,indicator,target_cents)
values ('2027-01-01','collective',null,'mrr',359650),
       ('2027-02-01','collective',null,'mrr',609500),
       ('2027-03-01','collective',null,'mrr',859350)
on conflict (period_start,scope,responsible_name,indicator) do nothing;

commit;
