// Etapa 10 — testa, em Postgres embarcado (PGlite, sem acesso ao banco real), a edição
// controlada dos metadados editoriais: migration 20261130101000 (Codex) + 20261130102000.
// As funções authz.has_permission e de auditoria são simuladas: as permissões vêm de
// configurações de sessão, como se fossem os papéis do usuário logado.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

const db = new PGlite();
const sql = (path: string) => readFile(new URL(`../${path}`, import.meta.url), "utf8");
const CITY_A = "11111111-1111-4111-8111-111111111111";
const CITY_B = "22222222-2222-4222-8222-222222222222";

/** Executa como `editor` (membro de authenticated) com as permissões informadas. */
async function as(perms: string[], cityPerms: string[], fn: () => Promise<void>) {
  await db.exec(`reset role; select set_config('test.perms', '${perms.join(",")}', false), set_config('test.city_perms', '${cityPerms.join(",")}', false); set role editor`);
  try { await fn(); } finally { await db.exec("reset role"); }
}

try {
  await db.exec(await sql("supabase/tests/fixtures/etapa10_editorial_metadata.sql"));
  await db.exec(`
    alter table public.organizations add column city_id uuid;
    create schema authz;
    create function authz.has_permission(p text) returns boolean language sql stable as
      $$ select p = any (string_to_array(coalesce(current_setting('test.perms', true), ''), ',')) $$;
    create function authz.has_permission(p text, city uuid) returns boolean language sql stable as
      $$ select (p || '@' || city) = any (string_to_array(coalesce(current_setting('test.city_perms', true), ''), ',')) $$;
    create table public.audit_logs (action text, entity_type text, entity_id text, details jsonb);
    create function authz.write_audit(a text, t text, id text, d jsonb, c uuid) returns void language sql as
      $$ insert into public.audit_logs values (a, t, id, d) $$;
    grant usage on schema authz to anon, authenticated, editor;
    grant execute on all functions in schema authz to anon, authenticated, editor;
    grant insert on public.audit_logs to anon, authenticated, editor;
  `);
  await db.query("insert into articles (slug) values ('radiologia-odontologica-diagnostico'), ('prevencao-na-rotina')");
  await db.query("insert into articles (slug, published, editorial_status) values ('qa-materia-rascunho', false, 'draft')");
  await db.query(`insert into organizations (slug, city_id) values ('clinapsi-piumhi', '${CITY_A}'), ('borboletando-piumhi', '${CITY_B}')`);
  for (const order of [13, 14]) await db.query("insert into magazines values ($1, $2)", [`${order}a-edicao`, order]);

  await db.exec(await sql("supabase/migrations/20261130101000_public_editorial_metadata.sql"));
  await db.exec(await sql("supabase/migrations/20261130102000_editorial_metadata_staff.sql"));
  const articleId = (await db.query<{ id: string }>("select id from articles where slug = 'qa-materia-rascunho'")).rows[0].id;
  const orgA = (await db.query<{ id: string }>("select id from organizations where slug = 'clinapsi-piumhi'")).rows[0].id;
  const orgB = (await db.query<{ id: string }>("select id from organizations where slug = 'borboletando-piumhi'")).rows[0].id;

  // Visitante anônimo: lê só pelas views públicas, não escreve.
  await db.exec("set role anon");
  assert.equal((await db.query("select * from public_article_positions")).rows.length, 2);
  await assert.rejects(db.query(`insert into article_editorial_positions values ('${articleId}', 3)`), { code: "42501" });
  await assert.rejects(db.query("update organization_public_update_dates set public_updated_on = current_date"), { code: "42501" });
  await db.exec("reset role");

  // Logado sem permissão: só o que é público (matérias publicadas), sem escrita.
  await as([], [], async () => {
    assert.equal((await db.query("select * from article_editorial_positions")).rows.length, 2);
    await assert.rejects(db.query(`insert into article_editorial_positions values ('${articleId}', 3)`), { code: "42501" });
    assert.equal((await db.query("update organization_public_update_dates set public_updated_on = current_date returning 1")).rows.length, 0);
  });

  // content.manage: lê (inclusive posição de rascunho depois de criada), mas não grava.
  await as(["content.manage"], [], async () => {
    assert.equal((await db.query("select * from article_editorial_positions")).rows.length, 2);
    await assert.rejects(db.query(`insert into article_editorial_positions values ('${articleId}', 3)`), { code: "42501" });
    assert.equal((await db.query("update article_editorial_positions set editorial_position = 9 returning 1")).rows.length, 0);
  });

  // content.publish (+ manage): cria, altera e remove posição; tudo auditado.
  await as(["content.manage", "content.publish"], [], async () => {
    await db.query(`insert into article_editorial_positions values ('${articleId}', 3)`);
    assert.equal((await db.query(`update article_editorial_positions set editorial_position = 4 where article_id = '${articleId}' returning 1`)).rows.length, 1);
    await assert.rejects(db.query(`update article_editorial_positions set editorial_position = 0 where article_id = '${articleId}'`), { code: "23514" });
  });
  await db.exec("set role anon");
  assert.equal((await db.query("select * from public_article_positions where slug = 'qa-materia-rascunho'")).rows.length, 0, "rascunho continua invisível");
  await db.exec("reset role");
  await as([], [], async () => {
    assert.equal((await db.query(`select * from article_editorial_positions where article_id = '${articleId}'`)).rows.length, 0, "posição de rascunho invisível a quem não é da equipe");
  });
  const audit = (await db.query<{ action: string; entity_id: string }>("select action, entity_id from audit_logs where entity_type = 'article_editorial_positions'")).rows;
  assert.ok(audit.some((row) => row.action === "article_editorial_positions.insert" && row.entity_id === articleId), "auditoria com article_id");
  assert.ok(audit.some((row) => row.action === "article_editorial_positions.update"));
  await as(["content.manage", "content.publish"], [], async () => {
    assert.equal((await db.query(`delete from article_editorial_positions where article_id = '${articleId}' returning 1`)).rows.length, 1);
  });

  // Datas públicas: read_private lê; directory.manage global grava qualquer cidade.
  await as(["directory.read_private"], [], async () => {
    assert.equal((await db.query("select * from organization_public_update_dates")).rows.length, 2);
    assert.equal((await db.query("update organization_public_update_dates set public_updated_on = current_date returning 1")).rows.length, 0);
  });
  await as(["directory.read_private", "directory.manage"], [], async () => {
    assert.equal((await db.query(`update organization_public_update_dates set public_updated_on = date '2026-11-01' where organization_id = '${orgB}' returning 1`)).rows.length, 1);
    await assert.rejects(db.query(`update organization_public_update_dates set public_updated_on = current_date + 30 where organization_id = '${orgB}'`), { code: "23514" });
  });

  // Escopo por cidade: manage só na cidade A altera a A e não a B.
  await as([], [`directory.read_private@${CITY_A}`, `directory.manage@${CITY_A}`], async () => {
    // As duas datas são de estabelecimentos publicados (leitura pública); o escopo vale para a gravação.
    assert.equal((await db.query("select * from organization_public_update_dates")).rows.length, 2);
    assert.equal((await db.query(`update organization_public_update_dates set public_updated_on = date '2026-11-02' where organization_id = '${orgA}' returning 1`)).rows.length, 1);
    assert.equal((await db.query(`update organization_public_update_dates set public_updated_on = date '2026-11-02' where organization_id = '${orgB}' returning 1`)).rows.length, 0);
    await assert.rejects(db.query(`insert into organization_public_update_dates values ('${orgB}', date '2026-11-02')`), { code: "42501" });
  });
  const orgAudit = (await db.query<{ entity_id: string }>("select entity_id from audit_logs where entity_type = 'organization_public_update_dates'")).rows;
  assert.ok(orgAudit.length >= 2 && orgAudit.every((row) => row.entity_id === orgA || row.entity_id === orgB), "auditoria com organization_id");

  // Rollback da edição volta ao estado da 20261130101000 preservando os valores.
  const before = (await db.query("select * from organization_public_update_dates order by organization_id")).rows;
  await db.exec(await sql("supabase/rollback/20261130102000_editorial_metadata_staff.sql"));
  assert.deepEqual((await db.query("select * from organization_public_update_dates order by organization_id")).rows, before);
  await as(["content.manage", "content.publish"], [], async () => {
    await assert.rejects(db.query(`insert into article_editorial_positions values ('${articleId}', 3)`), { code: "42501" });
  });

  console.log("Edição controlada dos metadados validada: anônimo, sem papel, leitura, gravação, escopo por cidade, restrições, auditoria e rollback.");
} finally {
  await db.close();
}
