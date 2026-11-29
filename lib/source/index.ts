// Seleção da fonte dos dados públicos (etapa 10).
// - "static" (padrão): dados do código, como sempre.
// - "snapshot": build sombra local. `lib/source/snapshot.json` recebe a projeção
//   pública exportada do Supabase (só campos permitidos) e o site é gerado a partir
//   dela, sem publicar nada no banco. No repositório o arquivo fica vazio ({}).
import snapshot from "./snapshot.json";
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

const snap = snapshot as Snapshot;
export const dataSourceMode: "static" | "snapshot" = Array.isArray(snap.professionals) ? "snapshot" : "static";
const active = dataSourceMode === "snapshot";

const byOrder = <T extends { display_order?: number | null }>(rows: T[]) =>
  rows.map((row, index) => ({ row, index })).sort((a, b) => (a.row.display_order ?? 1e9) - (b.row.display_order ?? 1e9) || a.index - b.index).map(({ row }) => row);
export const sourceProfessionals = active ? byOrder(snap.professionals!).map(professionalFromPublic) : null;
export const sourceOrganizations = active ? byOrder(snap.organizations ?? []).map(organizationFromPublic) : null;
export const sourceArticles = active ? (snap.articles ?? []).map(articleFromPublic) : null;
export const sourcePodcasts = active ? (snap.podcasts ?? []).map(podcastFromPublic).sort((a, b) => b.publishedAt.localeCompare(a.publishedAt)) : null;
export const sourceMagazines = active ? (snap.magazines ?? []).map(magazineFromPublic) : null;
export const sourceEditorialHighlights = active ? new Set(snap.professionals!.filter((row) => row.featured_kind === "editorial").map((row) => row.slug)) : null;
export const sourceCommercialOrganizations = active ? new Set((snap.organizations ?? []).filter((row) => row.featured_kind === "commercial").map((row) => row.slug)) : null;
