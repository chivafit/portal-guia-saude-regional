// The checked-in snapshot is empty. Only an explicit local shadow build fills it.
import snapshot from "./snapshot.json" with { type: "json" };
import catalog from "./catalog-order.json" with { type: "json" };
import { orderPublicRows } from "./order";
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
const active = Object.keys(snap).length > 0;
export const dataSourceMode = active ? "snapshot" : "static";

const professionalRows = active ? orderPublicRows(snap.professionals, catalog.order.professionals, "profissionais") : null;
const organizationRows = active ? orderPublicRows(snap.organizations, catalog.order.organizations, "estabelecimentos") : null;
export const sourceProfessionals = professionalRows?.map(professionalFromPublic) ?? null;
export const sourceOrganizations = organizationRows?.map(organizationFromPublic) ?? null;
export const sourceArticles = active ? orderPublicRows(snap.articles, catalog.order.articles, "matérias").map(articleFromPublic) : null;
export const sourcePodcasts = active ? orderPublicRows(snap.podcasts, catalog.order.podcasts, "podcasts").map(podcastFromPublic) : null;
export const sourceMagazines = active ? orderPublicRows(snap.magazines, catalog.order.magazines, "revistas").map(magazineFromPublic) : null;
export const sourceEditorialHighlights = professionalRows
  ? new Set(professionalRows.filter((row) => row.featured_kind === "editorial").map((row) => row.slug))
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
