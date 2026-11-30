-- Etapa 10 — Correções cadastrais aprovadas pelo responsável em 2026-11-29
-- (docs/etapa10/correcoes-cadastrais.md, itens 1 a 4). Só dados e projeção pública;
-- não publica nenhum registro. Reversão: supabase/rollback/20261130104000_catalog_corrections.sql.
--
-- Cuidados:
--  - Depende de 20261130103000_scope_public_json_sync (Codex). Mesmo com o gatilho limitado,
--    authz.public_json_sync reescreve public_episode.imageUrl a partir de cover_url sempre que
--    public_episode muda. Por isso a capa horizontal vai para a chave nova public_episode.coverUrl,
--    e cover_url/imageUrl ficam como estão (idênticos ao catálogo e ao app).
--  - public_data é coluna gerada e só é recalculada quando a linha é atualizada. Só as linhas
--    atualizadas aqui ganham as chaves novas; nenhuma outra linha tem aliases ou coverUrl.
--  - Cada passo confere o número exato de linhas e aborta tudo se divergir.
begin;

-- 1. Capa horizontal de 18 episódios (chave coverUrl na projeção pública).
create or replace function authz.public_episode_json(j jsonb)
returns jsonb language sql immutable parallel safe set search_path = '' as $$
  select authz.pick(j, array['slug', 'topic', 'guest', 'guestArea', 'guestPhoto', 'role', 'imageUrl', 'coverUrl', 'episodeUrl', 'duration',
           'publishedAt', 'status', 'professionalSlugs'])
$$;

do $$
declare n integer;
begin
  update public.podcasts p set public_episode = p.public_episode || jsonb_build_object('coverUrl', v.cover)
  from (values
    ('fisioterapia-pelvica-gabriela-araujo', '/podcast/gabriela-araujo-fisioterapia-pelvica-horizontal.png'),
    ('estetica-regenerativa-patricia-terra', '/podcast/patricia-terra-estetica-regenerativa-horizontal.png'),
    ('endocrinologia-simone-mota-bonisson', '/podcast/simone-bonisson-endocrinologia-horizontal.png'),
    ('radiologia-odontologica', '/podcast/radiologia-odontologica.jpg'),
    ('implantodontia-livia-pereira', '/podcast/implantodontia-livia-pereira.jpg'),
    ('blefaroplastia-mirian-sansoni', '/podcast/blefaroplastia-mirian-sansoni.jpg'),
    ('medicalizacao-da-vida-daniela-melo', '/podcast/medicalizacao-da-vida-daniela-melo.jpg'),
    ('vinculos-afetivos-cintia-bonisson', '/podcast/vinculos-afetivos-cintia-bonisson.jpg'),
    ('dermatologia-sem-filtro-gabriela-oliveira', '/podcast/dermatologia-sem-filtro-gabriela-oliveira.jpg'),
    ('fisioterapia-respiratoria-ivana-rezende', '/podcast/fisioterapia-respiratoria-ivana-rezende.jpg'),
    ('respiracao-na-infancia-nayara-garcia', '/podcast/respiracao-na-infancia-nayara-garcia.jpg'),
    ('vida-saudavel-na-pratica-daisy-faria', '/podcast/vida-saudavel-na-pratica-daisy-faria.jpg'),
    ('ortodontia-atraves-das-geracoes-lopes-soares', '/podcast/ortodontia-atraves-das-geracoes-lopes-soares.jpg'),
    ('oftalmologia-sergio-paulo', '/podcast/sergio-paulo-oftalmologia.jpg'),
    ('ginecologia-sem-tabu-larissa-vaz', '/podcast/larissa-vaz-ginecologia.jpg'),
    ('ortodontia-idade-certa-karla-soares', '/podcast/karla-soares-ortodontia.jpg'),
    ('terapia-regenerativa-diego-mota-fernandes', '/podcast/diego-mota-fernandes-terapia-regenerativa.jpg'),
    ('cirurgia-refrativa-paulo-henrique-faria', '/podcast/paulo-henrique-faria-cirurgia-refrativa.jpg')
  ) v(slug, cover)
  where p.slug = v.slug;
  get diagnostics n = row_count;
  if n <> 18 then raise exception 'Capas de podcast: esperadas 18 linhas, atualizadas %', n; end if;
end $$;

