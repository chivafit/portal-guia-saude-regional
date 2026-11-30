// Etapa 15: cada pessoa vê e altera só os próprios favoritos; limite de 200. Postgres isolado (PGlite).
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

const db = new PGlite();
const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const as = async (user) => { await db.query("reset role"); await db.query("select set_config('test.actor', $1, false)", [user]); await db.query("set role authenticated"); };

try {
  await db.exec(`
    create role anon; create role authenticated;
    create schema auth; create schema authz;
    grant usage on schema auth, authz to anon, authenticated;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.actor', true), '')::uuid $$;
    create function authz.is_active_user(p uuid) returns boolean language sql stable as $$ select p is not null $$;
    insert into auth.users values ('${A}'), ('${B}');
  `);
  await db.exec(await readFile(new URL("../supabase/migrations/20261203100000_etapa15_favoritos.sql", import.meta.url), "utf8"));

  await db.query("set role anon");
  await assert.rejects(db.query("select * from public.user_favorites"), { code: "42501" });

  await as(A);
  await db.query(`insert into user_favorites (slug, data) values ('dra-ana', '{"name":"Dra. Ana"}'), ('dr-bruno', '{"name":"Dr. Bruno"}')`);
  await db.query("insert into user_favorites (slug) values ('dra-ana') on conflict (user_id, slug) do nothing");
  await assert.rejects(db.query(`insert into user_favorites (user_id, slug) values ('${B}', 'x')`), { code: "42501" });
  await assert.rejects(db.query("insert into user_favorites (slug) values ('../hack')"), { code: "23514" });
  assert.equal((await db.query("select count(*)::int n from user_favorites")).rows[0].n, 2);
  await assert.rejects(db.query("update user_favorites set slug = 'outro'"), { code: "42501" });

  await as(B);
  assert.equal((await db.query("select count(*)::int n from user_favorites")).rows[0].n, 0, "B não vê os favoritos de A");
  await db.query("delete from user_favorites"); // não apaga os de A
  await as(A);
  assert.equal((await db.query("select count(*)::int n from user_favorites")).rows[0].n, 2);
  await db.query("delete from user_favorites where slug = 'dr-bruno'");
  assert.equal((await db.query("select count(*)::int n from user_favorites")).rows[0].n, 1);

  await db.query("insert into user_favorites (slug) select 'p-' || g from generate_series(1, 199) g");
  await assert.rejects(db.query("insert into user_favorites (slug) values ('mais-um')"), { code: "23514" });

  console.log("Etapa 15: favoritos só da própria conta, sem alteração, com limite de 200.");
} finally {
  await db.close();
}
