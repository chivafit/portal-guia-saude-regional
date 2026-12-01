-- Run only against a disposable database with the CRM directory migrations applied.
begin;
do $$
declare
  account uuid := gen_random_uuid();
  editor uuid := gen_random_uuid();
  city uuid;
  directory_id uuid := gen_random_uuid();
  public_service uuid := gen_random_uuid();
  professional uuid := gen_random_uuid();
  advertiser uuid := gen_random_uuid();
  opportunity uuid;
  proposal uuid;
  contract uuid;
  today date := (statement_timestamp() at time zone 'America/Sao_Paulo')::date;
begin
  select id into strict city from public.cities where slug = 'piumhi';
  insert into auth.users(id, email) values (account, 'crm-review@example.test'), (editor, 'crm-editor-review@example.test');
  insert into public.user_profiles(user_id, full_name) values (account, 'Comercial QA'), (editor, 'Editor QA')
    on conflict (user_id) do nothing;
  insert into public.user_roles(user_id, role_key) values (account, 'commercial'), (editor, 'editor');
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
  raise notice 'CRM diretório: permissões, reconciliação auditada, pontuação, contrato idempotente e fuso confirmados';
end $$;
rollback;
