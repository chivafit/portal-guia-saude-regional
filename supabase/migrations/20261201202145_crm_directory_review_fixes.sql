begin;

-- Contract writes and prospect creation serialize on the same directory entity.
create function authz.crm_lock_directory_source(p_kind text, p_id uuid)
returns void language sql volatile strict set search_path = '' as $$
  select pg_advisory_xact_lock(hashtextextended('crm-directory:' || p_kind || ':' || p_id::text, 0))
$$;
revoke all on function authz.crm_lock_directory_source(text, uuid) from public, anon, authenticated;

create function authz.crm_lock_contract_directory_source()
returns trigger language plpgsql security definer set search_path = '' as $$
declare source record;
begin
  for source in
    select distinct kind, id from (values
      ('professional', new.professional_id), ('organization', new.organization_id),
      ('professional', case when tg_op = 'UPDATE' then old.professional_id end),
      ('organization', case when tg_op = 'UPDATE' then old.organization_id end)
    ) as sources(kind, id) where id is not null order by kind, id
  loop
    perform authz.crm_lock_directory_source(source.kind, source.id);
  end loop;
  return new;
end $$;
revoke all on function authz.crm_lock_contract_directory_source() from public, anon, authenticated;
create trigger crm_lock_contract_directory_source
  before insert or update of professional_id, organization_id, status, starts_on, ends_on
  on public.commercial_contracts for each row execute function authz.crm_lock_contract_directory_source();

create or replace function public.crm_directory_prospects()
returns table(kind text, source_id uuid, name text, segment text, featured boolean, podcast boolean, opportunity_id uuid, active_contract boolean, contract_history boolean)
language plpgsql security definer set search_path='' as $$
declare today date := (statement_timestamp() at time zone 'America/Sao_Paulo')::date;
begin
 if auth.uid() is null or not authz.has_permission('commercial.manage') then raise exception 'Sem permissão comercial' using errcode='42501'; end if;
 return query
 select 'professional'::text,p.id,coalesce(nullif(p.display_name,''),p.name)::text,coalesce(p.public_data->>'specialty','')::text,p.featured,coalesce(jsonb_typeof(p.public_data->'podcast')='object',false),c.id,
 exists(select 1 from public.commercial_contracts k where k.professional_id=p.id and k.status='active' and k.starts_on<=today and (k.ends_on is null or k.ends_on>=today)),
 exists(select 1 from public.commercial_contracts k where k.professional_id=p.id)
 from public.professionals p left join public.crm_opportunities c on c.directory_professional_id=p.id
 where p.published and p.editorial_status='published' and p.archived_at is null
 union all
 select 'organization'::text,o.id,o.name::text,o.category_key::text,o.featured,false,c.id,
 exists(select 1 from public.commercial_contracts k where k.organization_id=o.id and k.status='active' and k.starts_on<=today and (k.ends_on is null or k.ends_on>=today)),
 exists(select 1 from public.commercial_contracts k where k.organization_id=o.id)
 from public.organizations o left join public.crm_opportunities c on c.directory_organization_id=o.id
 where o.published and o.editorial_status='published' and o.archived_at is null
 and o.category_key in ('clinicas','odontologia','hospitais','farmacias','laboratorios','academias','pilates','fisioterapia-reabilitacao','oticas')
 and o.slug not in ('farmacia-municipal-helvidio-menezes-piumhi','santa-casa-piumhi')
 and not exists (select 1 from unnest(o.subcategories) as c(label) where c.label ilike '%rede pública%');
end $$;
revoke all on function public.crm_directory_prospects() from public,anon,authenticated;
grant execute on function public.crm_directory_prospects() to authenticated;
create or replace function public.crm_add_directory_prospect(p_kind text, p_id uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare candidate record; result_id uuid;
begin
  if auth.uid() is null or not authz.has_permission('commercial.manage') then
    raise exception 'Sem permissão comercial' using errcode = '42501';
  end if;
  if p_kind is null or p_kind not in ('professional', 'organization') or p_id is null then
    raise exception 'Cadastro não elegível' using errcode = '23514';
  end if;
  perform authz.crm_lock_directory_source(p_kind, p_id);
  select * into candidate from public.crm_directory_prospects() d where d.kind = p_kind and d.source_id = p_id;
  if not found then raise exception 'Cadastro não elegível' using errcode = '23514'; end if;
  if candidate.opportunity_id is not null then return candidate.opportunity_id; end if;
  if candidate.active_contract then
    raise exception 'Contrato vigente: encaminhar para relacionamento' using errcode = '23514';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(lower(btrim(candidate.name)), 0));
  if exists (select 1 from public.crm_opportunities c where lower(btrim(c.name)) = lower(btrim(candidate.name))) then
    raise exception 'Já existe oportunidade com este nome; revisar vínculo manualmente' using errcode = '23514';
  end if;
  insert into public.crm_opportunities(name, directory_professional_id, directory_organization_id, next_action)
  values (candidate.name, case when p_kind = 'professional' then p_id end,
    case when p_kind = 'organization' then p_id end, 'Qualificar histórico comercial e confirmar interesse')
  returning id into result_id;
  return result_id;
