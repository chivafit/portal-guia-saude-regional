-- Etapa 8 — políticas RBAC nas tabelas de conteúdo e no Storage.
-- ADITIVAS: as políticas existentes (public_read só de publicados e admin_manage
-- via app_metadata.guia_role) continuam valendo até a validação das novas contas.
-- Idempotente: cada política só é criada se ainda não existir.

do $$
declare
  t text;
  grp record;
begin
  -- Gestão por permissão (todas as operações), por grupo de tabelas.
  for grp in
    select * from (values
      ('cities.manage', array['cities']),
      ('directory.manage', array['specialties', 'professionals', 'organizations', 'insurance_plans',
        'professional_specialties', 'professional_insurance', 'organization_insurance', 'pharmacy_shifts']),
      ('content.manage', array['articles', 'podcasts', 'magazines', 'health_events']),
      ('commercial.manage', array['advertisers']),
      ('media.manage', array['media_assets'])
    ) as v(permission, tables)
  loop
    foreach t in array grp.tables loop
      if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = t and policyname = 'rbac_manage') then
        execute format(
          'create policy rbac_manage on public.%I for all to authenticated
             using ((select authz.has_permission(%L))) with check ((select authz.has_permission(%L)))',
          t, grp.permission, grp.permission);
      end if;
    end loop;
  end loop;

  -- Cadastros não publicados: equipe com directory.read_private ou a conta vinculada.
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='professionals' and policyname='rbac_private_read') then
    create policy rbac_private_read on public.professionals for select to authenticated
      using ((select authz.has_permission('directory.read_private')) or authz.is_professional_member(id));
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='organizations' and policyname='rbac_private_read') then
    create policy rbac_private_read on public.organizations for select to authenticated
      using ((select authz.has_permission('directory.read_private')) or authz.is_organization_member(id));
  end if;

  -- Anunciante lê somente o próprio cadastro comercial; comercial lê indicadores.
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='advertisers' and policyname='rbac_member_read') then
    create policy rbac_member_read on public.advertisers for select to authenticated
      using (authz.is_advertiser_member(id) or (select authz.has_permission('commercial.read_metrics')));
  end if;

  -- Solicitações de inclusão: revisão pela equipe.
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='inclusion_requests' and policyname='rbac_review_read') then
    create policy rbac_review_read on public.inclusion_requests for select to authenticated
      using ((select authz.has_permission('requests.review')));
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='inclusion_requests' and policyname='rbac_review_update') then
    create policy rbac_review_update on public.inclusion_requests for update to authenticated
      using ((select authz.has_permission('requests.review'))) with check ((select authz.has_permission('requests.review')));
  end if;

  -- Catálogo de mídia: editorial e comercial só nos próprios buckets.
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='media_assets' and policyname='rbac_editorial') then
    create policy rbac_editorial on public.media_assets for all to authenticated
      using (bucket in ('article-media', 'magazine-media', 'podcast-media') and (select authz.has_permission('media.editorial')))
      with check (bucket in ('article-media', 'magazine-media', 'podcast-media') and (select authz.has_permission('media.editorial')));
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='media_assets' and policyname='rbac_commercial') then
    create policy rbac_commercial on public.media_assets for all to authenticated
      using (bucket = 'organization-media' and (select authz.has_permission('media.commercial')))
      with check (bucket = 'organization-media' and (select authz.has_permission('media.commercial')));
  end if;
end $$;

-- Storage (buckets da etapa 7)
do $$
begin
  if not exists (select 1 from pg_policies where schemaname='storage' and tablename='objects' and policyname='guia_rbac_media_manage') then
    create policy guia_rbac_media_manage on storage.objects for all to authenticated
      using (bucket_id in ('professional-photos', 'organization-media', 'article-media', 'magazine-media', 'podcast-media')
             and (select authz.has_permission('media.manage')))
      with check (bucket_id in ('professional-photos', 'organization-media', 'article-media', 'magazine-media', 'podcast-media')
             and (select authz.has_permission('media.manage')));
  end if;
  if not exists (select 1 from pg_policies where schemaname='storage' and tablename='objects' and policyname='guia_rbac_media_editorial') then
    create policy guia_rbac_media_editorial on storage.objects for all to authenticated
      using (bucket_id in ('article-media', 'magazine-media', 'podcast-media') and (select authz.has_permission('media.editorial')))
      with check (bucket_id in ('article-media', 'magazine-media', 'podcast-media') and (select authz.has_permission('media.editorial')));
  end if;
  if not exists (select 1 from pg_policies where schemaname='storage' and tablename='objects' and policyname='guia_rbac_media_commercial') then
    create policy guia_rbac_media_commercial on storage.objects for all to authenticated
      using (bucket_id = 'organization-media' and (select authz.has_permission('media.commercial')))
      with check (bucket_id = 'organization-media' and (select authz.has_permission('media.commercial')));
  end if;
  -- Envios de profissionais, estabelecimentos e anunciantes: área privada da própria conta.
  if not exists (select 1 from pg_policies where schemaname='storage' and tablename='objects' and policyname='guia_rbac_submissions_insert') then
    create policy guia_rbac_submissions_insert on storage.objects for insert to authenticated
      with check (bucket_id = 'media-submissions'
                  and (storage.foldername(name))[1] = (select auth.uid())::text
                  and (select authz.has_permission('submissions.create')));
  end if;
  if not exists (select 1 from pg_policies where schemaname='storage' and tablename='objects' and policyname='guia_rbac_submissions_read_own') then
    create policy guia_rbac_submissions_read_own on storage.objects for select to authenticated
      using (bucket_id = 'media-submissions'
             and (storage.foldername(name))[1] = (select auth.uid())::text
             and (select authz.is_active_user(auth.uid())));
  end if;
  if not exists (select 1 from pg_policies where schemaname='storage' and tablename='objects' and policyname='guia_rbac_submissions_review') then
    create policy guia_rbac_submissions_review on storage.objects for all to authenticated
      using (bucket_id = 'media-submissions' and (select authz.has_permission('submissions.review')))
      with check (bucket_id = 'media-submissions' and (select authz.has_permission('submissions.review')));
  end if;
end $$;
