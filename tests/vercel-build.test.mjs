import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("Vercel uses the regular build without preparing a shadow snapshot", async () => {
  const config = JSON.parse(await readFile("vercel.json", "utf8"));
  assert.equal(config.buildCommand, "npm run build:pages");
  if (process.env.VERCEL_ENV === "production") {
    const snapshot = JSON.parse(await readFile("lib/data/public-editorial-metadata.json", "utf8"));
    assert.equal(snapshot, null);
  }
});
