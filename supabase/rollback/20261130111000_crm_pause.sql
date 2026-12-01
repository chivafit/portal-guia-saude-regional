-- Reversão operacional deliberadamente preserva as tabelas, a trilha de
-- auditoria e as vagas já emitidas. Execute em conjunto com o rollback do app.
begin;
revoke execute on function public.crm_create_contract_draft(uuid,date,uuid) from authenticated;
do $$
declare signature text;
begin
  foreach signature in array array[
    'public.crm_directory_prospects()', 'public.crm_add_directory_prospect(text,uuid)',
    'public.crm_save_qualification(text,uuid,jsonb,text,text)', 'public.crm_founder_summary()',
    'public.crm_link_existing_opportunity(text,uuid,uuid)', 'public.crm_directory_reconciliation_candidates(text,uuid)'
  ] loop
    if to_regprocedure(signature) is not null then
      execute format('revoke execute on function %s from authenticated', to_regprocedure(signature));
    end if;
  end loop;
  if to_regclass('public.crm_prospect_qualification') is not null then
    execute 'create policy crm_paused on public.crm_prospect_qualification as restrictive for all to authenticated using (false) with check (false)';
  end if;
end $$;
create policy crm_paused on public.crm_opportunities as restrictive for all to authenticated using (false) with check (false);
create policy crm_paused on public.crm_contacts as restrictive for all to authenticated using (false) with check (false);
create policy crm_paused on public.crm_proposals as restrictive for all to authenticated using (false) with check (false);
create policy crm_paused on public.crm_acceptances as restrictive for all to authenticated using (false) with check (false);
commit;
