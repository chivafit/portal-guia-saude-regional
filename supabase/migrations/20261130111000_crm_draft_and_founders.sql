begin;

alter table public.crm_acceptances add column contract_id uuid unique
  references public.commercial_contracts(id) on delete restrict;

-- The CRM audit records operation, row identifier and author through the
-- existing audit service. Free text, acceptance evidence and contacts stay out.
create function authz.audit_crm_row()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform authz.write_audit(
    tg_table_name || '.' || lower(tg_op), tg_table_name,
    coalesce(to_jsonb(new)->>'id', to_jsonb(new)->>'proposal_id'), '{}'::jsonb, null
  );
  return new;
end $$;
revoke all on function authz.audit_crm_row() from public, anon, authenticated;

create trigger crm_opportunity_audit after insert or update on public.crm_opportunities
 for each row execute function authz.audit_crm_row();
create trigger crm_contact_audit after insert on public.crm_contacts
 for each row execute function authz.audit_crm_row();
create trigger crm_proposal_audit after insert on public.crm_proposals
 for each row execute function authz.audit_crm_row();
create trigger crm_acceptance_audit after insert or update of contract_id on public.crm_acceptances
 for each row execute function authz.audit_crm_row();

-- One issued place per advertiser. The primary key and CHECK provide the hard
-- cap even when two transactions compete. A cancelled contract does not recycle
-- a place automatically.
create table authz.founder_places (
  slot smallint primary key check (slot between 1 and 30),
  advertiser_id uuid not null unique
);
revoke all on authz.founder_places from public, anon, authenticated;

create function authz.reserve_founder_place(p_advertiser uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  candidate integer;
begin
  if exists(select 1 from authz.founder_places where advertiser_id = p_advertiser) then
    return;
  end if;
  for candidate in 1..30 loop
    insert into authz.founder_places(slot, advertiser_id)
    values (candidate, p_advertiser) on conflict do nothing;
    if found or exists(select 1 from authz.founder_places where advertiser_id = p_advertiser) then
      return;
    end if;
  end loop;
  raise exception 'As 30 vagas de Fundadores já foram reservadas' using errcode = '23514';
end $$;
revoke all on function authz.reserve_founder_place(uuid) from public, anon, authenticated;

do $$
declare entry record;
begin
  for entry in select distinct c.advertiser_id from public.commercial_contracts c
    join public.commercial_promotions p on p.id = c.promotion_id
    where p.kind = 'founder' order by c.advertiser_id
  loop
    perform authz.reserve_founder_place(entry.advertiser_id);
  end loop;
end $$;

create function authz.guard_founder_contract()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  promotion_kind text;
begin
  if new.promotion_id is null then return new; end if;
  select kind into promotion_kind from public.commercial_promotions
    where id = new.promotion_id for share;
  if promotion_kind = 'founder' then
    if new.amount <> 69.90 or new.billing_cycle <> 'monthly'
      or new.ends_on is distinct from (new.starts_on + interval '12 months')::date - 1 then
      raise exception 'Fundadores: R$ 69,90 mensais por 12 meses' using errcode = '23514';
    end if;
    perform authz.reserve_founder_place(new.advertiser_id);
  end if;
  return new;
end $$;
revoke all on function authz.guard_founder_contract() from public, anon, authenticated;
create trigger crm_founder_contract before insert or update of promotion_id, advertiser_id, amount, billing_cycle, starts_on, ends_on
 on public.commercial_contracts for each row execute function authz.guard_founder_contract();

create function authz.guard_founder_promotion()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.kind is distinct from old.kind and 'founder' in (old.kind, new.kind)
    and exists(select 1 from public.commercial_contracts where promotion_id = old.id) then
    raise exception 'O tipo Fundadores não pode ser alterado em promoção já vinculada' using errcode = '23514';
  end if;
  return new;
end $$;
revoke all on function authz.guard_founder_promotion() from public, anon, authenticated;
create trigger crm_founder_promotion before update of kind
 on public.commercial_promotions for each row execute function authz.guard_founder_promotion();

create function public.crm_create_contract_draft(p_proposal uuid, p_starts_on date, p_promotion uuid default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  acceptance public.crm_acceptances%rowtype;
  proposal public.crm_proposals%rowtype;
  opportunity public.crm_opportunities%rowtype;
  contract uuid;
  selected_plan uuid;
  promotion_kind text;
begin
  if auth.uid() is null or not authz.has_permission('commercial.manage') then
    raise exception 'Sem permissão comercial' using errcode = '42501';
  end if;
  select * into acceptance from public.crm_acceptances where proposal_id = p_proposal for update;
  if not found then raise exception 'Aceite obrigatório' using errcode = '23514'; end if;
  if acceptance.contract_id is not null then return acceptance.contract_id; end if;
  if p_starts_on is null then raise exception 'Data inicial obrigatória' using errcode = '23514'; end if;
  select * into strict proposal from public.crm_proposals where id = p_proposal;
  select * into strict opportunity from public.crm_opportunities where id = proposal.opportunity_id for update;
  if opportunity.advertiser_id is null or opportunity.contract_id is not null then
    raise exception 'Vincule um anunciante a uma oportunidade sem contrato' using errcode = '23514';
  end if;
  if p_promotion is not null then
    select kind into promotion_kind from public.commercial_promotions
      where id = p_promotion and status = 'active'
        and (starts_on is null or starts_on <= p_starts_on)
        and (ends_on is null or ends_on >= p_starts_on)
      for share;
    if not found then raise exception 'Promoção indisponível na data inicial' using errcode = '23514'; end if;
  end if;
  if (lower(trim(proposal.plan)) = 'fundadores') <> coalesce(promotion_kind = 'founder', false) then
    raise exception 'A proposta Fundadores requer uma promoção Fundadores vigente' using errcode = '23514';
  end if;
  select id into selected_plan from public.commercial_plans where name = proposal.plan
    order by id limit 1;
  insert into public.commercial_contracts(advertiser_id, plan_id, promotion_id, billing_cycle, amount, starts_on, ends_on, status)
  values (opportunity.advertiser_id, selected_plan, p_promotion,
    case proposal.billing when 'Mensal' then 'monthly' when 'Anual' then 'yearly' else 'one_time' end,
    proposal.amount_cents::numeric / 100, p_starts_on,
    case when promotion_kind = 'founder' then (p_starts_on + interval '12 months')::date - 1 end, 'draft')
  returning id into contract;
  update public.crm_acceptances set contract_id = contract where proposal_id = p_proposal;
  update public.crm_opportunities set contract_id = contract where id = opportunity.id;
  return contract;
end $$;
revoke all on function public.crm_create_contract_draft(uuid,date,uuid) from public, anon, authenticated;
grant execute on function public.crm_create_contract_draft(uuid,date,uuid) to authenticated;

commit;
