import assert from "node:assert/strict";
import test from "node:test";
import { applyEditorialOrder, applyOrganizationDates } from "../lib/public-editorial-metadata.ts";

const metadata = {
  articles: [{ slug:"existente", position:2 }, { slug:"retirado", position:1 }],
  magazines: [],
  organizations: [{ slug:"existente", date:"2026-09-01" }],
};

test("snapshot aceita matéria nova e omite a retirada mantendo as posições conhecidas", () => {
  const current = [{ slug:"nova" }, { slug:"existente" }];
  assert.deepEqual(applyEditorialOrder(current,"articles",metadata,true).map(row=>row.slug), ["existente","nova"]);
  assert.throws(() => applyEditorialOrder(current,"articles",metadata), /metadata missing/);
});

test("datas editoriais existentes continuam restritas às organizações presentes", () => {
  const current = [{ slug:"nova" }, { slug:"existente" }];
  assert.deepEqual(applyOrganizationDates(current,metadata,true), [
    { slug:"nova" }, { slug:"existente",updatedAt:"2026-09-01" },
  ]);
});
