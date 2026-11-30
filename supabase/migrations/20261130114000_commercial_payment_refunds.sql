begin;

insert into public.permissions(key,description)
values ('finance.manage','Gerenciar escopos bancários e registrar estornos');
insert into public.roles(key,label,description,is_staff,rank)
values ('finance','Financeiro','Acesso aos escopos bancários, estornos e indicadores financeiros.',true,50);
insert into public.role_permissions(role_key,permission_key) values
  ('finance','finance.manage'),('finance','commercial.read_metrics'),('superadmin','finance.manage');

create table public.commercial_bank_scopes (
  code text primary key check (code ~ '^[a-z0-9][a-z0-9_-]{0,99}$'),
  institution text not null check (char_length(btrim(institution)) between 1 and 120),
  receiving_account_label text not null check (char_length(btrim(receiving_account_label)) between 1 and 120),
  unique(institution, receiving_account_label)
);
alter table public.commercial_bank_scopes enable row level security;
revoke all on public.commercial_bank_scopes from public, anon, authenticated;
grant select, insert on public.commercial_bank_scopes to authenticated;
create policy finance_scope_select on public.commercial_bank_scopes for select to authenticated
using ((select authz.has_permission('finance.manage')));
create policy finance_scope_insert on public.commercial_bank_scopes for insert to authenticated
with check ((select authz.has_permission('finance.manage')));
alter table public.commercial_payments add constraint commercial_payments_registered_bank_scope
  foreign key (bank_reference_scope) references public.commercial_bank_scopes(code) not valid;

create table public.commercial_payment_refunds (
  id uuid primary key,
  payment_id uuid not null references public.commercial_payments(id),
  amount numeric(10,2) not null check (amount>0),
  refunded_on date not null,
  reason text not null check (char_length(btrim(reason)) between 8 and 500),
  created_by uuid not null,
  created_at timestamptz not null default now()
);
create index commercial_payment_refunds_payment_idx on public.commercial_payment_refunds(payment_id);
alter table public.commercial_payment_refunds enable row level security;
revoke all on public.commercial_payment_refunds from public, anon, authenticated;
grant select on public.commercial_payment_refunds to authenticated;
create policy finance_refund_select on public.commercial_payment_refunds for select to authenticated
using ((select authz.has_permission('finance.manage')));

create function authz.create_payment_refund(p_id uuid, p_payment_id uuid, p_amount numeric, p_refunded_on date, p_reason text)
returns uuid
language plpgsql security definer set search_path=''
as $$
declare
  actor uuid := auth.uid();
  original public.commercial_payments;
  existing public.commercial_payment_refunds;
  refunded numeric;
begin
  if actor is null or not authz.has_permission('finance.manage') then
    raise insufficient_privilege using message='Sem permissão para registrar estorno.';
  end if;
  if p_id is null or p_amount is null or p_amount<=0 or p_amount<>round(p_amount,2)
    or p_refunded_on is null or char_length(btrim(coalesce(p_reason,''))) not between 8 and 500 then
    raise invalid_parameter_value using message='Informe valor, data e motivo válidos.';
  end if;

  select * into original from public.commercial_payments
  where id=p_payment_id for update;
  if not found or original.status<>'paid' then
    raise check_violation using message='Somente um pagamento recebido pode ser estornado.';
  end if;
  if p_refunded_on<original.paid_at or p_refunded_on>(now() at time zone 'America/Sao_Paulo')::date then
    raise check_violation using message='A data do estorno deve ficar entre a baixa e hoje.';
  end if;

  select * into existing from public.commercial_payment_refunds where id=p_id;
  if found then
    if (existing.payment_id,existing.amount,existing.refunded_on,existing.reason)
      is distinct from (p_payment_id,p_amount,p_refunded_on,btrim(p_reason)) then
      raise unique_violation using message='O identificador já foi usado em outro estorno.';
    end if;
    return p_id;
  end if;
  select coalesce(sum(amount),0) into refunded
  from public.commercial_payment_refunds where payment_id=p_payment_id;
  if refunded+p_amount>original.amount then
    raise check_violation using message='O estorno excede o saldo do pagamento.';
  end if;
  insert into public.commercial_payment_refunds (id,payment_id,amount,refunded_on,reason,created_by)
  values (p_id,p_payment_id,p_amount,p_refunded_on,btrim(p_reason),actor);
  return p_id;
