import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";

const root = process.env.CRM_TEST_DIR ?? "/tmp/guia-crm-release";
const auth = "http://127.0.0.1:9997";
const rest = "http://127.0.0.1:3003";
const roles = ["sem-papel", "editor", "commercial", "superadmin"];

async function request(origin, path, options = {}) {
  const { token, method = "GET", body } = options;
  const response = await fetch(origin + path, {
    method,
    headers: {
      "content-type": "application/json", prefer: "return=representation",
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const raw = await response.text();
  return { status: response.status, data: raw ? JSON.parse(raw) : null };
}

if (process.argv.includes("--prepare")) {
  const users = {};
  for (const role of roles) {
    const email = `${role}.${randomUUID()}@example.invalid`;
    const password = randomBytes(24).toString("hex");
    const result = await request(auth, "/admin/users", {
      token: process.env.SERVICE_KEY, method: "POST", body: { email, password, email_confirm: true },
    });
    assert.equal(result.status, 200, role);
    assert.match(result.data.id, /^[0-9a-f-]{36}$/);
    users[role] = { email, password, id: result.data.id };
  }
  await writeFile(root + "/users.json", JSON.stringify(users), { mode: 0o600 });
  const sql = roles.filter((role) => role !== "sem-papel").map((role) =>
    `insert into public.user_roles(user_id,role_key) values ('${users[role].id}','${role}');`).join("\n");
  await writeFile(root + "/roles.sql", sql, { mode: 0o600 });
} else {
  const users = JSON.parse(await readFile(root + "/users.json", "utf8"));
  const tokens = {};
  for (const role of roles) {
    const { email, password } = users[role];
    const login = await request(auth, "/token?grant_type=password", { method: "POST", body: { email, password } });
    assert.equal(login.status, 200, role);
    tokens[role] = login.data.access_token;
  }
  const as = (role, path, method, body) => request(rest, path, { token: tokens[role], method, body });
  const insert = async (role, table, body) => {
    const result = await as(role, "/" + table, "POST", body);
    assert.equal(result.status, 201, `${table}: ${result.data?.code}`);
    return result.data;
  };
  const testDate = "2026-12-01";
  for (const role of ["anon", "sem-papel", "editor"]) {
    const read = await as(role, "/crm_opportunities?select=id");
    assert(role === "anon" ? [401, 403].includes(read.status) : read.status === 200 && !read.data.length, role);
    const write = await as(role, "/crm_opportunities", "POST", { name: "Fixture negativa" });
    assert([401, 403].includes(write.status), role);
    const draft = await as(role, "/rpc/crm_create_contract_draft", "POST", { p_proposal: randomUUID(), p_starts_on: testDate });
    assert([401, 403].includes(draft.status), role);
  }

  if (process.argv.includes("--paused")) {
    const read = await as("commercial", "/crm_opportunities?select=id");
    assert.equal(read.status, 200);
    assert.deepEqual(read.data, []);
    const draft = await as("superadmin", "/rpc/crm_create_contract_draft", "POST", { p_proposal: randomUUID(), p_starts_on: testDate });
    assert.equal(draft.status, 403);
    console.log("Rollback operacional bloqueou leitura e RPC.");
    process.exit(0);
  }

  const [{ id: advertiser }] = await insert("commercial", "advertisers", { name: "Anunciante sintético" });
  const [opportunity] = await insert("commercial", "crm_opportunities", {
    name: "QA oportunidade", contact: "CONTATO-SENTINELA", advertiser_id: advertiser, follow_up_on: testDate,
  });
  assert.equal(opportunity.created_by, users.commercial.id);
  await insert("commercial", "crm_contacts", { opportunity_id: opportunity.id, note: "CONTATO-SENTINELA" });
  const changes = await as("superadmin", `/crm_opportunities?id=eq.${opportunity.id}`, "PATCH", { stage: "proposal" });
  assert.equal(changes.data[0].updated_by, users.superadmin.id);
  assert(Date.parse(changes.data[0].updated_at) >= Date.parse(opportunity.updated_at));
  const forged = await as("commercial", `/crm_opportunities?id=eq.${opportunity.id}`, "PATCH", { updated_by: users.superadmin.id });
  assert.equal(forged.status, 403);

  const [proposal] = await insert("commercial", "crm_proposals", {
    opportunity_id: opportunity.id, customer: "Cliente de teste", plan: "Essencial", amount_cents: 4990,
    billing: "Mensal", validity: "2099-12-31", benefits: "Entregas de teste",
  });
  const args = { p_proposal: proposal.id, p_starts_on: testDate };
  assert.equal((await as("commercial", "/rpc/crm_create_contract_draft", "POST", args)).data.code, "23514");
  const immutable = await as("commercial", `/crm_proposals?id=eq.${proposal.id}`, "PATCH", { amount_cents: 1 });
  assert.equal(immutable.status, 403);
  const accepted = { proposal_id: proposal.id, accepted_by_name: "Pessoa sintética", evidence: "ACEITE-SENTINELA" };
  await insert("commercial", "crm_acceptances", accepted);
  assert.equal((await as("commercial", "/crm_acceptances", "POST", accepted)).status, 409);
  const drafts = await Promise.all([as("commercial", "/rpc/crm_create_contract_draft", "POST", args), as("superadmin", "/rpc/crm_create_contract_draft", "POST", args)]);
  assert(drafts.every((result) => result.status === 200));
  assert.equal(drafts[0].data, drafts[1].data);
  const contract = drafts[0].data;
  const detail = await as("commercial", `/commercial_contracts?id=eq.${contract}&select=id,advertiser_id,amount,status`);
  assert.deepEqual(detail.data, [{ id: contract, advertiser_id: advertiser, amount: 49.9, status: "draft" }]);
  const [{ id: otherAdvertiser }] = await insert("commercial", "advertisers", { name: "Outro anunciante sintético" });
  const foreign = await as("commercial", `/crm_opportunities?id=eq.${opportunity.id}`, "PATCH", { advertiser_id: otherAdvertiser });
  assert.equal(foreign.data.code, "23503");
  const empty = await as("commercial", `/commercial_payments?contract_id=eq.${contract}&select=id`);
  assert.deepEqual(empty.data, []);
  await insert("commercial", "commercial_payments", { contract_id: contract, due_date: testDate, amount: 49.9, status: "pending" });
  const archive = await as("commercial", `/crm_proposals?id=eq.${proposal.id}&select=revision,crm_acceptances(contract_id)`);
  const acceptedRow = archive.data[0].crm_acceptances;
  assert.equal((Array.isArray(acceptedRow) ? acceptedRow[0] : acceptedRow).contract_id, contract);

  const [promo] = await insert("commercial", "commercial_promotions", { name: "Fundadores QA", kind: "founder", status: "active" });
  const advertisers = await insert("commercial", "advertisers", Array.from({ length: 31 }, (_, i) => ({ name: `Fundador QA ${i}` })));
  const invalidFounder = await as("commercial", "/commercial_contracts", "POST", {
    advertiser_id: advertisers[0].id, promotion_id: promo.id, amount: 49.9, starts_on: testDate,
  });
  assert.equal(invalidFounder.data.code, "23514");
  const reservations = await Promise.all(advertisers.map((item) => as("commercial", "/commercial_contracts", "POST", {
    advertiser_id: item.id, promotion_id: promo.id, amount: 69.9, starts_on: testDate, ends_on: "2027-11-30",
  })));
  assert.equal(reservations.filter((item) => item.status === 201).length, 30);
  assert.equal(reservations.filter((item) => item.status === 400 && item.data.code === "23514").length, 1);
  const audit = await as("superadmin", "/audit_logs?entity_type=in.(crm_opportunities,crm_contacts,crm_proposals,crm_acceptances)&select=actor_id,action,details");
  assert.equal(audit.status, 200);
  assert(audit.data.some((item) => item.actor_id === users.commercial.id));
  assert(audit.data.every((item) => Object.keys(item.details).length === 0));
  console.log("Auth e RLS reais nos cinco perfis; autoria, trilha mínima, revisão imutável, aceite único, rascunho idempotente, pagamento manual e 30/31 vagas concorrentes.");
}
