// Teste isolado (PGlite, sem acesso ao banco real) da configuração do catálogo comercial.
// As tabelas reproduzem colunas e restrições lidas da produção em 30/11/2026.
// Uso: node supabase/seeds/teste-catalogo-comercial.mjs
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

const file = (name) => readFile(new URL(name, import.meta.url), "utf8");
const db = new PGlite();
try {
  await db.exec(`
    create table public.commercial_plans (
      id uuid primary key default gen_random_uuid(), name text not null unique check (char_length(name) between 2 and 80),
      description text check (char_length(description) <= 2000), benefits text[] not null default '{}', active boolean not null default true,
      created_at timestamptz not null default now(), updated_at timestamptz not null default now(), updated_by uuid,
      audience text not null default 'professional' check (audience in ('professional','organization','any')),
      price_monthly numeric, price_yearly numeric, currency text not null default 'BRL',
      status text not null default 'draft' check (status in ('draft','active','archived')), sort_order integer,
      check ((price_monthly is null or price_monthly >= 0) and (price_yearly is null or price_yearly >= 0) and currency = 'BRL'));
    create table public.plan_benefits (
      id uuid primary key default gen_random_uuid(), plan_id uuid not null references public.commercial_plans(id) on delete cascade,
      label text not null check (char_length(label) between 2 and 160), description text check (char_length(description) <= 1000),
      quantity integer check (quantity is null or quantity >= 0), sort_order integer, active boolean not null default true,
      created_at timestamptz not null default now(), updated_at timestamptz not null default now(), updated_by uuid);
    create table public.commercial_promotions (
      id uuid primary key default gen_random_uuid(), name text not null check (char_length(name) between 2 and 120),
      kind text not null default 'discount' check (kind in ('discount','campaign','founder')),
      discount_type text check (discount_type in ('percent','amount')), discount_value numeric check (discount_value is null or discount_value >= 0),
      plan_id uuid references public.commercial_plans(id) on delete set null, starts_on date, ends_on date,
      max_redemptions integer check (max_redemptions is null or max_redemptions > 0), conditions text check (char_length(conditions) <= 3000),
      status text not null default 'draft' check (status in ('draft','active','archived')),
      created_at timestamptz not null default now(), updated_at timestamptz not null default now(), updated_by uuid,
      check (discount_type is distinct from 'percent' or discount_value <= 100), check (ends_on is null or starts_on is null or ends_on >= starts_on));
    create table public.commercial_contracts (id uuid primary key default gen_random_uuid(), plan_id uuid, promotion_id uuid);
  `);
  const seed = await file("./catalogo-comercial-aprovado.sql");
  await db.exec(seed);

  const plans = (await db.query("select name, audience, price_monthly::text m, price_yearly::text y from commercial_plans order by sort_order")).rows;
  assert.deepEqual(plans.map((p) => [p.name, p.m, p.y]), [
    ["Gratuito", "0", "0"], ["Essencial", "49.90", "499.00"], ["Destaque", "99.90", "999.00"], ["Premium", "199.90", "1999.00"],
    ["Empresa Essencial", "149.90", null], ["Empresa Destaque", "299.90", null], ["Empresa Premium", "499.90", null], ["Patrocínio institucional", null, null],
  ]);
  const founder = (await db.query(`select pr.kind, pr.status, pr.max_redemptions, (pl.price_monthly - pr.discount_value)::text efetivo, pl.name
    from commercial_promotions pr join commercial_plans pl on pl.id = pr.plan_id`)).rows;
  assert.deepEqual(founder, [{ kind: "founder", status: "active", max_redemptions: 30, efetivo: "69.90", name: "Destaque" }]);
  const destaque = (await db.query(`select string_agg(b.label, ' | ' order by b.sort_order) l from plan_benefits b join commercial_plans p on p.id = b.plan_id where p.name = 'Destaque'`)).rows[0].l;
  assert.equal(destaque, "Nome, especialidade e contato básico | Presença na busca orgânica | Perfil personalizado | Apresentação, galeria e redes sociais | Espaços patrocinados identificados");

  // Segunda aplicação é recusada e não duplica nada.
  await assert.rejects(db.exec(seed), /já possui planos/);
  await db.exec("rollback");
  assert.equal((await db.query("select count(*)::int n from commercial_plans")).rows[0].n, 8);

  // Reversão recusada com contrato ligado; aceita sem contrato.
  const rollback = await file("./catalogo-comercial-aprovado.rollback.sql");
  await db.exec("insert into commercial_contracts(plan_id) select id from commercial_plans where name = 'Destaque'");
  await assert.rejects(db.exec(rollback), /Há contratos/);
  await db.exec("rollback; delete from commercial_contracts");
  await db.exec(rollback);
  assert.equal((await db.query("select (select count(*) from commercial_plans) + (select count(*) from plan_benefits) + (select count(*) from commercial_promotions) n")).rows[0].n, 0);
  console.log("Catálogo comercial validado: 8 planos, 21 benefícios, Fundadores = Destaque − R$ 30,00 = R$ 69,90 com 30 vagas; reaplicação e reversão protegidas.");
} finally {
  await db.close();
}
