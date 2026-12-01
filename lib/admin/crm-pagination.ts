export async function readCrmPortfolio<T extends { id: string }>(
  readPage: (after: string | null, limit: number) => PromiseLike<{ data: T[] | null; error: unknown }>,
  limit = 200,
): Promise<T[]> {
  const rows: T[] = [];
  let after: string | null = null;

  for (;;) {
    const page = await readPage(after, limit);
    if (page.error) throw page.error;
    if (!page.data) throw new Error("A consulta da carteira não retornou dados.");
    for (const row of page.data) {
      if (after !== null && row.id <= after) throw new Error("A paginação da carteira perdeu a ordenação.");
      rows.push(row);
      after = row.id;
    }
    if (page.data.length < limit) return rows;
  }
}