end;
$$;
revoke all on function authz.create_payment_refund(uuid,uuid,numeric,date,text) from public, anon, authenticated;
grant execute on function authz.create_payment_refund(uuid,uuid,numeric,date,text) to authenticated;
create function public.commercial_create_payment_refund(p_id uuid,p_payment_id uuid,p_amount numeric,p_refunded_on date,p_reason text)
returns uuid language sql security invoker set search_path=''
as $$ select authz.create_payment_refund(p_id,p_payment_id,p_amount,p_refunded_on,p_reason) $$;
revoke all on function public.commercial_create_payment_refund(uuid,uuid,numeric,date,text) from public, anon, authenticated;
grant execute on function public.commercial_create_payment_refund(uuid,uuid,numeric,date,text) to authenticated;

create function authz.guard_refunded_payment() returns trigger
language plpgsql security definer set search_path=''
as $$
begin
  if new.status='refunded' and (tg_op='INSERT' or old.status is distinct from new.status) then
    raise check_violation using message='Registre um estorno vinculado ao pagamento original.';
  end if;
  if tg_op='UPDATE' and (new.contract_id,new.amount,new.paid_at,new.status)
     is distinct from (old.contract_id,old.amount,old.paid_at,old.status)
     and exists(select 1 from public.commercial_payment_refunds where payment_id=old.id) then
    raise check_violation using message='Preserve a baixa original que possui estorno.';
  end if;
  return new;
end;
$$;
revoke all on function authz.guard_refunded_payment() from public, anon, authenticated;
create trigger guard_refunded_payment before insert or update on public.commercial_payments
for each row execute function authz.guard_refunded_payment();

alter function authz.admin_finance_summary() rename to admin_finance_summary_gross;
create function authz.admin_finance_summary() returns jsonb
language plpgsql stable security definer set search_path=''
as $$
declare
  gross jsonb := authz.admin_finance_summary_gross();
  today date := (now() at time zone 'America/Sao_Paulo')::date;
  month_refunds numeric;
  year_refunds numeric;
begin
  select
    coalesce(sum(amount) filter (where refunded_on>=date_trunc('month',today)::date),0),
    coalesce(sum(amount),0)
  into month_refunds,year_refunds
  from public.commercial_payment_refunds
  where refunded_on between date_trunc('year',today)::date and today;
  return gross || jsonb_build_object(
    'refunded_this_month',month_refunds,'refunded_this_year',year_refunds,
    'received_this_month',(gross->>'received_this_month')::numeric-month_refunds,
    'received_this_year',(gross->>'received_this_year')::numeric-year_refunds
  );
end;
$$;
revoke all on function authz.admin_finance_summary() from public, anon, authenticated;
grant execute on function authz.admin_finance_summary() to authenticated;
create or replace function public.admin_finance_summary() returns jsonb
language sql stable security invoker set search_path=''
as $$ select authz.admin_finance_summary() $$;


-- Read attribution and justification through a checked finance-only projection.
revoke select on public.commercial_payments from authenticated;
grant select (id,contract_id,due_date,amount,status,paid_at,method,reference,notes,
  created_at,updated_at,updated_by,bank_reference_scope,bank_reference_id)
on public.commercial_payments to authenticated;

create view public.finance_payment_duplicate_reviews with (security_barrier=true) as
select id as payment_id,duplicate_justification,duplicate_confirmed_by,duplicate_confirmed_at
from public.commercial_payments
where duplicate_confirmed_at is not null and (select authz.has_permission('finance.manage'));
revoke all on public.finance_payment_duplicate_reviews from public, anon, authenticated;
grant select on public.finance_payment_duplicate_reviews to authenticated;

create or replace function authz.guard_payment_duplicate() returns trigger
language plpgsql security invoker set search_path=''
as $$
declare
  is_possible_duplicate boolean;
