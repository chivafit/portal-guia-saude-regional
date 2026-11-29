import test from "node:test";
import assert from "node:assert/strict";
import { APPROVED_CATALOG, FOUNDER_OFFER, SPONSOR_MINIMUM } from "../../lib/admin/approved-commercial-catalog";
test("preços aprovados em centavos", () => {
  assert.deepEqual(APPROVED_CATALOG.map(p => p.monthly), [0,4990,9990,19990,14990,29990,49990]);
  assert.deepEqual(APPROVED_CATALOG.map(p => p.yearly), [0,49900,99900,199900,null,null,null]);
  assert.equal(new Set(APPROVED_CATALOG.map(p => p.name)).size, 7);
  assert.deepEqual(FOUNDER_OFFER, {monthly:6990,months:12,capacity:30,basePlan:"Destaque"});
  assert.equal(SPONSOR_MINIMUM,99000);
});
