import assert from "node:assert/strict";
import test from "node:test";
import { calculateGoalProgress, parseGoalTargetCents } from "@/lib/admin/commercial-goals";
import { formatCents } from "@/lib/admin/format";

test("formats cent values in BRL, including negative and null values", () => {
  assert.equal(formatCents(359650), "R$ 3.596,50");
  assert.equal(formatCents(-1), "-R$ 0,01");
  assert.equal(formatCents(null), "—");
  assert.equal(formatCents(Number.NaN), "—");
  assert.equal(formatCents(1.5), "—");
});

test("parses goal targets as strict decimal currency in integer cents", () => {
  assert.equal(parseGoalTargetCents("3596,50"), 359650);
  assert.equal(parseGoalTargetCents("3596.50"), 359650);
  assert.equal(parseGoalTargetCents("0"), 0);
  for (const invalid of ["", "-1", "1.001", "1,001", "1e3", "R$ 10", "90071992547409.92"]) {
    assert.equal(parseGoalTargetCents(invalid), null, invalid);
  }
});

test("calculates attainment and remaining amount from integer cents", () => {
  assert.deepEqual(calculateGoalProgress(10000, 2500), { realizedCents: 2500, remainingCents: 7500, attainmentPercent: 25 });
  assert.deepEqual(calculateGoalProgress(10000, 12000), { realizedCents: 12000, remainingCents: 0, attainmentPercent: 120 });
  assert.equal(calculateGoalProgress(0, 0)?.attainmentPercent, 100);
  assert.equal(calculateGoalProgress(0, 1)?.attainmentPercent, null);
  assert.equal(calculateGoalProgress(10000, null), null);
  assert.equal(calculateGoalProgress(-1, 10), null);
});
