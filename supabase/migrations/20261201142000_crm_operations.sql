begin;
create function public.crm_founder_summary() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare today date := (now() at time zone 'America/Sao_Paulo')::date;
begin
 if auth.uid() is null or not authz.has_permission('commercial.manage') then raise exception 'Sem permissão comercial' using errcode='42501'; end if;
 return jsonb_build_object('capacity',30,'reserved',(select count(*) from authz.founder_places),'available',30-(select count(*) from authz.founder_places),'active',(select count(distinct c.advertiser_id) from public.commercial_contracts c join public.commercial_promotions p on p.id=c.promotion_id where p.kind='founder' and c.status='active' and c.starts_on<=today and (c.ends_on is null or c.ends_on>=today)));
end $$;
revoke all on function public.crm_founder_summary() from public,anon,authenticated;
grant execute on function public.crm_founder_summary() to authenticated;
create function public.crm_link_existing_opportunity(p_kind text,p_id uuid,p_opportunity uuid) returns void language plpgsql security definer set search_path='' as $$
declare candidate record;
begin
 if auth.uid() is null or not authz.has_permission('commercial.manage') then raise exception 'Sem permissão comercial' using errcode='42501'; end if;
 select * into candidate from public.crm_directory_prospects() d where d.kind=p_kind and d.source_id=p_id;
 if not found then raise exception 'Cadastro não elegível' using errcode='23514'; end if;
 update public.crm_opportunities c set directory_professional_id=case when p_kind='professional' then p_id end,directory_organization_id=case when p_kind='organization' then p_id end
 where c.id=p_opportunity and c.directory_professional_id is null and c.directory_organization_id is null and lower(trim(c.name))=lower(trim(candidate.name));
 if not found then raise exception 'Vínculo não confirmado ou nome divergente' using errcode='23514'; end if;
end $$;
revoke all on function public.crm_link_existing_opportunity(text,uuid,uuid) from public,anon,authenticated;
grant execute on function public.crm_link_existing_opportunity(text,uuid,uuid) to authenticated;
commit;
