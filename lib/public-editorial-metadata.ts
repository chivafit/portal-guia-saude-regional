import snapshot from "./data/public-editorial-metadata.json" with { type: "json" };

type Position = { slug: string; position: number | null };
type Update = { slug: string; date: string | null };
export type PublicEditorialMetadata = {
  articles: Position[];
  magazines: Position[];
  organizations: Update[];
};

const metadata = snapshot as PublicEditorialMetadata | null;

function joinRows<T extends { slug: string }, R extends { slug: string }>(items: T[], rows: R[], changingCatalog: boolean) {
  const bySlug = new Map(rows.map((row) => [row.slug, row]));
  if (bySlug.size !== rows.length || (!changingCatalog && rows.length !== items.length)) {
    throw new Error("Public editorial metadata does not cover the static catalog");
  }
  return items.map((item) => {
    const row = bySlug.get(item.slug);
    if (!row && !changingCatalog) throw new Error(`Public editorial metadata missing ${item.slug}`);
    return { item, row };
  });
}

export function applyEditorialOrder<T extends { slug: string }>(
  items: T[],
  kind: "articles" | "magazines",
  source = metadata,
  changingCatalog = false,
): T[] {
  if (!source) return items;
  const direction = kind === "articles" ? 1 : -1;
  return joinRows(items, source[kind], changingCatalog)
    .sort(({ item: a, row: aRow }, { item: b, row: bRow }) => {
      const aPosition = aRow?.position ?? null;
      const bPosition = bRow?.position ?? null;
      if (aPosition === null) return bPosition === null ? a.slug.localeCompare(b.slug) : 1;
      if (bPosition === null) return -1;
      return (aPosition - bPosition) * direction || a.slug.localeCompare(b.slug);
    })
    .map(({ item }) => item);
}

export function applyOrganizationDates<T extends { slug: string; updatedAt?: string }>(
  items: T[],
  source = metadata,
  changingCatalog = false,
): T[] {
  if (!source) return items;
  return joinRows(items, source.organizations, changingCatalog)
    .map(({ item, row }) => (row ? { ...item, updatedAt: row.date ?? undefined } : item));
}
