// Etapa 13: regras de exibição da área do titular.
import test from "node:test";
import assert from "node:assert/strict";
import { buildChanges, checkPhoto, dateBR, paymentLabel, profileGaps, submissionPath, targetsOf, type MyPayment } from "../../lib/auth/panel.ts";
import { emptyAccess } from "../../lib/auth/access.ts";

test("pedido leva só os campos preenchidos e respeita os limites", () => {
  const changes = buildChanges({ phone: "  (37) 3371-0000 ", hours: "", summary: "x".repeat(2000) });
  assert.deepEqual(Object.keys(changes), ["phone", "summary"]);
  assert.equal(changes.phone, "(37) 3371-0000");
  assert.equal(changes.summary.length, 1200);
});

test("foto: só JPG, PNG ou WebP até 5 MB", () => {
  assert.equal(checkPhoto({ type: "image/jpeg", size: 1000 }), null);
  assert.match(checkPhoto({ type: "image/gif", size: 1000 }) ?? "", /JPG, PNG ou WebP/);
  assert.match(checkPhoto({ type: "image/png", size: 5 * 1024 * 1024 + 1 }) ?? "", /5 MB/);
  assert.match(checkPhoto({ type: "image/webp", size: 0 }) ?? "", /vazio/);
});

test("foto vai para a pasta privada do próprio usuário", () => {
  const path = submissionPath("u-1", { type: "professional", entity: { id: "p-9", name: "Dra. A" } }, "image/webp", new Date("2026-12-01T10:20:30Z"));
  assert.equal(path, "u-1/professional-p-9-20261201T102030.webp");
});

test("lista do que falta segue a matriz de qualidade", () => {
  assert.deepEqual(profileGaps(undefined), ["O perfil ainda não está publicado no guia."]);
  const gaps = profileGaps({ primaryPhone: "", primaryWhats: "", registration: "CRM-MG a validar", locations: [{ address: "Rua A, 10" }], hasRealPhoto: false, summary: "Clínico", services: [] });
  assert.deepEqual(gaps, ["Telefone ou WhatsApp de contato", "Registro no conselho profissional", "Foto do profissional", "Serviços e procedimentos"]);
  assert.deepEqual(profileGaps({ primaryPhone: "3333", registration: "CRM-MG 1", locations: [{ address: "Rua A" }], hasRealPhoto: true, summary: "Sim", services: ["Consulta"] }), []);
});

test("datas do banco sem deslocamento de fuso e pagamento em atraso", () => {
  assert.equal(dateBR("2027-11-30"), "30/11/2027");
  assert.equal(dateBR(null), "—");
  const base: MyPayment = { id: "1", contract_id: "c", advertiser_name: "A", contract_label: null, due_date: "2026-12-10", amount: 69.9, status: "pending", paid_at: null, method: null, refunded: 0 };
  assert.equal(paymentLabel(base, "2026-12-11"), "Em atraso");
  assert.equal(paymentLabel(base, "2026-12-10"), "Pendente");
  assert.equal(paymentLabel({ ...base, status: "paid", refunded: 10 }, "2026-12-11"), "Pago (estorno parcial)");
});

test("cadastros vinculados na ordem profissional, estabelecimento, anunciante", () => {
  const targets = targetsOf({ ...emptyAccess, advertisers: [{ id: "a", name: "A" }], professionals: [{ id: "p", name: "P" }], organizations: [{ id: "o", name: "O" }] });
  assert.deepEqual(targets.map((t) => t.type), ["professional", "organization", "advertiser"]);
});
