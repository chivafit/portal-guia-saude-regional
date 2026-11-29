// Etapa 10 — testa a migration 20261130104000 (correções cadastrais) em Postgres embarcado,
// com os perfis e episódios exportados pelo próprio portal (out/app-data) e as funções
// e gatilhos reais de produção. Requer um build antes (npm run build:pages ou npm test).
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

const root = new URL("../", import.meta.url);
const text = (path: string) => readFile(new URL(path, root), "utf8");
const json = async (path: string) => JSON.parse(await text(path));
const db = new PGlite();

type Json = Record<string, unknown>;
type Row = { slug: string; public_data: Json; website?: string | null; cover_url?: string | null };

try {
  const profiles = Object.values((await json("out/app-data/profiles.json")).profiles) as Json[];
  const episodes = (await json("out/app-data/podcasts.json")).episodes as Json[];
  assert.equal(profiles.length, 150);
  assert.equal(episodes.length, 27);

  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create schema auth; create schema authz;
    create function auth.uid() returns uuid language sql stable as $$ select null::uuid $$;
    create function authz.has_permission(p text, c uuid) returns boolean language sql stable as $$ select false $$;
    create function authz.is_legacy_admin() returns boolean language sql stable as $$ select false $$;
    create function authz.pick(j jsonb, keys text[]) returns jsonb language sql immutable parallel safe set search_path = '' as $$
      select coalesce((select jsonb_object_agg(e.key, e.value) from jsonb_each(j) e where e.key = any (keys)), '{}'::jsonb)
      where j is not null and jsonb_typeof(j) = 'object' $$;
    create function authz.pick_array(j jsonb, keys text[]) returns jsonb language sql immutable parallel safe set search_path = '' as $$
      select case when jsonb_typeof(j) = 'array'
        then coalesce((select jsonb_agg(authz.pick(x, keys) order by n) from jsonb_array_elements(j) with ordinality t(x, n)
                       where jsonb_typeof(x) = 'object'), '[]'::jsonb)
        else null end $$;
  `);
  // Funções de projeção vigentes (iguais às de produção, conferidas em 2026-11-29).
  const layer = await text("supabase/migrations/20261130100000_public_layer.sql");
  for (const name of ["public_professional_json", "public_episode_json"]) {
    const match = layer.match(new RegExp(`create or replace function authz\\.${name}\\(j jsonb\\)[\\s\\S]*?\\$\\$;`));
    assert.ok(match, name);
    await db.exec(match[0]);
  }
  const admin = await text("supabase/migrations/20261129100000_admin_schema.sql");
  for (const name of ["editorial_sync", "public_json_sync"]) {
    const match = admin.match(new RegExp(`create or replace function authz\\.${name}\\(\\)[\\s\\S]*?end \\$\\$;`));
    assert.ok(match, name);
    await db.exec(match[0]);
  }
  await db.exec(`
    create table public.cities (id uuid primary key default gen_random_uuid(), slug text);
    insert into public.cities (slug) values ('piumhi');
    create table public.specialties (id uuid primary key default gen_random_uuid(), slug text);
    create table public.professional_specialties (professional_id uuid, specialty_id uuid);
    create table public.professionals (id uuid primary key default gen_random_uuid(), city_id uuid, slug text unique, name text,
      registration text, bio text, phone text, website text, featured boolean default false, featured_kind text,
      published boolean default false, editorial_status text default 'draft', archived_at timestamptz, updated_at timestamptz,
      updated_by uuid, public_profile jsonb,
      public_data jsonb generated always as (authz.public_professional_json(public_profile)) stored);
    create table public.podcasts (id uuid primary key default gen_random_uuid(), slug text unique, title text, guest text,
      description text, duration text, media_url text, cover_url text, published_on date,
      published boolean default false, editorial_status text default 'draft', archived_at timestamptz, updated_at timestamptz,
      updated_by uuid, public_episode jsonb,
      public_data jsonb generated always as (authz.public_episode_json(public_episode)) stored);
    create view public.public_professionals with (security_invoker = true, security_barrier = true) as
      select p.id, p.slug, c.slug as city_slug, p.featured, p.featured_kind, p.public_data as data,
        coalesce((select array_agg(s.slug order by s.slug) from public.professional_specialties ps
                  join public.specialties s on s.id = ps.specialty_id where ps.professional_id = p.id), '{}') as specialty_slugs
      from public.professionals p left join public.cities c on c.id = p.city_id
      where p.published and p.editorial_status = 'published';
    grant usage on schema public, authz to anon;
    grant select (id, slug, city_id, name, featured, featured_kind, published, editorial_status, public_data) on public.professionals to anon;
    grant select on public.cities, public.specialties, public.professional_specialties to anon;
    grant select on public.public_professionals to anon, authenticated;
  `);
  for (const p of profiles) {
    await db.query(`insert into public.professionals (city_id, slug, name, registration, bio, phone, public_profile)
      values ((select id from public.cities), $1, $2, $3, $4, $5, $6)`,
      [p.slug, p.name, p.registration || null, p.summary || null, p.primaryPhone || null, p]);
  }
  for (const e of episodes) {
    await db.query(`insert into public.podcasts (slug, title, guest, description, duration, media_url, cover_url, published_on, public_episode)
      values ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [e.slug, e.topic, e.guest || null, e.topic, e.duration || null, e.episodeUrl || null, e.imageUrl || null, e.publishedAt || null, e]);
  }
  // Gatilhos como em produção hoje; depois, a limitação do Codex (20261130103000).
  for (const triggerTable of ["professionals", "podcasts"]) {
    await db.exec(`create trigger editorial_sync before insert or update on public.${triggerTable} for each row execute function authz.editorial_sync();
      create trigger public_json_sync before insert or update on public.${triggerTable} for each row execute function authz.public_json_sync();`);
  }
  // A migration do Codex também recria os gatilhos de organizations, articles e magazines: tabelas mínimas bastam.
  await db.exec(`create table public.organizations (id uuid primary key default gen_random_uuid(), public_record jsonb, name text, slug text, category text,
      phone text, address text, whatsapp text, website text, hours text, summary text, services text[]);
    create table public.articles (id uuid primary key default gen_random_uuid(), public_article jsonb, title text, slug text, excerpt text, author text, author_role text, category text);
    create table public.magazines (id uuid primary key default gen_random_uuid(), public_edition jsonb, title text, slug text, description text, year int);
    create trigger public_json_sync before insert or update on public.organizations for each row execute function authz.public_json_sync();
    create trigger public_json_sync before insert or update on public.articles for each row execute function authz.public_json_sync();
    create trigger public_json_sync before insert or update on public.magazines for each row execute function authz.public_json_sync();`);
  await db.exec(await text("supabase/migrations/20261130103000_scope_public_json_sync.sql"));
  // Linha de base: a projeção do banco é igual ao que o portal exporta.
  const snapshot = async () => ({
    professionals: new Map((await db.query<Row>("select slug, public_data, website from public.professionals")).rows.map((r) => [r.slug, r])),
    podcasts: new Map((await db.query<Row>("select slug, public_data, cover_url from public.podcasts")).rows.map((r) => [r.slug, r])),
  });
  const before = await snapshot();

  await db.exec(await text("supabase/migrations/20261130104000_catalog_corrections.sql"));
  const after = await snapshot();

  // 1. Capas: 18 episódios ganham coverUrl; imageUrl, cover_url e o resto não mudam.
  const catalogCovers = new Map(episodes.map((e) => [e.slug, e.imageUrl]));
  let covered = 0;
  for (const [slug, row] of after.podcasts) {
    const old = before.podcasts.get(slug)!;
    const { coverUrl, ...rest } = row.public_data;
    assert.deepEqual(rest, old.public_data, `podcast ${slug}: só coverUrl pode mudar`);
    assert.equal(row.public_data.imageUrl ?? null, catalogCovers.get(slug) ?? null, `podcast ${slug}: imageUrl igual ao app`);
    assert.equal(row.cover_url, old.cover_url);
    if (coverUrl) { covered += 1; assert.match(String(coverUrl), /^\/podcast\//); }
  }
  assert.equal(covered, 18);

  // 2 e 3. Profissionais: só o apelido entra na projeção; o site fica fora dela.
  for (const [slug, row] of after.professionals) {
    const old = before.professionals.get(slug)!;
    const { aliases, ...rest } = row.public_data;
    assert.deepEqual(rest, old.public_data, `profissional ${slug}: só aliases pode mudar`);
    if (slug === "dr-matheus-lopes-sansoni-cirurgia-piumhi") assert.deepEqual(aliases, ["Dr. Matheus Sansoni"]);
    else assert.equal(aliases, undefined);
    assert.equal("website" in row.public_data, false);
  }
  assert.equal(after.professionals.get("gabriela-araujo-fisioterapia-pelvica-piumhi")!.website, "https://www.nucleodeintegracaopelvica.com.br/gabriela-araujo");

  // 4. Ordem 1..150 igual à do export e visível ao anônimo pela view (após publicação).
  const order = (await db.query<{ slug: string }>("select slug from public.professionals order by display_order")).rows.map((r) => r.slug);
  assert.deepEqual(order, profiles.map((p) => p.slug));
  await assert.rejects(db.query("update public.professionals set display_order = 0 where slug = $1", [order[0]]), { code: "23514" });
  const status = (await db.query<{ n: number }>("select count(*)::int n from public.professionals where published or editorial_status <> 'draft'")).rows[0];
  assert.equal(status.n, 0, "nada publicado");
  await db.exec(`update public.professionals set editorial_status = 'published' where slug = '${order[0]}'; set role anon`);
  const visible = (await db.query<{ slug: string; display_order: number }>("select slug, display_order from public.public_professionals")).rows;
  assert.deepEqual(visible, [{ slug: order[0], display_order: 1 }]);
  await db.exec(`reset role; update public.professionals set editorial_status = 'draft' where slug = '${order[0]}'`);

  // Publicação simulada (somente nesta cópia) com o gatilho limitado: a mudança de status não
  // reescreve a projeção, inclusive no episódio sem imagem (neurologia-marcio-jr).
  const prePublish = await snapshot();
  await db.exec("update public.podcasts set editorial_status = 'published'; update public.professionals set editorial_status = 'published'");
  const published = await snapshot();
  for (const [slug, row] of published.podcasts) assert.deepEqual(row.public_data, prePublish.podcasts.get(slug)!.public_data, `publicar ${slug}`);
  for (const [slug, row] of published.professionals) assert.deepEqual(row.public_data, prePublish.professionals.get(slug)!.public_data, `publicar ${slug}`);
  assert.equal(published.podcasts.get("neurologia-marcio-jr")!.public_data.imageUrl, undefined);
  await db.exec("set role anon");
  assert.equal((await db.query("select 1 from public.public_professionals")).rows.length, 150);
  await db.exec("reset role; update public.podcasts set editorial_status = 'draft'; update public.professionals set editorial_status = 'draft'");

  // Reversão: volta à projeção e às colunas originais.
  // Reproduce the managed database's permissive defaults for newly created views.
  await db.exec("alter default privileges in schema public grant all on tables to anon, authenticated");
  await db.exec(await text("supabase/rollback/20261130104000_catalog_corrections.sql"));
  const rollbackAcl = await db.query<{ owner: string; select_anon: boolean; write_anon: boolean; write_authenticated: boolean }>(`
    select pg_get_userbyid(relowner) as owner,
      has_table_privilege('anon', oid, 'SELECT') as select_anon,
      has_table_privilege('anon', oid, 'INSERT,UPDATE,DELETE') as write_anon,
      has_table_privilege('authenticated', oid, 'INSERT,UPDATE,DELETE') as write_authenticated
    from pg_class where oid = 'public.public_professionals'::regclass
  `);
  assert.deepEqual(rollbackAcl.rows, [{ owner: "postgres", select_anon: true, write_anon: false, write_authenticated: false }]);
  const reverted = await snapshot();
  for (const [slug, row] of reverted.podcasts) assert.deepEqual(row.public_data, before.podcasts.get(slug)!.public_data, slug);
  for (const [slug, row] of reverted.professionals) {
    assert.deepEqual(row.public_data, before.professionals.get(slug)!.public_data, slug);
    assert.equal(row.website, before.professionals.get(slug)!.website, slug);
  }
  assert.equal((await db.query("select 1 from information_schema.columns where table_name = 'professionals' and column_name = 'display_order'")).rows.length, 0);
  await db.exec("set role anon");
  assert.equal((await db.query("select * from public.public_professionals")).rows.length, 0);
  await db.exec("reset role");

  // O gatilho limitado (Codex) ainda sincroniza a data do episódio quando só published_on muda.
  await db.exec("update public.podcasts set published_on = date '2026-11-02' where slug = 'neurologia-marcio-jr'");
  const dated = (await db.query<Row>("select slug, public_data from public.podcasts where slug = 'neurologia-marcio-jr'")).rows[0];
  assert.equal(dated.public_data.publishedAt, "2026-11-02");

  console.log("Correções cadastrais validadas sobre o gatilho limitado do Codex: 18 capas, apelido, site, ordem 1–150, projeção inalterada fora delas, publicação sem reescrita (inclusive neurologia) e reversão.");
} finally {
  await db.close();
}
