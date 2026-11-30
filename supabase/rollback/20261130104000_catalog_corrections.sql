-- Reverte 20261130104000: remove a ordem, o apelido, o site e as capas horizontais,
-- e volta as projeções públicas ao estado anterior. Não altera o status editorial.
begin;

-- A projeção original é administrada por postgres. O criador de uma
-- view nova recebe os defaults da sessão, por isso restaure a ACL explícita.
set local role postgres;
drop view public.public_professionals;
create view public.public_professionals with (security_invoker = true, security_barrier = true) as
  select p.id, p.slug, c.slug as city_slug, p.featured, p.featured_kind, p.public_data as data,
    coalesce((select array_agg(s.slug order by s.slug) from public.professional_specialties ps
              join public.specialties s on s.id = ps.specialty_id where ps.professional_id = p.id), '{}') as specialty_slugs
  from public.professionals p left join public.cities c on c.id = p.city_id
  where p.published and p.editorial_status = 'published';
revoke all on public.public_professionals from public, anon, authenticated, service_role;
grant select on public.public_professionals to anon, authenticated;
grant all on public.public_professionals to service_role;
reset role;

alter table public.professionals drop column display_order;

update public.professionals set website = null
  where slug = 'gabriela-araujo-fisioterapia-pelvica-piumhi'
    and website = 'https://www.nucleodeintegracaopelvica.com.br/gabriela-araujo';

create or replace function authz.public_professional_json(j jsonb)
returns jsonb language sql immutable parallel safe set search_path = '' as $$
  select authz.pick(j, array['slug', 'name', 'city', 'profession', 'professionLabel', 'specialty', 'registration', 'summary',
           'services', 'audience', 'education', 'insuranceInfo', 'imageUrl', 'hasRealPhoto', 'initials', 'verified',
           'confirmedAt', 'canonicalUrl', 'organization', 'primaryPhone', 'primaryPhoneLabel', 'primaryWhats', 'primaryMapHref'])
    || jsonb_strip_nulls(jsonb_build_object(
         'locations', authz.pick_array(j -> 'locations', array['name', 'address', 'phone', 'phoneLabel', 'mapHref', 'whatsappHref', 'organizationSlug']),
         'podcast', case when jsonb_typeof(j -> 'podcast') = 'object' then authz.pick(j -> 'podcast', array['episodeUrl', 'guest', 'role', 'topic']) end))
$$;
update public.professionals set public_profile = public_profile - 'aliases' where public_profile ? 'aliases';

create or replace function authz.public_episode_json(j jsonb)
returns jsonb language sql immutable parallel safe set search_path = '' as $$
  select authz.pick(j, array['slug', 'topic', 'guest', 'guestArea', 'guestPhoto', 'role', 'imageUrl', 'episodeUrl', 'duration',
           'publishedAt', 'status', 'professionalSlugs'])
$$;
update public.podcasts set public_episode = public_episode - 'coverUrl' where public_episode ? 'coverUrl';

commit;
