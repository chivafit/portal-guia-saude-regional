-- Voltar a interface anterior primeiro. Preserve a trilha financeira e a referência única.
begin;
-- Desativa alertas novos. Conserva as evidências e a unicidade bancária já registrada.
create or replace function authz.guard_payment_duplicate() returns trigger
language plpgsql security invoker set search_path=''
as $$
begin
  if tg_op='UPDATE' then
    if old.duplicate_confirmed_at is not null and
      (new.duplicate_justification,new.duplicate_confirmed_by,new.duplicate_confirmed_at)
      is distinct from (old.duplicate_justification,old.duplicate_confirmed_by,old.duplicate_confirmed_at) then
      raise insufficient_privilege using message='A confirmação já registrada é imutável.';
    end if;
    if old.bank_reference_id is not null and
      (new.bank_reference_scope,new.bank_reference_id) is distinct from (old.bank_reference_scope,old.bank_reference_id) then
      raise insufficient_privilege using message='A referência bancária confirmada é imutável.';
    end if;
    if old.duplicate_confirmed_at is not null then return new; end if;
  end if;
  new.duplicate_justification := null;
  new.duplicate_confirmed_by := null;
  new.duplicate_confirmed_at := null;
  return new;
end;
$$;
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
  insert into public.commercial_payments (id, contract_id, due_date, amount, status, paid_at, method, reference, notes)
  values (p_id, incoming.contract_id, incoming.due_date, incoming.amount, incoming.status, incoming.paid_at, incoming.method, incoming.reference, incoming.notes)
  on conflict (id) do nothing;

  select * into strict saved from public.commercial_payments where id = p_id;
  if (saved.contract_id, saved.due_date, saved.amount, saved.status, saved.paid_at, saved.method, saved.reference, saved.notes)
    is distinct from
     (incoming.contract_id, incoming.due_date, incoming.amount, incoming.status, incoming.paid_at, incoming.method, incoming.reference, incoming.notes) then
    raise unique_violation using message = 'Este lançamento já foi registrado com outros dados. Abra o registro antes de editar.';
  end if;
  return saved.id;
end;
$$;

comment on function authz.guard_payment_duplicate() is 'guia.payment_duplicate_review.20261130113000.paused';

commit;
