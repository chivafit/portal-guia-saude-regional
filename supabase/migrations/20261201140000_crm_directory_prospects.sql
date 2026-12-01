begin;
alter table public.crm_opportunities add column directory_professional_id uuid references public.professionals(id) on delete restrict,
 add column directory_organization_id uuid references public.organizations(id) on delete restrict,
 add constraint crm_one_directory_source check (num_nonnulls(directory_professional_id,directory_organization_id)<=1),
 add constraint crm_unique_directory_professional unique(directory_professional_id),
 add constraint crm_unique_directory_organization unique(directory_organization_id);
create function public.crm_directory_prospects()
returns table(kind text, source_id uuid, name text, segment text, featured boolean, podcast boolean, opportunity_id uuid, active_contract boolean, contract_history boolean)
language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or not authz.has_permission('commercial.manage') then raise exception 'Sem permissão comercial' using errcode='42501'; end if;
 return query
 select 'professional'::text,p.id,coalesce(nullif(p.display_name,''),p.name)::text,coalesce(p.public_data->>'specialty','')::text,p.featured,coalesce(jsonb_typeof(p.public_data->'podcast')='object',false),c.id,
 exists(select 1 from public.commercial_contracts k where k.professional_id=p.id and k.status='active' and k.starts_on<=current_date and (k.ends_on is null or k.ends_on>=current_date)),
 exists(select 1 from public.commercial_contracts k where k.professional_id=p.id)
 from public.professionals p left join public.crm_opportunities c on c.directory_professional_id=p.id
 where p.published and p.editorial_status='published' and p.archived_at is null
 union all
 select 'organization'::text,o.id,o.name::text,o.category_key::text,o.featured,false,c.id,
 exists(select 1 from public.commercial_contracts k where k.organization_id=o.id and k.status='active' and k.starts_on<=current_date and (k.ends_on is null or k.ends_on>=current_date)),
 exists(select 1 from public.commercial_contracts k where k.organization_id=o.id)
 from public.organizations o left join public.crm_opportunities c on c.directory_organization_id=o.id
 where o.published and o.editorial_status='published' and o.archived_at is null
 and o.category_key in ('clinicas','odontologia','hospitais','farmacias','laboratorios','academias','pilates','fisioterapia-reabilitacao','oticas')
 and o.slug not in ('farmacia-municipal-helvidio-menezes-piumhi','santa-casa-piumhi')
 and coalesce(o.public_data->'subcategories','[]'::jsonb)::text not ilike '%rede pública%';
end $$;
revoke all on function public.crm_directory_prospects() from public,anon,authenticated;
grant execute on function public.crm_directory_prospects() to authenticated;
create function public.crm_add_directory_prospect(p_kind text,p_id uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare candidate record; result_id uuid; existing_count integer;
begin
 if auth.uid() is null or not authz.has_permission('commercial.manage') then raise exception 'Sem permissão comercial' using errcode='42501'; end if;
 select * into candidate from public.crm_directory_prospects() d where d.kind=p_kind and d.source_id=p_id;
 if not found then raise exception 'Cadastro não elegível' using errcode='23514'; end if;
 if candidate.opportunity_id is not null then return candidate.opportunity_id; end if;
 if candidate.active_contract then raise exception 'Contrato vigente: encaminhar para relacionamento' using errcode='23514'; end if;
 perform pg_advisory_xact_lock(hashtextextended(lower(trim(candidate.name)),0));
 select count(*) into existing_count from public.crm_opportunities c where lower(trim(c.name))=lower(trim(candidate.name));
 if existing_count>0 then raise exception 'Já existe oportunidade com este nome; revisar vínculo manualmente' using errcode='23514'; end if;
 insert into public.crm_opportunities(name,directory_professional_id,directory_organization_id,next_action)
 values(candidate.name,case when p_kind='professional' then p_id end,case when p_kind='organization' then p_id end,'Qualificar histórico comercial e confirmar interesse')
 on conflict do nothing returning id into result_id;
 if result_id is null then select c.id into result_id from public.crm_opportunities c where (p_kind='professional' and c.directory_professional_id=p_id) or (p_kind='organization' and c.directory_organization_id=p_id); end if;
 return result_id;
end $$;
revoke all on function public.crm_add_directory_prospect(text,uuid) from public,anon,authenticated;
grant execute on function public.crm_add_directory_prospect(text,uuid) to authenticated;
commit;
