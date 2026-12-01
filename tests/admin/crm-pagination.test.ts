import assert from "node:assert/strict";
import test from "node:test";
import { readCrmPortfolio } from "../../lib/admin/crm-pagination";

for (const size of [201, 501, 1001]) {
  test(`carteira mantém ${size} registros ao paginar com inserção atrás do cursor`, async () => {
    const original = Array.from({ length: size }, (_, index) => ({ id: String(index + 1).padStart(5, "0") }));
    let calls = 0;
    const result = await readCrmPortfolio(async (after, limit) => {
      calls++;
      const visible = calls === 1 ? original : [{ id: "00000" }, ...original];
      return { data: visible.filter(row => after === null || row.id > after).slice(0, limit), error: null };
    });
    assert.deepEqual(result, original);
    assert.equal(calls, Math.ceil(size / 200));
  });
}

test("carteira rejeita cursor repetido e erros PostgREST", async () => {
  await assert.rejects(readCrmPortfolio(async () => ({ data: [{ id: "1" }], error: null }), 1), /ordenação/);
  await assert.rejects(readCrmPortfolio(async () => ({ data: null, error: new Error("404") })), /404/);
});
