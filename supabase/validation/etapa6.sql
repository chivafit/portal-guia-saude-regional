-- Etapa 6 — consultas de validação (somente leitura). Rodar no SQL Editor.

-- 1) Contagens por tabela (esperado: 1 / 66 / 150 / 150 / 68 / 11 / 27 / 11)
select 'cities' t, count(*) from cities union all
select 'specialties', count(*) from specialties union all
select 'professionals', count(*) from professionals union all
select 'professional_specialties', count(*) from professional_specialties union all
select 'organizations', count(*) from organizations union all
select 'articles', count(*) from articles union all
select 'podcasts', count(*) from podcasts union all
select 'magazines', count(*) from magazines;

-- 2) Nada publicado antecipadamente (esperado: 0 em todas, exceto cities = 1)
select (select count(*) from professionals where published) prof,
       (select count(*) from organizations where published) org,
       (select count(*) from articles where published) art,
       (select count(*) from podcasts where published) pod,
       (select count(*) from magazines where published) mag,
       (select count(*) from specialties where published) spec;

-- 3) Destaques (esperado: 22 editoriais; 1 comercial = drogaria-americana-piumhi)
select featured_kind, count(*) from professionals where featured group by 1;
select slug, featured, featured_kind, logo_url, display_order, portal_position
from organizations where featured;

-- 4) Duplicidades e órfãos (esperado: tudo 0)
select (select count(*) - count(distinct slug) from organizations) dup_org,
       (select count(*) - count(distinct slug) from professionals) dup_prof,
       (select count(*) from professional_specialties ps
          where not exists (select 1 from professionals p where p.id = ps.professional_id)
             or not exists (select 1 from specialties s where s.id = ps.specialty_id)) orfaos,
       (select count(*) from organizations where city_id is null) org_sem_cidade,
       (select count(*) from organizations where public_record->>'slug' is distinct from slug) jsonb_divergente;

-- 5) Paridade com produção (comparar com md5 gerado de /app-data/profiles.json e podcasts.json)
select md5(string_agg(slug, ',' order by slug collate "C")) from professionals;
select md5(string_agg(slug || '|' || coalesce(public_episode->>'episodeUrl', ''), ','
           order by slug || '|' || coalesce(public_episode->>'episodeUrl', '') collate "C")) from podcasts;

-- 6) Idempotência do ETL (reexecuta com os próprios dados; total deve continuar 68)
-- select etl.import_organizations(jsonb_agg(jsonb_build_object('p',public_record,'ck',category_key,
--   'cl',category_label,'nb',neighborhood,'pos',portal_position,'f',featured,'fk',featured_kind)))
-- from organizations;

-- 7) Segurança: RLS em todas as tabelas públicas (esperado: nenhuma linha)
select relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity;

-- 8) Visão do visitante anônimo (esperado: 0 enquanto nada estiver publicado)
begin;
set local role anon;
select (select count(*) from organizations) org, (select count(*) from professionals) prof;
rollback;
