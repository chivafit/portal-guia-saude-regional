export function orderPublicRows<T extends { slug: string }>(
  rows: T[] | undefined,
  previousOrder: readonly string[],
  collection: string,
): T[] {
  if (!Array.isArray(rows)) {
    throw new Error(`Coleção ausente no snapshot: ${collection}`);
  }

  const bySlug = new Map<string, T>();
  for (const row of rows) {
    if (!row?.slug || bySlug.has(row.slug)) {
      throw new Error(`Slug inválido ou duplicado no snapshot: ${collection}`);
    }
    bySlug.set(row.slug, row);
  }

  const ordered: T[] = [];
  for (const slug of previousOrder) {
    const row = bySlug.get(slug);
    if (row) {
      ordered.push(row);
      bySlug.delete(slug);
    }
  }
  const newSlugs = [...bySlug.keys()].sort();
  for (const slug of newSlugs) ordered.push(bySlug.get(slug)!);
  return ordered;
}
