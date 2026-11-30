begin;
create or replace function public.crm_create_contract_draft(p_proposal uuid, p_starts_on date, p_promotion uuid default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  acceptance public.crm_acceptances%rowtype;
  proposal public.crm_proposals%rowtype;
  opportunity public.crm_opportunities%rowtype;
  contract uuid;
  selected_plan uuid;
  promotion_kind text;
  promotion_plan uuid;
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
    select kind, plan_id into promotion_kind, promotion_plan from public.commercial_promotions
      where id = p_promotion and status = 'active'
        and (starts_on is null or starts_on <= p_starts_on)
        and (ends_on is null or ends_on >= p_starts_on)
      for share;
    if not found then raise exception 'Promoção indisponível na data inicial' using errcode = '23514'; end if;
  end if;
  if (lower(trim(proposal.plan)) = 'fundadores') <> coalesce(promotion_kind = 'founder', false) then
    raise exception 'A proposta Fundadores requer uma promoção Fundadores vigente' using errcode = '23514';
  end if;
  if promotion_kind = 'founder' then
    select id into selected_plan from public.commercial_plans
      where id = promotion_plan and active and name = 'Destaque' for share;
    if not found then
      raise exception 'A promoção Fundadores precisa estar vinculada ao plano Destaque ativo'
        using errcode = '23514';
    end if;
  else
    select id into selected_plan from public.commercial_plans where name = proposal.plan
      order by id limit 1;
  end if;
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
commit;
