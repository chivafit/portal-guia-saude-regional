// The checked-in snapshot is empty. Only an explicit local shadow build fills it.
import snapshot from "./snapshot.json";
import catalog from "./catalog-order.json";
import {
  articleFromPublic, magazineFromPublic, organizationFromPublic, podcastFromPublic, professionalFromPublic,
  type PublicArticleRow, type PublicMagazineRow, type PublicOrganizationRow, type PublicPodcastRow, type PublicProfessionalRow,
} from "./mappers";

type Snapshot = {
  professionals?: PublicProfessionalRow[];
  organizations?: PublicOrganizationRow[];
  articles?: PublicArticleRow[];
  podcasts?: PublicPodcastRow[];
  magazines?: PublicMagazineRow[];
};

const snap: Snapshot = snapshot as Snapshot;
const active = Array.isArray(snap.professionals);
export const dataSourceMode = active ? "snapshot" : "static";

function ordered<T extends { slug: string }>(rows: T[] | undefined, slugs: string[], collection: string): T[] {
  const lookup = new Map(rows?.map((row) => [row.slug, row]));
  if (rows?.length !== slugs.length || lookup.size !== slugs.length) {
    throw new Error(`Snapshot incompleto ou duplicado: ${collection}`);
  }
  return slugs.map((slug) => {
    const row = lookup.get(slug);
    if (!row) throw new Error(`Slug ausente no snapshot de ${collection}: ${slug}`);
    return row;
  });
}

const professionalRows = active ? ordered(snap.professionals, catalog.order.professionals, "profissionais") : null;
const organizationRows = active ? ordered(snap.organizations, catalog.order.organizations, "estabelecimentos") : null;
export const sourceProfessionals = professionalRows?.map(professionalFromPublic) ?? null;
export const sourceOrganizations = organizationRows?.map(organizationFromPublic) ?? null;
export const sourceArticles = active ? ordered(snap.articles, catalog.order.articles, "matérias").map(articleFromPublic) : null;
export const sourcePodcasts = active ? ordered(snap.podcasts, catalog.order.podcasts, "podcasts").map(podcastFromPublic) : null;
export const sourceMagazines = active ? ordered(snap.magazines, catalog.order.magazines, "revistas").map(magazineFromPublic) : null;
export const sourceEditorialHighlights = professionalRows
  ? new Set(catalog.professionalHighlights.filter((slug) => professionalRows.some((row) => row.slug === slug && row.featured_kind === "editorial")))
  : null;
export const sourceCommercialOrganizations = organizationRows
  ? new Set(organizationRows.filter((row) => row.featured_kind === "commercial").map((row) => row.slug))
  : null;

export function sourceOrganizationSlugs(slug: string): readonly string[] {
  return (catalog.organizationsForProfessional as Record<string, string[]>)[slug] ?? [];
}

export function sourceArticleProfile(slug: string): string | undefined {
  return (catalog.articleProfiles as Record<string, string>)[slug];
}
