// Etapa 13: o titular vê só o próprio contrato, pagamentos e benefícios, e o pedido de
// renovação vira oportunidade no funil sem alterar contrato. Postgres isolado (PGlite).
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

const db = new PGlite();
const migration = await readFile(new URL("../supabase/migrations/20261201100000_etapa13_area_titular.sql", import.meta.url), "utf8");

const U1 = "11111111-1111-4111-8111-111111111111"; // anunciante A
const U2 = "22222222-2222-4222-8222-222222222222"; // anunciante B
const U3 = "33333333-3333-4333-8333-333333333333"; // profissional do contrato de A
const U4 = "44444444-4444-4444-8444-444444444444"; // sem vínculo
const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const PRO = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const PLAN = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
const PROMO = "ffffffff-ffff-4fff-8fff-ffffffffffff";

async function as(user, permissions = "") {
  await db.query("reset role");
  await db.query("select set_config('test.actor', $1, false), set_config('test.permissions', $2, false)", [user ?? "", permissions]);
  await db.query("set role authenticated");
}

try {
  await db.exec(`
    create role anon; create role authenticated;
    create schema auth; create schema authz;
    grant usage on schema auth, authz to anon, authenticated;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('test.actor', true), '')::uuid $$;
    create table public.audit_logs (action text, entity_type text, entity_id text, details jsonb, actor uuid);
    create function authz.write_audit(p_action text, p_entity_type text, p_entity_id text, p_details jsonb default '{}', p_city uuid default null)
      returns void language sql security definer set search_path = '' as
      $$ insert into public.audit_logs values (p_action, p_entity_type, p_entity_id, p_details, auth.uid()) $$;
    create function authz.is_active_user(p uuid) returns boolean language sql stable as $$ select p is not null $$;
    create function authz.has_permission(p text, c uuid default null) returns boolean language sql stable as
      $$ select auth.uid() is not null and p = any(string_to_array(current_setting('test.permissions', true), ',')) $$;
    create table public.advertisers (id uuid primary key, name text not null, internal_notes text);
    create table public.professionals (id uuid primary key);
    create table public.organizations (id uuid primary key);
    create table public.advertiser_memberships (user_id uuid, advertiser_id uuid, status text);
    create table public.professional_memberships (user_id uuid, professional_id uuid, status text);
    create table public.organization_memberships (user_id uuid, organization_id uuid, status text);
    create function authz.is_advertiser_member(p uuid) returns boolean language sql stable security definer set search_path = '' as
      $$ select exists (select 1 from public.advertiser_memberships m where m.user_id = auth.uid() and m.advertiser_id = p and m.status = 'active') $$;
    create function authz.is_professional_member(p uuid) returns boolean language sql stable security definer set search_path = '' as
      $$ select exists (select 1 from public.professional_memberships m where m.user_id = auth.uid() and m.professional_id = p and m.status = 'active') $$;
    create function authz.is_organization_member(p uuid) returns boolean language sql stable security definer set search_path = '' as
      $$ select exists (select 1 from public.organization_memberships m where m.user_id = auth.uid() and m.organization_id = p and m.status = 'active') $$;
    create table public.commercial_plans (id uuid primary key, name text);
    create table public.plan_benefits (id serial, plan_id uuid, label text, sort_order int, active boolean default true);
    create table public.commercial_promotions (id uuid primary key, name text, kind text);
    create table public.commercial_contracts (id uuid primary key, advertiser_id uuid not null, plan_id uuid, promotion_id uuid,
      professional_id uuid, organization_id uuid, billing_cycle text, amount numeric, starts_on date, ends_on date,
      auto_renew boolean default false, status text, notes text, title text);
    create table public.commercial_payments (id uuid primary key, contract_id uuid, due_date date, amount numeric, status text,
      paid_at date, method text, notes text, bank_reference_id text);
    create table public.commercial_payment_refunds (id uuid primary key, payment_id uuid, amount numeric);
    create table public.crm_opportunities (id uuid primary key default gen_random_uuid(), name text, stage text default 'prospecting',
      advertiser_id uuid, next_action text, follow_up_on date, created_by uuid, updated_by uuid);
    -- As tabelas comerciais ficam fechadas ao titular, como em produção.
    alter table public.commercial_contracts enable row level security;
    alter table public.commercial_payments enable row level security;
    alter table public.crm_opportunities enable row level security;
    grant select on public.commercial_contracts, public.commercial_payments, public.crm_opportunities to authenticated;
  `);
  await db.exec(`
    insert into advertisers values ('${A}', 'Clínica A', 'nota interna A'), ('${B}', 'Clínica B', 'nota interna B');
    insert into advertiser_memberships values ('${U1}', '${A}', 'active'), ('${U2}', '${B}', 'active'), ('${U4}', '${A}', 'revoked');
    insert into professional_memberships values ('${U3}', '${PRO}', 'active');
    insert into commercial_plans values ('${PLAN}', 'Destaque');
    insert into plan_benefits (plan_id, label, sort_order) values ('${PLAN}', 'Perfil personalizado', 1), ('${PLAN}', 'Espaços patrocinados identificados', 2);
    insert into plan_benefits (plan_id, label, sort_order, active) values ('${PLAN}', 'Benefício inativo', 3, false);
    insert into commercial_promotions values ('${PROMO}', 'Profissionais Fundadores', 'founder');
    insert into commercial_contracts values
      ('c0000000-0000-4000-8000-00000000000a', '${A}', '${PLAN}', '${PROMO}', '${PRO}', null, 'monthly', 69.90, '2026-12-01', '2027-11-30', false, 'active', 'nota A', null),
      ('c0000000-0000-4000-8000-00000000000b', '${B}', '${PLAN}', null, null, null, 'monthly', 99.90, '2026-12-01', null, false, 'active', 'nota B', null),
      ('c0000000-0000-4000-8000-00000000000c', '${A}', '${PLAN}', null, null, null, 'monthly', 99.90, '2027-01-01', null, false, 'draft', null, null);
    insert into commercial_payments values
      ('a0000000-0000-4000-8000-00000000000a', 'c0000000-0000-4000-8000-00000000000a', '2026-12-10', 69.90, 'paid', '2026-12-09', 'pix', 'nota', 'BANCO-1'),
      ('a0000000-0000-4000-8000-00000000000b', 'c0000000-0000-4000-8000-00000000000b', '2026-12-10', 99.90, 'pending', null, null, null, null);
    insert into commercial_payment_refunds values ('f0000000-0000-4000-8000-00000000000a', 'a0000000-0000-4000-8000-00000000000a', 10.00);
  `);
  await db.exec(migration);

  // Sem login: recusado.
  await as(null);
  await assert.rejects(db.query("select public.my_contracts()"), { code: "42501" });

  // Anunciante A: só o contrato ativo de A (o rascunho não aparece), com Fundadores e benefícios ativos.
  await as(U1, "commercial.own");
  const { rows: [{ my_contracts: ca }] } = await db.query("select public.my_contracts()");
  assert.equal(ca.length, 1);
  assert.equal(ca[0].advertiser_name, "Clínica A");
  assert.equal(ca[0].founder, true);
  assert.equal(Number(ca[0].amount), 69.9);
  assert.equal(ca[0].ends_on, "2027-11-30");
  assert.deepEqual(ca[0].benefits, ["Perfil personalizado", "Espaços patrocinados identificados"]);
  assert.ok(!("notes" in ca[0]) && !("internal_notes" in ca[0]), "colunas internas não saem");
  const { rows: [{ my_payments: pa }] } = await db.query("select public.my_payments()");
  assert.equal(pa.length, 1);
  assert.equal(Number(pa[0].refunded), 10);
  assert.ok(!("notes" in pa[0]) && !("bank_reference_id" in pa[0]), "referências bancárias não saem");
  // A tabela continua fechada para o titular.
  assert.equal((await db.query("select * from commercial_contracts")).rows.length, 0);

  // Anunciante B não vê nada de A.
  await as(U2, "commercial.own");
  const { rows: [{ my_contracts: cb }] } = await db.query("select public.my_contracts()");
  assert.deepEqual(cb.map((c) => c.advertiser_name), ["Clínica B"]);
  const { rows: [{ my_payments: pb }] } = await db.query("select public.my_payments()");
  assert.deepEqual(pb.map((p) => p.status), ["pending"]);

  // Profissional vinculado ao contrato de A vê o plano, mas não os pagamentos do anunciante.
  await as(U3, "profile.own");
  assert.equal((await db.query("select public.my_contracts() c")).rows[0].c.length, 1);
  assert.equal((await db.query("select public.my_payments() p")).rows[0].p.length, 0);

  // Vínculo revogado não vê nada.
  await as(U4, "commercial.own");
  assert.equal((await db.query("select public.my_contracts() c")).rows[0].c.length, 0);

  // Pedido de renovação: só do próprio anunciante, vira oportunidade, não duplica, audita.
  await as(U2, "commercial.own");
  await assert.rejects(db.query("select public.request_plan_change($1, 'renewal')", [A]), { code: "42501" });
  await as(U1, "commercial.own");
  await assert.rejects(db.query("select public.request_plan_change($1, 'desconto')", [A]), { code: "22023" });
  const first = (await db.query("select public.request_plan_change($1, 'renewal', 'Quero renovar') id", [A])).rows[0].id;
  const again = (await db.query("select public.request_plan_change($1, 'renewal', 'De novo') id", [A])).rows[0].id;
  assert.equal(first, again, "um pedido aberto por tipo");
  await as(U3, "profile.own");
  await assert.rejects(db.query("select public.request_plan_change($1, 'upgrade')", [A]), { code: "42501" });
  await db.query("reset role");
  const { rows: opps } = await db.query("select name, stage, advertiser_id, created_by from crm_opportunities");
  assert.equal(opps.length, 1);
  assert.equal(opps[0].name, "Clínica A — renovação (painel)");
  assert.equal(opps[0].created_by, U1);
  const { rows: contracts } = await db.query("select status, amount from commercial_contracts where advertiser_id = $1 order by starts_on", [A]);
  assert.deepEqual(contracts.map((c) => [c.status, Number(c.amount)]), [["active", 69.9], ["draft", 99.9]], "contrato intacto");
  assert.equal((await db.query("select count(*)::int n from audit_logs where action = 'commercial.plan_change_requested'")).rows[0].n, 1);

  console.log("Etapa 13: titular vê só o próprio plano e pagamentos; pedido vira oportunidade sem alterar contrato.");
} finally {
  await db.close();
}
