import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { articles, magazineEditions, organizations } from "../lib/data";
import { applyEditorialOrder, applyOrganizationDates, type PublicEditorialMetadata } from "../lib/public-editorial-metadata";

const migration = "20261130101000_public_editorial_metadata.sql";
const db = new PGlite();
const sql = (path: string) => readFile(new URL(`../${path}`, import.meta.url), "utf8");

try {
  await db.exec(await sql("supabase/tests/fixtures/etapa10_editorial_metadata.sql"));
  for (const { slug } of articles) await db.query("insert into articles (slug) values ($1)", [slug]);
  for (const { slug } of organizations) await db.query("insert into organizations (slug) values ($1)", [slug]);

  // Values audited in Supabase. Deliberately insert out of display order.
  for (const order of [1, 2, 4, 6, 8, 9, 10, 11, 12, 13, 14]) {
    await db.query("insert into magazines values ($1, $2)", [`${order}a-edicao`, order]);
  }

  const parentRows = async (database = db) => (await database.query(`
    select 'article' as entity, slug, to_jsonb(a) as data from articles a
    union all select 'organization', slug, to_jsonb(o) from organizations o
    order by 1, 2
  `)).rows;
  const original = await parentRows();
  const backup = await db.dumpDataDir();

  await db.exec(await sql(`supabase/migrations/${migration}`));
  assert.deepEqual(await parentRows(), original, "migration must leave original rows intact");

  await db.exec("set role anon");
  const source: PublicEditorialMetadata = {
    articles: (await db.query<PublicEditorialMetadata["articles"][number]>(
      "select slug, editorial_position as position from public_article_positions order by slug",
    )).rows,
    magazines: (await db.query<PublicEditorialMetadata["magazines"][number]>(
      "select slug, sort_order as position from public_magazines order by slug",
    )).rows,
    organizations: (await db.query<PublicEditorialMetadata["organizations"][number]>(
      "select slug, public_updated_on::text as date from public_organization_update_dates order by slug",
    )).rows,
  };
  assert.equal(source.articles.filter(item => item.position !== null).length, 11);
  assert.equal(source.magazines.length, 11);
  assert.equal(source.organizations.filter(item => item.date !== null).length, 9);
  assert.deepEqual(applyEditorialOrder(articles, "articles", source), articles);
  assert.deepEqual(applyEditorialOrder(magazineEditions, "magazines", source), magazineEditions);
  assert.deepEqual(applyOrganizationDates(organizations, source), organizations);
  await assert.rejects(db.query("select last_verified_at from organizations"), { code: "42501" });
  await assert.rejects(db.query("select * from articles"), { code: "42501" });
  await assert.rejects(db.query("update article_editorial_positions set editorial_position = 2"), { code: "42501" });
  await assert.rejects(db.query("insert into organization_public_update_dates values (gen_random_uuid(), current_date)"), { code: "42501" });

  await db.exec(`
    reset role;
    update articles set published = false, editorial_status = 'draft'
      where slug = 'prevencao-na-rotina';
    update organizations set archived_at = now(), editorial_status = 'archived'
      where slug = 'clinapsi-piumhi';
    set role anon;
  `);
  assert.equal((await db.query("select * from public_article_positions")).rows.length, 10);
  assert.equal((await db.query("select * from article_editorial_positions")).rows.length, 10);
  assert.equal((await db.query("select * from public_organization_update_dates")).rows.length, organizations.length - 1);
  assert.equal((await db.query("select * from organization_public_update_dates")).rows.length, 8);

  await db.exec("reset role; set role authenticated");
  assert.equal((await db.query("select * from public_article_positions")).rows.length, 0);
  assert.equal((await db.query("select * from public_organization_update_dates")).rows.length, 0);
  await db.exec("reset role; set role editor");
  assert.equal((await db.query("select * from public_article_positions")).rows.length, 10);
  assert.equal((await db.query("select * from public_organization_update_dates")).rows.length, organizations.length - 1);
  await assert.rejects(db.query("delete from organization_public_update_dates"), { code: "42501" });

  await db.exec("reset role");
  const beforeRollback = await parentRows();
  await db.exec(await sql(`supabase/rollback/${migration}`));
  assert.deepEqual(await parentRows(), beforeRollback);
  await db.exec("set role anon");
  assert.equal((await db.query("select * from public_articles")).rows.length, 10);
  assert.equal((await db.query("select * from public_organizations")).rows.length, organizations.length - 1);
  await assert.rejects(db.query("select * from public_article_positions"), { code: "42P01" });

  // Reopen the pre-migration backup in a separate synthetic instance.
  const restored = new PGlite({ loadDataDir: backup });
  try {
    assert.deepEqual(await parentRows(restored), original);
    assert.deepEqual((await restored.query(
      "select to_regclass('public.public_article_positions') as projection",
    )).rows, [{ projection: null }]);
    await restored.exec("set role anon");
    assert.equal((await restored.query("select * from public_articles")).rows.length, articles.length);
    await assert.rejects(restored.query("select last_verified_at from organizations"), { code: "42501" });
  } finally {
    await restored.close();
  }

  if (process.argv[2]) await writeFile(process.argv[2], `${JSON.stringify(source, null, 2)}\n`);
  console.log("Projeção anônima, ordenação, datas, RLS, rollback e restauração sintética validados no Postgres isolado.");
} finally {
  await db.close();
}
