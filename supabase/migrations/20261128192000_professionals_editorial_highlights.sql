-- Etapa 6 — destaques editoriais de profissionais.
-- Fonte canônica: lib/featured-professionals.ts (featuredProfessionalSlugs),
-- usada pela seção "Profissionais em destaque" da página inicial.
-- É curadoria editorial, não contrato comercial: featured_kind = 'editorial'.
-- Idempotente: atualiza por slug; não altera `published` nem outros campos.

update public.professionals p
set featured = true,
    featured_kind = 'editorial'
where p.slug in (
  'cintia-bonisson-psicanalise-piumhi',
  'daisy-cristina-de-faria-nutricao-piumhi',
  'daniela-melo-farmacia-piumhi',
  'dr-diego-mota-fernandes-ortopedia-piumhi',
  'dr-marcio-alves-da-cruz-junior-neurologia-piumhi',
  'dr-paulo-henrique-faria-silva-oftalmologia-piumhi',
  'dr-sergio-paulo-mota-soares-oftalmologia-piumhi',
  'dra-gabriela-goncalves-de-oliveira-dermatologia-piumhi',
  'dra-larissa-vaz-ginecologia-piumhi',
  'dra-mirian-sansoni-oftalmologia-piumhi',
  'dra-raiza-luna-peixoto-anestesiologia-piumhi',
  'dra-simone-mota-bonisson-endocrinologia-piumhi',
  'gabriela-araujo-fisioterapia-pelvica-piumhi',
  'ivana-mara-de-oliveira-rezende-fisioterapia-piumhi',
  'jaine-reis-psicologia-piumhi',
  'karla-soares-lopes-teixeira-ortodontia-piumhi',
  'livia-pereira-implantodontia-piumhi',
  'nayara-garcia-pediatria-pneumologia-infantil-piumhi',
  'patricia-terra-odontologia-piumhi',
  'reinaldo-lopes-soares-ortodontia-piumhi',
  'rodrigo-soares-costa-radiologia-piumhi',
  'victor-lopes-soares-ortodontia-piumhi'
)
and (p.featured is distinct from true or p.featured_kind is distinct from 'editorial');

-- Destaque comercial de estabelecimento (já gravado pelo ETL a partir de
-- isFeaturedOrganization em lib/search.ts). Reafirmado aqui de forma idempotente.
update public.organizations
set featured = true, featured_kind = 'commercial'
where slug = 'drogaria-americana-piumhi'
  and (featured is distinct from true or featured_kind is distinct from 'commercial');
