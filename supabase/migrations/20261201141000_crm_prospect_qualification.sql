begin;
create table public.crm_prospect_qualification (
 id uuid primary key default gen_random_uuid(),
 professional_id uuid unique references public.professionals(id) on delete restrict,
 organization_id uuid unique references public.organizations(id) on delete restrict,
 relationship smallint check (relationship between 0 and 30),
 advertising smallint check (advertising between 0 and 20),
 editorial smallint check (editorial between 0 and 15),
 potential smallint check (potential between 0 and 15),
 strategic smallint check (strategic between 0 and 10),
 updated_profile smallint check (updated_profile between 0 and 10),
 owner_name text check (char_length(owner_name)<=160),
 evidence text not null check (char_length(trim(evidence)) between 1 and 2000),
 updated_at timestamptz not null default now(),
 updated_by uuid default auth.uid(),
 check(num_nonnulls(professional_id,organization_id)=1)
);
alter table public.crm_prospect_qualification enable row level security;
revoke all on public.crm_prospect_qualification from public,anon,authenticated;
grant select on public.crm_prospect_qualification to authenticated;
create policy qualification_read on public.crm_prospect_qualification for select to authenticated using ((select authz.has_permission('commercial.manage')));
create function public.crm_save_qualification(p_kind text,p_id uuid,p_scores jsonb,p_owner text,p_evidence text)
returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or not authz.has_permission('commercial.manage') then raise exception 'Sem permissão comercial' using errcode='42501'; end if;
 if not exists(select 1 from public.crm_directory_prospects() d where d.kind=p_kind and d.source_id=p_id) then raise exception 'Cadastro não elegível' using errcode='23514'; end if;
 insert into public.crm_prospect_qualification(professional_id,organization_id,relationship,advertising,editorial,potential,strategic,updated_profile,owner_name,evidence)
 values(case when p_kind='professional' then p_id end,case when p_kind='organization' then p_id end,(p_scores->>'relationship')::smallint,(p_scores->>'advertising')::smallint,(p_scores->>'editorial')::smallint,(p_scores->>'potential')::smallint,(p_scores->>'strategic')::smallint,(p_scores->>'updated_profile')::smallint,nullif(trim(p_owner),''),trim(p_evidence))
 on conflict (professional_id) do update set relationship=excluded.relationship,advertising=excluded.advertising,editorial=excluded.editorial,potential=excluded.potential,strategic=excluded.strategic,updated_profile=excluded.updated_profile,owner_name=excluded.owner_name,evidence=excluded.evidence,updated_at=now(),updated_by=auth.uid()
 where p_kind='professional';
exception when unique_violation then
 if p_kind<>'organization' then raise; end if;
 update public.crm_prospect_qualification set relationship=(p_scores->>'relationship')::smallint,advertising=(p_scores->>'advertising')::smallint,editorial=(p_scores->>'editorial')::smallint,potential=(p_scores->>'potential')::smallint,strategic=(p_scores->>'strategic')::smallint,updated_profile=(p_scores->>'updated_profile')::smallint,owner_name=nullif(trim(p_owner),''),evidence=trim(p_evidence),updated_at=now(),updated_by=auth.uid() where organization_id=p_id;
 if not found then raise; end if;
end $$;
revoke all on function public.crm_save_qualification(text,uuid,jsonb,text,text) from public,anon,authenticated;
grant execute on function public.crm_save_qualification(text,uuid,jsonb,text,text) to authenticated;
commit;
