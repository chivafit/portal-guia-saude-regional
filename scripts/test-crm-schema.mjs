import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

const db = new PGlite();
const sql = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");
const firstUser = "11111111-1111-4111-8111-111111111111";
const secondUser = "22222222-2222-4222-8222-222222222222";

try {
  await db.exec(`
    create role anon;
    create role authenticated;
    create schema auth;
    create schema authz;
    create table auth.users (id uuid primary key);
    create table public.advertisers (id uuid primary key);
    create table public.commercial_contracts (
      id uuid primary key,
      advertiser_id uuid not null references public.advertisers
    );
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('test.actor', true), '')::uuid $$;
    create function authz.has_permission(p text) returns boolean language sql stable as
      $$ select p = current_setting('test.permission', true) $$;
    grant usage on schema auth, authz to anon, authenticated;
    insert into auth.users values ('${firstUser}'), ('${secondUser}');
  `);
  const adminSchema = await sql("supabase/migrations/20261129100000_admin_schema.sql");
  const touchFunction = adminSchema.match(/create or replace function authz\.touch_row\(\)[\s\S]*?end \$\$;/i);
  assert.ok(touchFunction, "Função authz.touch_row encontrada na migration do painel");
  await db.exec(touchFunction[0]);
  await db.exec(await sql("docs/etapa12/crm-schema.proposed.sql"));

  const advertiserA = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const advertiserB = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
  const contract = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
  await db.query("insert into advertisers values ($1), ($2)", [advertiserA, advertiserB]);
  await db.query("insert into commercial_contracts values ($1, $2)", [contract, advertiserA]);

  await db.exec("set role anon");
  await assert.rejects(db.query("select * from crm_opportunities"), { code: "42501" });
  await db.exec("reset role; set role authenticated");
  await assert.rejects(db.query("insert into crm_opportunities (name) values ('Teste')"), { code: "42501" });

  await db.query("select set_config('test.permission', 'commercial.manage', false), set_config('test.actor', $1, false)", [firstUser]);
  const { rows: [created] } = await db.query(
    "insert into crm_opportunities (name) values ('Teste') returning id, created_by",
  );
  assert.equal(created.created_by, firstUser);
  await assert.rejects(db.query("update crm_opportunities set updated_by = null"), { code: "42501" });

  await assert.rejects(db.query(
    "update crm_opportunities set advertiser_id = $1, contract_id = $2",
    [advertiserB, contract],
  ), { code: "23503" });
  await assert.rejects(db.query(
    "update crm_opportunities set contract_id = $1", [contract],
  ), { code: "23514" });
  await db.query(
    "update crm_opportunities set advertiser_id = $1, contract_id = $2",
    [advertiserA, contract],
  );

  const { rows: [proposal] } = await db.query(`
    insert into crm_proposals (opportunity_id, customer, plan, amount_cents, billing, validity, benefits)
    values ($1, 'Teste', 'Teste', 0, 'Mensal', current_date + 2, 'Teste') returning id
  `, [created.id]);
  await assert.rejects(db.query("update crm_proposals set amount_cents = 1"), { code: "42501" });
  const acceptance = "insert into crm_acceptances (proposal_id, accepted_by_name, evidence) values ($1, 'Teste', 'Referência')";
  await db.query(acceptance, [proposal.id]);
  await assert.rejects(db.query(acceptance, [proposal.id]), { code: "23505" });

  await db.exec("reset role; update crm_opportunities set updated_at = '2000-01-01'; set role authenticated");
  await db.query("select set_config('test.actor', $1, false)", [secondUser]);
  const { rows: [edited] } = await db.query(
    "update crm_opportunities set stage = 'contacted' returning updated_by, updated_at",
  );
  assert.equal(edited.updated_by, secondUser);
  assert.ok(edited.updated_at > new Date("2000-01-01"));

  // Mantém auth.uid() definido na sessão para testar a ação referencial.
  await db.exec("reset role");
  await db.query("delete from auth.users where id = $1", [secondUser]);
  const { rows: [afterDelete] } = await db.query(
    "select created_by, updated_by, updated_at from crm_opportunities where id = $1", [created.id],
  );
  assert.equal(afterDelete.created_by, firstUser);
  assert.equal(afterDelete.updated_by, null);
  assert.deepEqual(afterDelete.updated_at, edited.updated_at);
  console.log("CRM: RLS básica, vínculos, autoria, revisão e aceite verificadas.");
} finally {
  await db.close();
}
