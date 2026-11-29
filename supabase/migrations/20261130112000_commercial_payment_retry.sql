begin;

create function public.commercial_create_payment(p_id uuid, p_payment jsonb)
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

revoke all on function public.commercial_create_payment(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.commercial_create_payment(uuid, jsonb) to authenticated;

commit;