-- 2. Apelido de busca (aliases passa a fazer parte da projeção pública do profissional).
create or replace function authz.public_professional_json(j jsonb)
returns jsonb language sql immutable parallel safe set search_path = '' as $$
  select authz.pick(j, array['slug', 'name', 'city', 'profession', 'professionLabel', 'specialty', 'registration', 'summary',
           'services', 'audience', 'education', 'insuranceInfo', 'imageUrl', 'hasRealPhoto', 'initials', 'verified',
           'confirmedAt', 'canonicalUrl', 'organization', 'primaryPhone', 'primaryPhoneLabel', 'primaryWhats', 'primaryMapHref', 'aliases'])
    || jsonb_strip_nulls(jsonb_build_object(
         'locations', authz.pick_array(j -> 'locations', array['name', 'address', 'phone', 'phoneLabel', 'mapHref', 'whatsappHref', 'organizationSlug']),
         'podcast', case when jsonb_typeof(j -> 'podcast') = 'object' then authz.pick(j -> 'podcast', array['episodeUrl', 'guest', 'role', 'topic']) end))
$$;

do $$
declare n integer;
begin
  update public.professionals set public_profile = public_profile || '{"aliases": ["Dr. Matheus Sansoni"]}'::jsonb
  where slug = 'dr-matheus-lopes-sansoni-cirurgia-piumhi';
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'Apelido: esperada 1 linha, atualizadas %', n; end if;

  -- 3. Site do profissional: só a coluna interna; não entra no perfil público.
  update public.professionals set website = 'https://www.nucleodeintegracaopelvica.com.br/gabriela-araujo'
  where slug = 'gabriela-araujo-fisioterapia-pelvica-piumhi' and website is null;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'Site: esperada 1 linha, atualizadas %', n; end if;
end $$;

-- 4. Ordem de exibição dos profissionais, igual à ordem atual do portal.
alter table public.professionals add column display_order integer
  constraint professionals_display_order_positive check (display_order > 0);

