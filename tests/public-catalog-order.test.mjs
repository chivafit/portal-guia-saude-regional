import assert from "node:assert/strict";
import test from "node:test";
import { orderPublicRows } from "../lib/source/order.ts";

test("preserva a ordem, retira despublicados e inclui novos slugs", () => {
  const existing = { slug: "profissional-b" };
  const received = [{ slug: "novo-z" }, existing, { slug: "novo-a" }];
  const ordered = orderPublicRows(received, ["retirado", existing.slug], "profissionais");
  assert.deepEqual(ordered.map(({ slug }) => slug), ["profissional-b", "novo-a", "novo-z"]);
  assert.equal(ordered[0], existing);
  assert.deepEqual(received.map(({ slug }) => slug), ["novo-z", "profissional-b", "novo-a"]);
});

test("coleção explicitamente vazia é diferente de coleção ausente", () => {
  assert.deepEqual(orderPublicRows([], ["retirado"], "matérias"), []);
  assert.throws(() => orderPublicRows(undefined, [], "matérias"), /Coleção ausente/);
});

test("rejeita slug duplicado antes de gerar o portal", () => {
  assert.throws(() => orderPublicRows([{ slug: "duplicado" }, { slug: "duplicado" }], [], "revistas"), /duplicado/);
});
