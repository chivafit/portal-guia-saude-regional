// Etapa 14: coleta agregada sem identificar pessoas. Postgres isolado (PGlite).
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

const db = new PGlite();
const migration = await readFile(new URL("../supabase/migrations/20261202100000_etapa14_analytics.sql", import.meta.url), "utf8");
const STAFF = "11111111-1111-4111-8111-111111111111";
const PRO_USER = "22222222-2222-4222-8222-222222222222";
const OTHER_USER = "33333333-3333-4333-8333-333333333333";
const PRO = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const PRO2 = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

async function as(role, user = "", permissions = "") {
  await db.query("reset role");
  await db.query("select set_config('test.actor', $1, false), set_config('test.permissions', $2, false), set_config('test.role', $3, false)", [user, permissions, role]);
  await db.query(`set role ${role === "service_role" ? "service_role" : role}`);
}
const one = async (sql, params) => (await db.query(sql, params)).rows[0];

try {
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create schema auth; create schema authz;
    grant usage on schema auth, authz to anon, authenticated, service_role;
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.actor', true), '')::uuid $$;
    create function auth.role() returns text language sql stable as $$ select nullif(current_setting('test.role', true), '') $$;
    create function authz.has_permission(p text, c uuid default null) returns boolean language sql stable as
      $$ select auth.uid() is not null and p = any(string_to_array(current_setting('test.permissions', true), ',')) $$;
    create table public.professionals (id uuid primary key, slug text, name text);
    create table public.organizations (id uuid primary key, slug text, name text);
    create table public.professional_memberships (user_id uuid, professional_id uuid);
    create table public.organization_memberships (user_id uuid, organization_id uuid);
    create function authz.is_professional_member(p uuid) returns boolean language sql stable security definer set search_path = '' as
      $$ select exists (select 1 from public.professional_memberships m where m.user_id = auth.uid() and m.professional_id = p) $$;
    create function authz.is_organization_member(p uuid) returns boolean language sql stable security definer set search_path = '' as
      $$ select exists (select 1 from public.organization_memberships m where m.user_id = auth.uid() and m.organization_id = p) $$;
    insert into professionals values ('${PRO}', 'dra-ana', 'Dra. Ana'), ('${PRO2}', 'dr-bruno', 'Dr. Bruno');
    insert into professional_memberships values ('${PRO_USER}', '${PRO}');
  `);
  await db.exec(migration);

  // Ninguém além da Edge Function grava; ninguém lê os eventos brutos pela API.
  await as("anon");
  await assert.rejects(db.query("select public.analytics_ingest('[]')"), { code: "42501" });
  await assert.rejects(db.query("select * from public.analytics_events"), { code: "42501" });
  await as("authenticated", STAFF, "commercial.read_metrics");
  await assert.rejects(db.query("select public.analytics_ingest('[]')"), { code: "42501" });
  await assert.rejects(db.query("select * from public.analytics_daily"), { code: "42501" });

  // Lote da Edge Function: válidos entram, inválidos são ignorados sem erro.
  await as("service_role", "", "");
  const batch = [
    { kind: "view", page_type: "professional", slug: "dra-ana" },
    { kind: "view", page_type: "professional", slug: "dra-ana" },
    { kind: "view", page_type: "professional", slug: "dr-bruno" },
    { kind: "contact_click", page_type: "professional", slug: "dra-ana", channel: "whatsapp" },
    { kind: "contact_click", page_type: "professional", slug: "dra-ana", channel: "phone" },
    { kind: "contact_click", page_type: "professional", slug: "dra-ana" },               // sem canal: ignorado
    { kind: "search", page_type: "search", term: "  Pediatra   Piumhi ", results: 0 },
    { kind: "search", page_type: "search", term: "pediatra piumhi", results: 0 },
    { kind: "search", page_type: "search", term: "37 99999-1234", results: 0 },          // telefone: termo descartado
    { kind: "search", page_type: "search", term: "cardiologista", results: 4 },
    { kind: "lead", page_type: "anuncie" },
    { kind: "vital", page_type: "home", metric: "LCP", value: 1800 },
    { kind: "vital", page_type: "home", metric: "LCP", value: 2600 },
    { kind: "vital", page_type: "home", metric: "XYZ", value: 1 },                      // métrica inválida
    { kind: "view", page_type: "professional", slug: "../../etc" },                      // slug inválido
    { kind: "hack", page_type: "home" },                                                 // tipo inválido
    { kind: "view", page_type: "home", ip: "200.1.2.3", user_agent: "x" },               // campos extras não são guardados
    "texto",
  ];
  const { analytics_ingest: inserted } = await one("select public.analytics_ingest($1::jsonb)", [JSON.stringify(batch)]);
  assert.equal(inserted, 13);
  await db.query("reset role");
  const columns = (await db.query("select column_name from information_schema.columns where table_name = 'analytics_events'")).rows.map((r) => r.column_name);
  for (const forbidden of ["ip", "user_agent", "visitor_id", "session_id", "created_at"]) assert.ok(!columns.includes(forbidden), forbidden);
  const terms = (await db.query("select term from analytics_events where kind = 'search' order by id")).rows.map((r) => r.term);
  assert.deepEqual(terms, ["pediatra piumhi", "pediatra piumhi", null, "cardiologista"]);
  // Limite do lote: no máximo 50 itens por chamada.
  await as("service_role");
  const big = Array.from({ length: 80 }, () => ({ kind: "app_open", page_type: "home", source: "app" }));
  assert.equal((await one("select public.analytics_ingest($1::jsonb) n", [JSON.stringify(big)])).n, 50);

  // Sem permissão, não agrega nem lê.
  await as("authenticated", OTHER_USER, "metrics.own");
  await assert.rejects(db.query("select public.analytics_rollup()"), { code: "42501" });
  await assert.rejects(db.query("select public.admin_analytics(current_date - 7, current_date)"), { code: "42501" });

  // A equipe agrega; a soma diária bate com a contagem dos eventos.
  await as("authenticated", STAFF, "commercial.read_metrics");
  await db.query("select public.analytics_rollup()");
  await db.query("select public.analytics_rollup()"); // idempotente
  const { admin_analytics: report } = await one("select public.admin_analytics(current_date - 7, current_date)");
  assert.equal(report.by_day.length, 1);
  assert.equal(Number(report.by_day[0].views), 4);
  assert.equal(Number(report.by_day[0].contacts), 2);
  assert.equal(Number(report.by_day[0].searches), 4);
  assert.equal(report.leads, 1);
  assert.equal(report.app_opens, 50);
  assert.deepEqual(report.top_profiles.map((r) => [r.label, r.total]), [["dra-ana", 2], ["dr-bruno", 1]]);
  assert.deepEqual(report.searches_without_results, [{ label: "pediatra piumhi", total: 2 }]);
  assert.deepEqual(report.contacts_by_channel.map((r) => r.label).sort(), ["phone", "whatsapp"]);
  assert.equal(report.vitals[0].label, "LCP");
  assert.equal(Number(report.vitals[0].p75), 2600); // faixas: 1800 e 2600; o p75 de 2 amostras é a maior
  await assert.rejects(db.query("select public.admin_analytics(current_date, current_date - 1)"), { code: "22023" });

  // Relatório do titular: só o próprio cadastro.
  await as("authenticated", PRO_USER, "metrics.own");
  const { my_metrics: mine } = await one("select public.my_metrics(current_date - 30, current_date)");
  assert.equal(mine.length, 1);
  assert.equal(mine[0].slug, "dra-ana");
  assert.equal(mine[0].views, 2);
  assert.equal(mine[0].whatsapp, 1);
  assert.equal(mine[0].phone, 1);
  await as("authenticated", OTHER_USER, "metrics.own");
  assert.deepEqual((await one("select public.my_metrics(current_date - 30, current_date) m")).m, []);
  await as("authenticated", OTHER_USER, "");
  await assert.rejects(db.query("select public.my_metrics(current_date - 30, current_date)"), { code: "42501" });

  // p75 do período vem da distribuição somada, não da média dos p75 diários
  // (exemplo da revisão: metade das amostras em 100 ms e metade em 5.000 ms → p75 = 5.000 ms).
  await db.query("reset role");
  await db.query("delete from analytics_events where kind = 'vital'");
  await db.query(`insert into analytics_events (day, kind, page_type, metric, value)
    select current_date - 1, 'vital', 'home', 'INP', 100 from generate_series(1, 10)
    union all select current_date - 2, 'vital', 'professional', 'INP', 5000 from generate_series(1, 10)`);
  await as("authenticated", STAFF, "commercial.read_metrics");
  await db.query("select public.analytics_rollup()");
  const { admin_analytics: mixed } = await one("select public.admin_analytics(current_date - 7, current_date)");
  const inp = mixed.vitals.find((v) => v.label === "INP");
  assert.equal(Number(inp.p75), 5000);
  assert.equal(inp.samples, 20);

  // Recalcular um período antigo não apaga agregados que não podem ser refeitos.
  await db.query("reset role");
  await db.query("insert into analytics_daily (day, kind, page_type, events) values (current_date - 200, 'view', 'home', 42)");
  await as("authenticated", STAFF, "commercial.read_metrics");
  const { analytics_rollup: old } = await one("select public.analytics_rollup(current_date - 300, current_date - 100)");
  assert.equal(old.rows, 0);
  await db.query("reset role");
  assert.equal((await one("select events from analytics_daily where day = current_date - 200")).events, 42);

  // Retenção: eventos com mais de 90 dias somem na agregação.
  await db.query("reset role");
  await db.query("insert into analytics_events (day, kind, page_type) values (current_date - 120, 'view', 'home')");
  await as("authenticated", STAFF, "commercial.read_metrics");
  const { analytics_rollup: roll } = await one("select public.analytics_rollup()");
  assert.equal(roll.purged_events, 1);

  console.log("Etapa 14: coleta sem identificação, lote validado, agregação idempotente, leitura só agregada e titular só vê o próprio cadastro.");
} finally {
  await db.close();
}