do $$
declare n integer;
begin
  update public.professionals p set display_order = v.pos
  from (values
    ('dr-wallace-costa-mota-clinica-medica-piumhi', 1), ('dr-gabriel-wobeto-clinica-medica-piumhi', 2), ('dr-paulo-henrique-faria-silva-oftalmologia-piumhi', 3),
    ('dr-diego-mota-fernandes-ortopedia-piumhi', 4), ('dr-wenner-terra-freitas-otorrinolaringologia-piumhi', 5), ('dr-elton-henrique-alves-cardiologia-piumhi', 6),
    ('dr-everton-arantes-melo-cardiologia-piumhi', 7), ('dra-wanessa-dornela-de-oliveira-otorrinolaringologia-piumhi', 8), ('dr-wagner-de-oliveira-dornela-pediatria-piumhi', 9),
    ('dr-jose-antonio-dias-dermatologia-piumhi', 10), ('dra-gabriela-rezende-odontologia-piumhi', 11), ('dr-gilson-oliveira-implantodontia-piumhi', 12),
    ('dr-goncalo-da-rocha-rolla-odontologia-piumhi', 13), ('adenilson-leandro-ortodontia-piumhi', 14), ('dra-franceliz-moleta-odontologia-piumhi', 15),
    ('giuliano-souza-fisioterapia-piumhi', 16), ('giovanna-oliveira-beraldo-fisioterapia-piumhi', 17), ('marisa-de-fatima-ferreira-fisioterapia-piumhi', 18),
    ('jaqueline-viana-modesto-psicologia-piumhi', 19), ('cristina-sansoni-psicologia-piumhi', 20), ('amanda-morais-psicologia-piumhi', 21),
    ('kelly-cristina-do-prado-psicologia-piumhi', 22), ('erika-costa-psicologia-piumhi', 23), ('sandra-siris-faria-psicologia-piumhi', 24),
    ('joao-paulo-soares-psicologia-piumhi', 25), ('karina-honorio-psicologia-piumhi', 26), ('debora-araujo-sulzbacher-psicologia-piumhi', 27),
    ('maria-isabel-de-melo-psicologia-piumhi', 28), ('jaqueline-dias-silva-psicologia-piumhi', 29), ('elisangela-lima-psicologia-piumhi', 30),
    ('clarissa-freitas-psicologia-piumhi', 31), ('aldo-jose-costa-psicologia-piumhi', 32), ('jose-ferreira-leite-psicologia-piumhi', 33),
    ('sandra-cristina-goncalves-psicologia-piumhi', 34), ('jaine-reis-psicologia-piumhi', 35), ('dra-wanessa-terra-nutricao-piumhi', 36),
    ('dra-graziele-paiz-clinica-medica-piumhi', 37), ('julia-augusta-oliveira-lopes-fonoaudiologia-piumhi', 38), ('dr-gabriel-tavares-pediatria-piumhi', 39),
    ('bruna-lopes-fisioterapia-piumhi', 40), ('dr-andre-fares-dias-angiologia-piumhi', 41), ('dra-ludimila-souza-endocrinologia-piumhi', 42),
    ('dr-jose-luiz-da-costa-neto-clinica-medica-piumhi', 43), ('dr-bernardo-guimaraes-maia-anestesiologia-piumhi', 44), ('dr-samuel-de-oliveira-falcucci-anestesiologia-piumhi', 45),
    ('dr-silvio-cesar-mastologia-piumhi', 46), ('dra-gabriela-goncalves-de-oliveira-dermatologia-piumhi', 47), ('dr-sergio-medeiros-urologia-piumhi', 48),
    ('dr-rogerio-castro-reis-reumatologia-piumhi', 49), ('miriam-terra-garcia-lopes-psicologia-piumhi', 50), ('dr-gabriel-gueba-ginecologia-piumhi', 51),
    ('dra-laura-gomes-machado-pneumologia-piumhi', 52), ('dr-luis-gustavo-belizario-xavier-radiologia-piumhi', 53), ('dra-fernanda-piazza-endocrinologia-piumhi', 54),
    ('dra-lorrane-moura-generalista-piumhi', 55), ('dra-melissa-lopes-batista-medicina-do-trabalho-piumhi', 56), ('dr-ronaldo-saint-martin-ferreira-ortodontia-piumhi', 57),
    ('dr-humberto-leite-ginecologia-piumhi', 58), ('ivana-mara-de-oliveira-rezende-fisioterapia-piumhi', 59), ('nayara-garcia-pediatria-pneumologia-infantil-piumhi', 60),
    ('daisy-cristina-de-faria-nutricao-piumhi', 61), ('reinaldo-lopes-soares-ortodontia-piumhi', 62), ('victor-lopes-soares-ortodontia-piumhi', 63),
    ('karla-soares-lopes-teixeira-ortodontia-piumhi', 64), ('dr-lucas-camargos-silva-felix-clinica-geral-piumhi', 65), ('dr-hildebrando-rosa-junior-endocrinologia-piumhi', 66),
    ('dra-maria-alcantara-de-oliveira-cirurgia-geral-piumhi', 67), ('dr-gil-cesar-paiva-otorrinolaringologia-piumhi', 68), ('dr-jose-maria-veiga-azzi-radiologia-piumhi', 69),
    ('dr-renato-antonio-soares-lima-medicina-de-familia-piumhi', 70), ('dra-amanda-s-matos-generalista-piumhi', 71), ('dr-arthur-santos-rezende-melo-generalista-piumhi', 72),
    ('dr-saulo-rosa-ferreira-psiquiatria-piumhi', 73), ('dr-rodrigo-lana-martins-clinica-geral-piumhi', 74), ('dra-renata-oliveira-prado-odontologia-piumhi', 75),
    ('dra-ana-paula-soares-salviano-odontologia-piumhi', 76), ('dra-luisa-polcaro-odontologia-piumhi', 77), ('roseli-soares-terra-odontologia-piumhi', 78),
    ('dra-keila-faria-odontologia-piumhi', 79), ('philippe-andrade-nutricao-piumhi', 80), ('luana-cassini-nutricao-piumhi', 81),
    ('dayse-mara-rodrigues-nutricao-piumhi', 82), ('deborah-faria-de-moura-psicologia-piumhi', 83), ('luana-pessoa-costa-psicologia-piumhi', 84),
    ('dr-paulo-dos-reis-jardim-ortopedia-piumhi', 85), ('dr-messias-eustaquio-faria-alergologia-piumhi', 86), ('dr-hiago-antunis-silva-neurologia-piumhi', 87),
    ('dr-matheus-fonseca-cirurgia-geral-piumhi', 88), ('dr-gustavo-sansoni-soares-ortopedia-piumhi', 89), ('dr-marcelo-messias-lopes-pediatria-piumhi', 90),
    ('dra-saygra-batista-sousa-pediatria-piumhi', 91), ('dr-cesar-francisco-batista-pediatria-piumhi', 92), ('dr-jose-vaz-lara-pediatria-piumhi', 93),
    ('dr-edson-antonio-julio-pediatria-piumhi', 94), ('dr-eduardo-belizario-xavier-pediatria-piumhi', 95), ('dr-nelson-soares-de-melo-oftalmologia-piumhi', 96),
    ('dr-luiz-felipe-bittencourt-eluf-medicina-do-trabalho-piumhi', 97), ('dr-joao-batista-soares-clinica-geral-piumhi', 98), ('dr-wesley-da-costa-mota-medicina-do-trabalho-piumhi', 99),
    ('dr-ivo-de-andrade-generalista-piumhi', 100), ('dr-itamar-lopes-da-cunha-anestesiologia-piumhi', 101), ('dra-raiza-luna-peixoto-anestesiologia-piumhi', 102),
    ('dr-kenio-da-costa-lopes-medicina-de-familia-piumhi', 103), ('dr-heraldo-francisco-costa-ginecologia-piumhi', 104), ('dra-mirian-sansoni-oftalmologia-piumhi', 105),
    ('dr-rodrigo-terra-lasmar-ortopedia-piumhi', 106), ('cristiane-rezende-oliveira-endodontia-piumhi', 107), ('cynthia-teixeira-de-oliveira-valerio-psicologia-piumhi', 108),
    ('dr-roberto-de-oliveira-santos-oftalmologia-piumhi', 109), ('dr-alvaro-ribeiro-vaz-de-faria-oftalmologia-piumhi', 110), ('dr-nicollas-nunes-rabelo-neurologia-neurocirurgia-piumhi', 111),
    ('maria-carolina-tome-moura-terapia-ocupacional-piumhi', 112), ('katia-aparecida-soares-enfermagem-piumhi', 113), ('dr-christopher-goncalves-clinica-medica-piumhi', 114),
    ('dr-jose-teodoro-alves-neto-cardiologia-piumhi', 115), ('dr-luis-augusto-rodrigues-cardiologia-piumhi', 116), ('dr-arthur-costa-mota-oftalmologia-piumhi', 117),
    ('dra-lucia-alves-da-silva-lara-ginecologia-piumhi', 118), ('dr-decio-amaral-faria-ginecologia-piumhi', 119), ('dr-gustavo-craide-ortopedia-piumhi', 120),
    ('dr-joao-de-oliveira-terra-junior-ortopedia-piumhi', 121), ('dr-angelo-gualberto-de-macedo-cirurgia-geral-piumhi', 122), ('dr-antonio-carlos-de-faria-cirurgia-geral-piumhi', 123),
    ('dr-adir-batista-medicina-do-trabalho-piumhi', 124), ('dr-marcelo-aparecido-pereira-medicina-do-trabalho-piumhi', 125), ('dra-fernanda-helena-craide-dermatologia-piumhi', 126),
    ('dra-julia-amelia-ricci-dermatologia-piumhi', 127), ('dra-adriana-correa-diniz-dermatologia-piumhi', 128), ('dr-vinicius-costa-mota-dermatologia-piumhi', 129),
    ('talitha-cristina-da-silva-psicologia-piumhi', 130), ('gabriela-araujo-fisioterapia-pelvica-piumhi', 131), ('patricia-terra-odontologia-piumhi', 132),
    ('dra-simone-mota-bonisson-endocrinologia-piumhi', 133), ('rodrigo-soares-costa-radiologia-piumhi', 134), ('livia-pereira-implantodontia-piumhi', 135),
    ('daniela-melo-farmacia-piumhi', 136), ('cintia-bonisson-psicanalise-piumhi', 137), ('dr-marcio-alves-da-cruz-junior-neurologia-piumhi', 138),
    ('dr-sergio-paulo-mota-soares-oftalmologia-piumhi', 139), ('dra-larissa-vaz-ginecologia-piumhi', 140), ('dr-gesse-antonio-barrios-de-jesus-radiologia-piumhi', 141),
    ('dr-gilson-antonio-barrios-de-jesus-radiologia-piumhi', 142), ('dr-humberto-franca-ferreira-radiologia-piumhi', 143), ('dr-matheus-lopes-sansoni-cirurgia-piumhi', 144),
    ('adriana-oliveira-psicologia-piumhi', 145), ('dra-fernanda-mesquita-odontologia-piumhi', 146), ('dr-andre-luiz-da-silva-clinica-geral-piumhi', 147),
    ('dr-lancaster-de-souza-ortopedia-piumhi', 148), ('dr-jose-orlando-da-silva-pereira-urologia-piumhi', 149), ('dra-thayna-camargo-odontologia-piumhi', 150)
  ) v(slug, pos)
  where p.slug = v.slug;
  get diagnostics n = row_count;
  if n <> 150 then raise exception 'Ordem: esperadas 150 linhas, atualizadas %', n; end if;
end $$;

grant select (display_order) on public.professionals to anon;

create or replace view public.public_professionals with (security_invoker = true, security_barrier = true) as
  select p.id, p.slug, c.slug as city_slug, p.featured, p.featured_kind, p.public_data as data,
    coalesce((select array_agg(s.slug order by s.slug) from public.professional_specialties ps
              join public.specialties s on s.id = ps.specialty_id where ps.professional_id = p.id), '{}') as specialty_slugs,
    p.display_order
  from public.professionals p left join public.cities c on c.id = p.city_id
  where p.published and p.editorial_status = 'published';

commit;
