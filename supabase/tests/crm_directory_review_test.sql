-- Run only against a disposable database with the CRM directory migrations applied.
begin;
do $$
declare
  account uuid := gen_random_uuid();
  editor uuid := gen_random_uuid();
  finance uuid := gen_random_uuid();
  unassigned uuid := gen_random_uuid();
  duplicate_id uuid := gen_random_uuid();
  city uuid;
  directory_id uuid := gen_random_uuid();
  public_service uuid := gen_random_uuid();
  professional uuid := gen_random_uuid();
  advertiser uuid := gen_random_uuid();
  opportunity uuid;
  proposal uuid;
  contract uuid;
  payment_id uuid := gen_random_uuid();
  payment_data jsonb;
  founder_advertiser uuid;
  founder_plan uuid;
  founder_promotion uuid;
  founder_opportunity uuid;
  founder_proposal uuid;
  founder_contract uuid;
  today date := (statement_timestamp() at time zone 'America/Sao_Paulo')::date;
begin
  select id into strict city from public.cities where slug = 'piumhi';
  insert into auth.users(id, email) values (account, 'crm-review@example.test'), (editor, 'crm-editor-review@example.test'), (finance, 'crm-finance-review@example.test'), (unassigned, 'crm-unassigned-review@example.test');
  insert into public.user_profiles(user_id, full_name) values (account, 'Comercial QA'), (editor, 'Editor QA'), (finance, 'Financeiro QA'), (unassigned, 'Sem papel QA')
    on conflict (user_id) do nothing;
  insert into public.user_roles(user_id, role_key) values (account, 'commercial'), (editor, 'editor'), (finance, 'finance');
  insert into public.organizations(id, city_id, slug, name, category, category_key, subcategories, published, editorial_status)
    values (directory_id, city, 'crm-review-qa-clinica', 'Clínica CRM QA', 'Clínica', 'clinicas', '{}', true, 'published'),
      (public_service, city, 'crm-review-qa-sus', 'Clínica SUS QA', 'Clínica', 'clinicas', array['ReDe PúBlIcA · SUS'], true, 'published');
  insert into public.professionals(id, city_id, slug, name, published, editorial_status)
    values (professional, city, 'crm-review-qa-profissional', 'Profissional CRM QA', true, 'published');
  insert into public.advertisers(id, name) values (advertiser, 'Anunciante CRM QA');
  insert into public.crm_opportunities(name, advertiser_id) values ('  profissional crm qa  ', advertiser) returning id into opportunity;

  perform set_config('request.jwt.claims', jsonb_build_object('sub', editor, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  begin
    perform public.crm_directory_prospects();
    raise exception 'Editor recebeu acesso comercial';
  exception when insufficient_privilege then null;
  end;
  perform set_config('request.jwt.claims', jsonb_build_object('sub', account, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  assert not exists (select 1 from public.crm_directory_prospects() where source_id = public_service);
  assert exists (select 1 from public.crm_directory_reconciliation_candidates('professional', professional) where id = opportunity);
  begin
    perform public.crm_add_directory_prospect('professional', professional);
    raise exception 'Homônimo duplicado';
  exception when check_violation then null;
  end;
  perform public.crm_link_existing_opportunity('professional', professional, opportunity);
  perform public.crm_link_existing_opportunity('professional', professional, opportunity);
  assert public.crm_add_directory_prospect('professional', professional) = opportunity;
  assert (select count(*) from public.audit_logs where action = 'crm.directory_reconciled' and entity_id = opportunity::text and actor_id = account) = 1;

  perform public.crm_save_qualification('professional', professional,
    '{"relationship":30,"advertising":20,"editorial":15,"potential":15,"strategic":10,"updated_profile":10}', 'Comercial QA', 'Evidência fictícia');
  assert exists (select 1 from public.crm_prospect_qualification where professional_id = professional and updated_by = account);
  insert into public.crm_proposals(opportunity_id, customer, plan, amount_cents, billing, validity, benefits)
    values (opportunity, 'Anunciante CRM QA', 'Plano QA', 1000, 'Mensal', today, 'Benefício fictício') returning id into proposal;
  insert into public.crm_acceptances(proposal_id, accepted_by_name, evidence) values (proposal, 'QA', 'Aceite fictício');
  contract := public.crm_create_contract_draft(proposal, today, null);
  assert public.crm_create_contract_draft(proposal, today, null) = contract;
  assert exists (select 1 from public.commercial_contracts k where k.id = contract and k.professional_id = professional and k.amount = 10);
  payment_data := jsonb_build_object('contract_id', contract, 'due_date', today,
    'amount', 10, 'status', 'paid', 'paid_at', today, 'method', 'pix');
  assert public.commercial_create_payment(payment_id, payment_data) = payment_id;
  assert public.commercial_create_payment(payment_id, payment_data) = payment_id;
  assert (select count(*) from public.commercial_payments where contract_id = contract) = 1;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',finance,'role','authenticated','aal','aal2')::text,true);
  insert into public.commercial_payments(id,contract_id,due_date,amount,status,paid_at,method,duplicate_justification)
    values (duplicate_id,contract,today,10,'paid',today,'pix','Segundo lançamento legítimo fictício');
  set local role authenticated;
  assert (select count(*) from public.finance_payment_duplicate_reviews r where r.payment_id=duplicate_id)=1;
  begin
    perform duplicate_justification from public.commercial_payments where id=duplicate_id;
    raise exception 'Leitura direta da justificativa liberada';
  exception when insufficient_privilege then null;
  end;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',unassigned,'role','authenticated','aal','aal2')::text,true);
  assert not exists (select 1 from public.finance_payment_duplicate_reviews r where r.payment_id=duplicate_id);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',account,'role','authenticated','aal','aal2')::text,true);
  assert not exists (select 1 from public.finance_payment_duplicate_reviews r where r.payment_id=duplicate_id);
  reset role;
  set local role anon;
  begin
    perform 1 from public.finance_payment_duplicate_reviews r where r.payment_id=duplicate_id;
    raise exception 'Leitura anônima da justificativa liberada';
  exception when insufficient_privilege then null;
  end;
  reset role;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',account,'role','authenticated','aal','aal2')::text,true);

  update public.commercial_contracts set status = 'active', ends_on = today where id = contract;

  perform set_config('TimeZone', case when (statement_timestamp() at time zone 'Pacific/Kiritimati')::date <> today
    then 'Pacific/Kiritimati' else 'Etc/GMT+12' end, true);
  assert current_date <> today;
  assert exists (select 1 from public.crm_directory_prospects() where source_id = professional and active_contract and contract_history);
  insert into public.commercial_contracts(advertiser_id, organization_id, amount, starts_on, ends_on, status)
    values (advertiser, directory_id, 10, today, today, 'active');
  begin
    perform public.crm_add_directory_prospect('organization', directory_id);
    raise exception 'Cliente vigente recebido como prospect';
  exception when check_violation then null;
  end;
  -- The capacity exercise may already have populated slots in this disposable database.
  select coalesce((select f.advertiser_id from authz.founder_places f
    where not exists (select 1 from public.advertisers a where a.id = f.advertiser_id) limit 1), gen_random_uuid())
    into founder_advertiser;
  insert into public.advertisers(id, name) values (founder_advertiser, 'Anunciante Fundadores QA');
  insert into public.commercial_plans(name, status) values ('Destaque', 'active') on conflict (name) do update set status = 'active';
  select id into strict founder_plan from public.commercial_plans where name = 'Destaque' and active;
  insert into public.commercial_promotions(name, kind, plan_id, status)
    values ('Fundadores QA', 'founder', founder_plan, 'active') returning id into founder_promotion;
  insert into public.crm_opportunities(name, advertiser_id, directory_organization_id)
    values ('Clínica CRM QA', founder_advertiser, directory_id) returning id into founder_opportunity;
  insert into public.crm_proposals(opportunity_id, customer, plan, amount_cents, billing, validity, benefits)
    values (founder_opportunity, 'Anunciante Fundadores QA', 'Fundadores', 6990, 'Mensal', today, 'Benefício fictício')
    returning id into founder_proposal;
  insert into public.crm_acceptances(proposal_id, accepted_by_name, evidence) values (founder_proposal, 'QA', 'Aceite fictício');
  founder_contract := public.crm_create_contract_draft(founder_proposal, today, founder_promotion);
  assert exists (select 1 from public.commercial_contracts k where k.id = founder_contract
    and k.organization_id = directory_id and k.plan_id = founder_plan and k.promotion_id = founder_promotion
    and k.amount = 69.90 and k.billing_cycle = 'monthly' and k.ends_on = (today + interval '12 months')::date - 1);
  raise notice 'CRM diretório: permissões, reconciliação, pontuação, contrato, pagamento, Fundadores e fuso confirmados';
end $$;
rollback;
