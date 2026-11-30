begin;

alter table public.commercial_payments
  add column bank_reference_scope text,
  add column bank_reference_id text,
  add column duplicate_justification text,
  add column duplicate_confirmed_by uuid,
  add column duplicate_confirmed_at timestamptz,
  add constraint payment_bank_reference_pair check (
    (bank_reference_scope is null and bank_reference_id is null)
    or (nullif(btrim(bank_reference_scope), '') is not null and char_length(bank_reference_scope) <= 100 and
        nullif(btrim(bank_reference_id), '') is not null and char_length(bank_reference_id) <= 200)
  );

create unique index commercial_payments_bank_reference
  on public.commercial_payments (bank_reference_scope, bank_reference_id)
  where bank_reference_id is not null;

create index commercial_payments_duplicate_lookup
  on public.commercial_payments (contract_id, amount, paid_at) where status='paid';

create function authz.guard_payment_duplicate() returns trigger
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
    if auth.uid() is null then raise insufficient_privilege using message='A justificativa exige um operador autenticado.'; end if;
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
revoke all on function authz.guard_payment_duplicate() from public, anon, authenticated;
create trigger payment_duplicate_review before insert or update on public.commercial_payments
for each row execute function authz.guard_payment_duplicate();

create or replace function public.commercial_create_payment(p_id uuid, p_payment jsonb)
returns uuid
language plpgsql
security invoker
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

comment on function authz.guard_payment_duplicate() is 'guia.payment_duplicate_review.20261130113000.active';

commit;
