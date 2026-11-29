begin;

create table public.article_editorial_positions (
  article_id uuid primary key references public.articles (id) on delete cascade,
  editorial_position integer not null check (editorial_position > 0)
);
create table public.organization_public_update_dates (
  organization_id uuid primary key references public.organizations (id) on delete cascade,
  public_updated_on date not null
);

insert into public.article_editorial_positions (article_id, editorial_position)
select a.id, seed.position
from public.articles a join (values
  ('radiologia-odontologica-diagnostico', 1),
  ('fisioterapia-respiratoria-quando-buscar', 2),
  ('cuidados-com-a-pele-dermatologia', 3),
  ('vida-saudavel-pequenas-mudancas', 4),
  ('respiracao-na-infancia-sinais', 5),
  ('implantodontia-reabilitacao-oral', 6),
  ('uso-consciente-de-medicamentos', 7),
  ('vinculos-afetivos-saude-mental', 8),
  ('terapia-regenerativa-lesoes', 9),
  ('cirurgia-refrativa-enxergar-sem-oculos', 10),
  ('prevencao-na-rotina', 11)
) as seed(slug, position) on a.slug = seed.slug;

insert into public.organization_public_update_dates (organization_id, public_updated_on)
select o.id, seed.updated_on
from public.organizations o join (values
  ('recuperarte-fisioterapia-estetica-piumhi', date '2026-09-09'),
  ('life-mais-fisioterapia-pilates-piumhi', date '2026-09-09'),
  ('clinica-priorizze-piumhi', date '2026-09-09'),
  ('michelle-freire-pilates-fisioterapia-piumhi', date '2026-09-09'),
  ('pulmocardio-fisioterapia-piumhi', date '2026-09-09'),
  ('borboletando-piumhi', date '2026-09-10'),
  ('ws-medicos-piumhi', date '2026-09-10'),
  ('orthoclinicas-piumhi', date '2026-09-10'),
  ('clinapsi-piumhi', date '2026-09-10')
) as seed(slug, updated_on) on o.slug = seed.slug;

-- The parent policies still apply inside these invoker checks.
alter table public.article_editorial_positions enable row level security;
alter table public.organization_public_update_dates enable row level security;

revoke all on public.article_editorial_positions, public.organization_public_update_dates from public, anon, authenticated;
grant select on public.article_editorial_positions, public.organization_public_update_dates to anon, authenticated;

create policy public_read on public.article_editorial_positions for select to anon, authenticated
using (exists (
  select 1 from public.articles a
  where a.id = article_id and a.published and a.editorial_status = 'published'
));

create policy public_read on public.organization_public_update_dates for select to anon, authenticated
using (exists (
  select 1 from public.organizations o
  where o.id = organization_id and o.published and o.editorial_status = 'published'
));

create view public.public_article_positions with (security_invoker = true, security_barrier = true) as
select a.slug, p.editorial_position
from public.public_articles a
left join public.article_editorial_positions p on a.id = p.article_id;

create view public.public_organization_update_dates with (security_invoker = true, security_barrier = true) as
select o.slug, d.public_updated_on
from public.public_organizations o
left join public.organization_public_update_dates d on o.id = d.organization_id;

revoke all on public.public_article_positions, public.public_organization_update_dates from public, anon, authenticated;
grant select on public.public_article_positions, public.public_organization_update_dates to anon, authenticated;

commit;
