import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";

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
const cases = {
  articles: { title: "Matéria sintética", category: "Homologação", excerpt: "Resumo sintético" },
  magazines: { title: "Revista sintética", edition: 99991, year: 2099 },
  podcasts: { title: "Episódio sintético", guest: "Convidado fictício", media_url: "https://www.youtube.com/watch?v=00000000000" },
};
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
    await transition("in_review");
    await transition("approved");
    await transition("published");
    assert.deepEqual(await request(rest, projection), { status: 200, data: [{ slug }] });
    await transition("approved");
    await absent();
    outcomes.push({ table, draft: true, review: true, published: true, unpublished: true, commercialDenied: true });
  } finally {
    await transition("archived");
    await absent();
  }
}
console.log(JSON.stringify(outcomes.map(x => ({ ...x, archived: true }))));
