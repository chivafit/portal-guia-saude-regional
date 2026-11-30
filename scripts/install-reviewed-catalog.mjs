import { createHash, randomUUID } from "node:crypto";
import { readFile, rename, rm, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

const collections = ["professionals", "organizations", "articles", "podcasts", "magazines", "specialties"];
const maxBytes = 2 * 1024 * 1024;

export async function installReviewedCatalog({ bytes, expected, destination }) {
  if (!/^[a-f0-9]{64}$/.test(expected ?? "")) throw new Error("Hash aprovado indisponível.");
  if (bytes.byteLength > maxBytes) throw new Error("Catálogo excede o limite do build de laboratório.");
  if (createHash("sha256").update(bytes).digest("hex") !== expected) throw new Error("Catálogo diverge do hash aprovado.");

  const catalog = JSON.parse(bytes.toString("utf8"));
  if (!catalog || Object.keys(catalog).length !== collections.length ||
      !collections.every(name => Array.isArray(catalog[name])) ||
      collections.every(name => catalog[name].length === 0)) {
    throw new Error("Catálogo aprovado incompleto ou vazio.");
  }
  for (const name of collections) {
    const slugs = new Set();
    for (const row of catalog[name]) {
      if (typeof row?.slug !== "string" || !row.slug || slugs.has(row.slug)) {
        throw new Error(`Projeção inválida: ${name}.`);
      }
      slugs.add(row.slug);
    }
  }

  const temp = `${destination}.${randomUUID()}.tmp`;
  try {
    await writeFile(temp, bytes, { flag: "wx", mode: 0o600 });
    await rename(temp, destination);
  } finally {
    await rm(temp, { force: true });
  }
}

if (import.meta.url === new URL(process.argv[1], "file:").href) {
  const file = process.env.CENTRAL_REVIEWED_CATALOG_FILE;
  const expected = process.env.CENTRAL_REVIEWED_CATALOG_SHA256;
  const secret = process.env.CENTRAL_CATALOG_READ_SECRET;
  let bytes;
  if (file) {
    bytes = await readFile(file);
  } else {
    if (!/^[a-f0-9]{64}$/.test(expected ?? "") || !/^[a-f0-9]{64}$/.test(secret ?? "")) {
      throw new Error("Localização do catálogo aprovado indisponível.");
    }
    const url = `https://guia-saude-central-auth-lab.guia-sa-de-laborat-rio.workers.dev/catalog/${expected}`;
    const response = await fetch(url, {
      headers: { authorization: `Bearer ${secret}` },
      redirect: "error",
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok || response.headers.get("x-central-sha256") !== expected) {
      throw new Error("O executor não disponibilizou o catálogo aprovado.");
    }
    bytes = Buffer.from(await response.arrayBuffer());
  }
  await installReviewedCatalog({
    bytes,
    expected,
    destination: resolve("lib/source/snapshot.json"),
  });
}
