-- Reversão operacional deliberadamente preserva as tabelas, a trilha de
-- auditoria e as vagas já emitidas. Execute em conjunto com o rollback do app.
begin;
revoke execute on function public.crm_create_contract_draft(uuid,date,uuid) from authenticated;
create policy crm_paused on public.crm_opportunities as restrictive for all to authenticated using (false) with check (false);
create policy crm_paused on public.crm_contacts as restrictive for all to authenticated using (false) with check (false);
create policy crm_paused on public.crm_proposals as restrictive for all to authenticated using (false) with check (false);
create policy crm_paused on public.crm_acceptances as restrictive for all to authenticated using (false) with check (false);
commit;
