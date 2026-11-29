import { writeFile } from "node:fs/promises";
import type { PublicEditorialMetadata } from "../lib/public-editorial-metadata";

const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";
if (!key.startsWith("sb_publishable_")) throw new Error("Configure uma chave publicável do Supabase.");
const origin = process.env.NEXT_PUBLIC_SUPABASE_URL;
if (!origin) throw new Error("Configure NEXT_PUBLIC_SUPABASE_URL.");
const project = new URL(origin);
if (project.protocol !== "https:" || project.username || project.password || project.pathname !== "/" || project.search || project.hash) {
  throw new Error("Configure a origem HTTPS do Supabase.");
}

type PublicRow = Record<string, unknown> & { slug: string };

async function readView(view: string, columns: string): Promise<PublicRow[]> {
  const url = new URL(`/rest/v1/${view}`, project);
  url.searchParams.set("select", columns);
  url.searchParams.set("order", "slug.asc");
  const response = await fetch(url, {
    headers: { apikey: key },
    redirect: "error",
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) throw new Error(`${view}: HTTP ${response.status}`);
  const rows = await response.json() as unknown;
  if (!Array.isArray(rows) || !rows.length) throw new Error(`${view}: projeção vazia ou inválida.`);
  return rows.map((row: unknown) => {
    if (!row || typeof row !== "object" || !("slug" in row) || typeof row.slug !== "string" || !row.slug) {
      throw new Error(`${view}: slug inválido.`);
    }
    return row as PublicRow;
  });
}

function positions(rows: PublicRow[]) {
  return rows.map(({ slug, position }) => {
    if (position !== null && (typeof position !== "number" || !Number.isSafeInteger(position))) {
      throw new Error(`Posição inválida: ${slug}`);
    }
    return { slug, position };
  });
}

const [articleRows, magazineRows, organizationRows] = await Promise.all([
  readView("public_article_positions", "slug,position:editorial_position"),
  readView("public_magazines", "slug,position:sort_order"),
  readView("public_organization_update_dates", "slug,date:public_updated_on"),
]);
const snapshot: PublicEditorialMetadata = {
  articles: positions(articleRows),
  magazines: positions(magazineRows),
  organizations: organizationRows.map(({ slug, date }) => {
    if (date !== null && (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date))) {
      throw new Error(`Data pública inválida: ${slug}`);
    }
    return { slug, date };
  }),
};
await writeFile(new URL("../lib/data/public-editorial-metadata.json", import.meta.url), `${JSON.stringify(snapshot, null, 2)}\n`);
