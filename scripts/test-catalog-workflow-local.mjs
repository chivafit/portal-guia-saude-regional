import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";

const auth = "http://127.0.0.1:58775";
const rest = "http://127.0.0.1:58776";
const users = JSON.parse(await readFile(process.argv[2], "utf8"));
const tokens = {};
async function request(origin, path, method = "GET", body, token) {
  const response = await fetch(origin + path, {
    method,
    redirect: "error",
    signal: AbortSignal.timeout(10_000),
    headers: {
      "content-type": "application/json",
      Prefer: "return=representation",
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: response.status, data: await response.json() };
}
for (const role of ["commercial", "superadmin"]) {
  const { email, password } = users[role];
  const login = await request(auth, "/token?grant_type=password", "POST", { email, password });
  assert.equal(login.status, 200, `Auth: ${role}`);
  tokens[role] = login.data.access_token;
}
const city = await request(rest, "/cities?select=id&slug=eq.piumhi", "GET", undefined, tokens.superadmin);
assert.equal(city.status, 200);
assert.equal(city.data.length, 1);
const city_id = city.data[0].id;
const cases = {
  professionals: { name: "Profissional sintético", city_id },
  organizations: { name: "Estabelecimento sintético", city_id, category: "Clínica" },
  articles: { title: "Matéria sintética", category: "Homologação", excerpt: "Resumo sintético" },
  magazines: { title: "Revista sintética", edition: 99991, year: 2099 },
  podcasts: { title: "Episódio sintético", guest: "Convidado fictício", media_url: "https://www.youtube.com/watch?v=00000000000" },
};
async function captured(table, slug) {
  const folder = await mkdtemp(join(tmpdir(), "guia-catalogo-teste-"));
  try {
    const file = join(folder, "snapshot.json");
    await promisify(execFile)(process.execPath, [
      new URL("./capture-public-catalog.mjs", import.meta.url).pathname, file,
    ], { env: { ...process.env, CATALOG_REST_URL: rest, CATALOG_PUBLISHABLE_KEY: "" } });
    const snapshot = JSON.parse(await readFile(file, "utf8"));
    return snapshot[table].some(row => row.slug === slug);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
}
const outcomes = [];
for (const [table, fields] of Object.entries(cases)) {
  const slug = `homologacao-${table}-${randomUUID()}`;
  const route = `/${table}?slug=eq.${slug}`;
  const projection = `/public_${table}?slug=eq.${slug}&select=slug`;
  const absent = async () => assert.deepEqual(await request(rest, projection), { status: 200, data: [] });
  const transition = async editorial_status => {
    const changed = await request(rest, route, "PATCH", { editorial_status }, tokens.superadmin);
    assert.equal(changed.status, 200, `${table} ${editorial_status}: ${changed.data?.code ?? ""}`);
    assert.equal(changed.data[0]?.editorial_status, editorial_status);
  };
  const draft = { ...fields, slug, published: false, editorial_status: "draft" };
  const denied = await request(rest, `/${table}`, "POST", draft, tokens.commercial);
  assert.equal(denied.status, 403, `${table}: comercial não pode criar`);
  const create = await request(rest, `/${table}`, "POST", draft, tokens.superadmin);
  assert.equal(create.status, 201, `${table} rascunho: ${create.data?.code ?? ""}`);
  try {
    await absent();
    if (table === "professionals" || table === "organizations") {
      const changed = await request(rest, route, "PATCH", {
        name: fields.name + " revisado",
        ...(table === "professionals"
          ? { photo_url: "https://example.invalid/foto-sintetica.webp" }
          : { phone: "(00) 0000-0000" }),
      }, tokens.superadmin);
      assert.equal(changed.status, 200, `${table} edição: ${changed.data?.code ?? ""}`);
      assert.equal(changed.data[0]?.name, fields.name + " revisado");
      assert.equal(changed.data[0]?.[table === "professionals" ? "photo_url" : "phone"],
        table === "professionals" ? "https://example.invalid/foto-sintetica.webp" : "(00) 0000-0000");
    }
    await transition("in_review");
    await transition("approved");
    await transition("published");
    assert.deepEqual(await request(rest, projection), { status: 200, data: [{ slug }] });
    assert.equal(await captured(table, slug), true);
    await transition("approved");
    await absent();
    assert.equal(await captured(table, slug), false);
    outcomes.push({ table, draft: true, review: true, published: true, unpublished: true, commercialDenied: true, snapshotUpdated: true });
  } finally {
    await transition("archived");
    await absent();
  }
}
console.log(JSON.stringify(outcomes.map(x => ({ ...x, archived: true }))));