begin
  new.bank_reference_scope := nullif(btrim(new.bank_reference_scope), '');
  new.bank_reference_id := nullif(btrim(new.bank_reference_id), '');
  new.duplicate_justification := nullif(btrim(new.duplicate_justification), '');

  if tg_op='UPDATE' then
    if old.duplicate_confirmed_at is null then
      new.duplicate_confirmed_by := null;
      new.duplicate_confirmed_at := null;
    end if;
    if old.duplicate_confirmed_at is not null and
      (new.duplicate_justification, new.duplicate_confirmed_by, new.duplicate_confirmed_at)
      is distinct from (old.duplicate_justification, old.duplicate_confirmed_by, old.duplicate_confirmed_at) then
      raise insufficient_privilege using message='A confirmação de duplicidade já registrada é imutável.';
    end if;
    if old.bank_reference_id is not null and
      (new.bank_reference_scope, new.bank_reference_id) is distinct from (old.bank_reference_scope, old.bank_reference_id) then
      raise insufficient_privilege using message='A referência bancária confirmada é imutável.';
    end if;
    if (new.contract_id,new.amount,new.paid_at,new.status,new.bank_reference_scope,new.bank_reference_id)
       is not distinct from (old.contract_id,old.amount,old.paid_at,old.status,old.bank_reference_scope,old.bank_reference_id)
       and new.duplicate_justification is not distinct from old.duplicate_justification then
      return new;
    end if;
  end if;

  if tg_op='INSERT' then
    new.duplicate_confirmed_by := null;
    new.duplicate_confirmed_at := null;
    perform pg_advisory_xact_lock(hashtextextended(new.id::text, 1130));
    -- A reexecução já registrada será comparada pela RPC idempotente.
    if exists(select 1 from public.commercial_payments p where p.id=new.id) then return new; end if;
  end if;

  if new.status='paid' and new.bank_reference_id is null and new.paid_at is not null then
    perform pg_advisory_xact_lock(hashtextextended(new.contract_id::text, 1131));
    select exists (
      select 1 from public.commercial_payments p
      where p.status='paid' and p.contract_id=new.contract_id and p.amount=new.amount
        and p.paid_at=new.paid_at and p.id<>new.id
    ) into is_possible_duplicate;
  end if;

  if is_possible_duplicate then
    if new.duplicate_justification is null or char_length(new.duplicate_justification) not between 8 and 500 then
      raise check_violation using message='Possível baixa duplicada. Confira o contrato, o valor e a data do pagamento. Se for legítima, registre uma justificativa.';
    end if;
    if auth.uid() is null or not authz.has_permission('finance.manage') then raise insufficient_privilege using message='A justificativa exige permissão do financeiro.'; end if;
    if new.duplicate_confirmed_at is null then
      new.duplicate_confirmed_by := auth.uid();
      new.duplicate_confirmed_at := now();
    end if;
  elsif tg_op='INSERT' or old.duplicate_confirmed_at is null then
    new.duplicate_confirmed_by := null;
    new.duplicate_confirmed_at := null;
    new.duplicate_justification := null;
  end if;
  return new;
end;
$$;
create function authz.create_payment_with_review(p_id uuid, p_payment jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  incoming public.commercial_payments;
  saved public.commercial_payments;
begin
  if auth.uid() is null or not authz.has_permission('commercial.manage') then
    raise insufficient_privilege using message = 'Sem permissão para lançar pagamento';
  end if;
  if p_id is null then
    raise invalid_parameter_value using message = 'Identificador do lançamento obrigatório';
  end if;

  incoming := jsonb_populate_record(null::public.commercial_payments, p_payment);
  incoming.status := coalesce(incoming.status, 'pending');
  incoming.bank_reference_scope := nullif(btrim(incoming.bank_reference_scope), '');
  incoming.bank_reference_id := nullif(btrim(incoming.bank_reference_id), '');
  incoming.duplicate_justification := nullif(btrim(incoming.duplicate_justification), '');
  insert into public.commercial_payments (id, contract_id, due_date, amount, status, paid_at, method, reference, notes, bank_reference_scope, bank_reference_id, duplicate_justification)
  values (p_id, incoming.contract_id, incoming.due_date, incoming.amount, incoming.status, incoming.paid_at, incoming.method, incoming.reference, incoming.notes, incoming.bank_reference_scope, incoming.bank_reference_id, incoming.duplicate_justification)
  on conflict (id) do nothing;

  select * into strict saved from public.commercial_payments where id = p_id;
  if (saved.contract_id, saved.due_date, saved.amount, saved.status, saved.paid_at, saved.method, saved.reference, saved.notes, saved.bank_reference_scope, saved.bank_reference_id)
    is distinct from
     (incoming.contract_id, incoming.due_date, incoming.amount, incoming.status, incoming.paid_at, incoming.method, incoming.reference, incoming.notes, incoming.bank_reference_scope, incoming.bank_reference_id)
    or (saved.duplicate_confirmed_at is not null and saved.duplicate_justification is distinct from incoming.duplicate_justification) then
    raise unique_violation using message = 'Este lançamento já foi registrado com outros dados. Abra o registro antes de editar.';
  end if;
  return saved.id;
end;
$$;

revoke all on function authz.create_payment_with_review(uuid,jsonb) from public, anon, authenticated;
grant execute on function authz.create_payment_with_review(uuid,jsonb) to authenticated;
create or replace function public.commercial_create_payment(p_id uuid,p_payment jsonb)
returns uuid language sql security invoker set search_path=''
as $$ select authz.create_payment_with_review(p_id,p_payment) $$;

commit;
