import snapshot from "./data/public-editorial-metadata.json";

type Position = { slug: string; position: number | null };
type Update = { slug: string; date: string | null };
export type PublicEditorialMetadata = {
  articles: Position[];
  magazines: Position[];
  organizations: Update[];
};

const metadata = snapshot as PublicEditorialMetadata | null;

function joinRows<T extends { slug: string }, R extends { slug: string }>(items: T[], rows: R[]) {
  const bySlug = new Map(rows.map((row) => [row.slug, row]));
  if (bySlug.size !== rows.length || rows.length !== items.length) {
    throw new Error("Public editorial metadata does not cover the static catalog");
  }
  return items.map((item) => {
    const row = bySlug.get(item.slug);
    if (!row) throw new Error(`Public editorial metadata missing ${item.slug}`);
    return { item, row };
  });
}

export function applyEditorialOrder<T extends { slug: string }>(
  items: T[],
  kind: "articles" | "magazines",
  source = metadata,
): T[] {
  if (!source) return items;
  const direction = kind === "articles" ? 1 : -1;
  return joinRows(items, source[kind])
    .sort(({ row: a }, { row: b }) => {
      if (a.position === null) return b.position === null ? a.slug.localeCompare(b.slug) : 1;
      if (b.position === null) return -1;
      return (a.position - b.position) * direction || a.slug.localeCompare(b.slug);
    })
    .map(({ item }) => item);
}

export function applyOrganizationDates<T extends { slug: string; updatedAt?: string }>(
  items: T[],
  source = metadata,
): T[] {
  if (!source) return items;
  return joinRows(items, source.organizations)
    .map(({ item, row }) => ({ ...item, updatedAt: row.date ?? undefined }));
}
