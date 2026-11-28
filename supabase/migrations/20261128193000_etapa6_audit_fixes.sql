-- Etapa 6 — correções encontradas na auditoria final.
-- Não destrutiva e idempotente: nenhum DROP, nenhum DELETE, RLS permanece ativo.

-- 1) Capas das matérias: o portal resolve a imagem por articleImage()
--    (lib/data.ts → /materias/{slug}.jpg para os slugs de ARTICLE_IMAGE_SLUGS;
--    todos os 11 arquivos existem em public/materias). No banco cover_url
--    estava vazio. Preenche apenas quando vazio, sem sobrescrever edições.
update public.articles
set cover_url = '/materias/' || slug || '.jpg'
where coalesce(cover_url, '') = ''
  and slug in (
    'radiologia-odontologica-diagnostico',
    'fisioterapia-respiratoria-quando-buscar',
    'cuidados-com-a-pele-dermatologia',
    'vida-saudavel-pequenas-mudancas',
    'respiracao-na-infancia-sinais',
    'implantodontia-reabilitacao-oral',
    'uso-consciente-de-medicamentos',
    'vinculos-afetivos-saude-mental',
    'terapia-regenerativa-lesoes',
    'cirurgia-refrativa-enxergar-sem-oculos',
    'prevencao-na-rotina'
  );

-- 2) Tabelas de junção sem leitura pública: quando os registros forem
--    publicados, o portal não conseguiria listar especialidades/convênios.
--    Leitura liberada SOMENTE quando os dois lados estão publicados.
grant select on public.professional_specialties to anon;
grant select on public.professional_insurance to anon;
grant select on public.organization_insurance to anon;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public'
                 and tablename = 'professional_specialties' and policyname = 'public_read') then
    create policy public_read on public.professional_specialties
      for select to anon, authenticated
      using (
        exists (select 1 from public.professionals p where p.id = professional_id and p.published)
        and exists (select 1 from public.specialties s where s.id = specialty_id and s.published)
      );
  end if;

  if not exists (select 1 from pg_policies where schemaname = 'public'
                 and tablename = 'professional_insurance' and policyname = 'public_read') then
    create policy public_read on public.professional_insurance
      for select to anon, authenticated
      using (
        exists (select 1 from public.professionals p where p.id = professional_id and p.published)
        and exists (select 1 from public.insurance_plans i where i.id = insurance_id and i.published)
      );
  end if;

  if not exists (select 1 from pg_policies where schemaname = 'public'
                 and tablename = 'organization_insurance' and policyname = 'public_read') then
    create policy public_read on public.organization_insurance
      for select to anon, authenticated
      using (
        exists (select 1 from public.organizations o where o.id = organization_id and o.published)
        and exists (select 1 from public.insurance_plans i where i.id = insurance_id and i.published)
      );
  end if;
end $$;

-- 3) Advisor auth_rls_initplan: avaliar auth.jwt() uma vez por consulta.
--    ALTER POLICY mantém a mesma regra (guia_role = 'admin'), sem recriar.
do $$
declare t text;
begin
  foreach t in array array[
    'cities','specialties','professionals','organizations','insurance_plans',
    'professional_specialties','professional_insurance','organization_insurance',
    'articles','podcasts','magazines','pharmacy_shifts','health_events',
    'advertisers','inclusion_requests'
  ] loop
    if exists (select 1 from pg_policies where schemaname = 'public'
               and tablename = t and policyname = 'admin_manage') then
      execute format(
        'alter policy admin_manage on public.%I
           using (((select auth.jwt()) -> ''app_metadata'' ->> ''guia_role'') = ''admin'')
           with check (((select auth.jwt()) -> ''app_metadata'' ->> ''guia_role'') = ''admin'')', t);
    end if;
  end loop;
end $$;

-- 4) Advisor unindexed_foreign_keys.
create index if not exists advertisers_user_id_idx on public.advertisers (user_id);
create index if not exists health_events_city_id_idx on public.health_events (city_id);
create index if not exists organization_insurance_insurance_id_idx on public.organization_insurance (insurance_id);
create index if not exists pharmacy_shifts_organization_id_idx on public.pharmacy_shifts (organization_id);
create index if not exists professional_insurance_insurance_id_idx on public.professional_insurance (insurance_id);
