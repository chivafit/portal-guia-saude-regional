import { randomUUID } from "node:crypto";
import { rename, rm, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

const collections = ["professionals", "organizations", "articles", "podcasts", "magazines", "specialties"];

export async function captureCatalog(endpoint, key) {
  const entries = await Promise.all(collections.map(async name => [name, await readCollection(endpoint, key, name)]));
  if (entries.every(([, rows]) => rows.length === 0)) throw new Error("Catálogo vazio.");
  return Object.fromEntries(entries);
}

async function readCollection(endpoint, key, collection) {
  const url = new URL(endpoint);
  url.pathname = url.pathname.replace(/\/$/, "") + "/public_" + collection;
  url.searchParams.set("order", "slug.asc");
  if (collection === "specialties") url.searchParams.set("select", "id,slug,name,category,synonyms,icon");
  const rows = [];
  const slugs = new Set();
  let total;
  const pageSize = 100;
  do {
    const start = rows.length;
    const response = await fetch(url, {
      redirect: "error",
      signal: AbortSignal.timeout(10_000),
      headers: {
        Prefer: "count=exact",
        "Range-Unit": "items",
        Range: `${start}-${start + pageSize - 1}`,
        ...(key ? { apikey: key } : {}),
      },
    });
    if (!response.ok) throw new Error(`${collection}: HTTP ${response.status}`);
    const range = /^(?:(\d+)-(\d+)|\*)\/(\d+)$/.exec(response.headers.get("content-range") ?? "");
    const page = await response.json();
    const count = Number(range?.[3]);
    if (!range || !Array.isArray(page) || (total !== undefined && total !== count) ||
        (page.length && (Number(range[1]) !== start || Number(range[2]) !== start + page.length - 1)) ||
        (!page.length && count > start) || start + page.length > count) {
      throw new Error(`${collection}: projeção incompleta ou alterada durante a leitura`);
    }
    total = count;
    for (const row of page) {
      if (typeof row?.slug !== "string" || !row.slug || slugs.has(row.slug)) {
        throw new Error(`${collection}: slug inválido ou duplicado`);
      }
      slugs.add(row.slug);
      rows.push(row);
    }
  } while (rows.length < total);
  return rows;
}

if (import.meta.url === new URL(process.argv[1], "file:").href) {
  const endpoint = new URL(process.env.CATALOG_REST_URL ?? "http://127.0.0.1:58776");
  const key = process.env.CATALOG_PUBLISHABLE_KEY ?? "";
  const output = resolve(process.argv[2] ?? "lib/source/snapshot.json");
  if (endpoint.protocol !== "http:" || endpoint.hostname !== "127.0.0.1" || !endpoint.port || endpoint.username || endpoint.password) {
    throw new Error("Este ensaio aceita somente PostgREST local no endereço 127.0.0.1.");
  }
  const catalog = await captureCatalog(endpoint, key);
  const draft = `${output}.${randomUUID()}.tmp`;
  try {
    await writeFile(draft, JSON.stringify(catalog) + "\n", { flag: "wx", mode: 0o600 });
    await rename(draft, output);
  } finally {
    await rm(draft, { force: true });
  }
  console.log(JSON.stringify(Object.fromEntries(Object.entries(catalog).map(([name, rows]) => [name, rows.length]))));
}