end $$;

create function public.crm_directory_reconciliation_candidates(p_kind text, p_id uuid)
returns table(id uuid, name text, stage text, created_at timestamptz)
language sql security definer set search_path = '' as $$
  select o.id, o.name, o.stage, o.created_at
  from public.crm_directory_prospects() d
  join public.crm_opportunities o on lower(btrim(o.name)) = lower(btrim(d.name))
  where d.kind = p_kind and d.source_id = p_id
    and o.directory_professional_id is null and o.directory_organization_id is null
$$;
revoke all on function public.crm_directory_reconciliation_candidates(text, uuid) from public, anon, authenticated;
grant execute on function public.crm_directory_reconciliation_candidates(text, uuid) to authenticated;

create or replace function public.crm_link_existing_opportunity(p_kind text, p_id uuid, p_opportunity uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare candidate record; opportunity public.crm_opportunities%rowtype;
begin
  if auth.uid() is null or not authz.has_permission('commercial.manage') then
    raise exception 'Sem permissão comercial' using errcode = '42501';
  end if;
  select * into opportunity from public.crm_opportunities where id = p_opportunity for update;
  if not found then raise exception 'Oportunidade inexistente' using errcode = '23514'; end if;
  -- A contract UPDATE already locks its row before the directory trigger.
  if opportunity.contract_id is not null then
    perform 1 from public.commercial_contracts where id = opportunity.contract_id for update;
  end if;
  perform authz.crm_lock_directory_source(p_kind, p_id);
  select * into candidate from public.crm_directory_prospects() d where d.kind = p_kind and d.source_id = p_id;
  if not found then raise exception 'Cadastro não elegível' using errcode = '23514'; end if;
  if candidate.opportunity_id = p_opportunity then return; end if;
  if candidate.opportunity_id is not null or opportunity.directory_professional_id is not null or
      opportunity.directory_organization_id is not null or lower(btrim(opportunity.name)) <> lower(btrim(candidate.name)) then
    raise exception 'Vínculo não confirmado ou nome divergente' using errcode = '23514';
  end if;
  if opportunity.contract_id is not null then
    update public.commercial_contracts k
    set professional_id = case when p_kind = 'professional' then p_id end,
        organization_id = case when p_kind = 'organization' then p_id end
    where k.id = opportunity.contract_id and
      ((k.professional_id is null and k.organization_id is null) or
       (p_kind = 'professional' and k.professional_id = p_id and k.organization_id is null) or
       (p_kind = 'organization' and k.organization_id = p_id and k.professional_id is null));
    if not found then raise exception 'Contrato vinculado a outro cadastro' using errcode = '23514'; end if;
  end if;
  update public.crm_opportunities
    set directory_professional_id = case when p_kind = 'professional' then p_id end,
        directory_organization_id = case when p_kind = 'organization' then p_id end
    where id = p_opportunity;
  perform authz.write_audit('crm.directory_reconciled', 'crm_opportunities', p_opportunity::text,
    jsonb_build_object('source_kind', p_kind, 'source_id', p_id));
end $$;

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
  insert into public.commercial_contracts(advertiser_id, plan_id, promotion_id, billing_cycle, amount, starts_on, ends_on, status, professional_id, organization_id)
  values (opportunity.advertiser_id, selected_plan, p_promotion,
    case proposal.billing when 'Mensal' then 'monthly' when 'Anual' then 'yearly' else 'one_time' end,
    proposal.amount_cents::numeric / 100, p_starts_on,
    case when promotion_kind = 'founder' then (p_starts_on + interval '12 months')::date - 1 end, 'draft', opportunity.directory_professional_id, opportunity.directory_organization_id)
  returning id into contract;
  update public.crm_acceptances set contract_id = contract where proposal_id = p_proposal;
  update public.crm_opportunities set contract_id = contract where id = opportunity.id;
  return contract;
end $$;
commit;
