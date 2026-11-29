// Converte a projeção pública do Supabase (views public_* / coluna public_data) nos
// tipos já usados pelas páginas. Só lê campos da lista permitida da etapa 10.3;
// nunca recebe colunas internas. Campos ausentes ficam vazios: não se inventa dado.
import type { Article, MagazineEdition, Organization, PodcastEpisode, Professional, ProfessionalLocation } from "../data";

type Json = Record<string, unknown>;
const str = (value: unknown) => (typeof value === "string" ? value : "");
const opt = (value: unknown) => (typeof value === "string" && value.trim() ? value : undefined);
const strArray = (value: unknown) => (Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : []);

export type PublicProfessionalRow = { slug: string; display_order?: number | null; featured?: boolean | null; featured_kind?: string | null; city_slug?: string | null; data: Json; specialty_slugs?: string[] };
export type PublicOrganizationRow = { slug: string; featured?: boolean | null; featured_kind?: string | null; city_slug?: string | null; category_key?: string | null; display_order?: number | null; portal_position?: number | null; data: Json };
export type PublicArticleRow = { slug: string; title?: string | null; cover_url?: string | null; body_html?: string | null; data: Json };
export type PublicPodcastRow = { slug: string; data: Json };
export type PublicMagazineRow = { slug: string; cover_url?: string | null; media_url?: string | null; flipbook_dir?: string | null; data: Json };

/** wa.me/5537999999999?text=… → 5537999999999 */
function whatsappDigits(href: unknown) {
  const match = /wa\.me\/(\d+)/.exec(str(href));
  return match ? match[1] : undefined;
}

export function professionalFromPublic(row: PublicProfessionalRow): Professional {
  const d = row.data ?? {};
  const locations: ProfessionalLocation[] = (Array.isArray(d.locations) ? d.locations : []).map((raw) => {
    const location = raw as Json;
    return {
      name: str(location.name),
      address: opt(location.address),
      phone: opt(location.phoneLabel) ?? opt(location.phone),
      whatsapp: whatsappDigits(location.whatsappHref),
      mapUrl: opt(location.mapHref),
    };
  });
  return {
    slug: row.slug,
    name: str(d.name),
    profession: str(d.profession),
    specialty: str(d.specialty),
    city: str(d.city) || "Piumhi",
    organization: str(d.organization),
    locations: locations.length ? locations : undefined,
    registration: str(d.registration),
    verified: d.verified === true,
    summary: str(d.summary),
    audience: strArray(d.audience).length ? strArray(d.audience) : undefined,
    education: opt(d.education),
    insuranceInfo: opt(d.insuranceInfo),
    confirmedAt: opt(d.confirmedAt),
    // Contatos pessoais não fazem parte da projeção pública: os telefones exibidos
    // são os dos locais de atendimento (locations), como no portal atual.
    phone: "",
    whatsapp: "",
    services: strArray(d.services),
    imageUrl: opt(d.imageUrl),
    publicationStatus: "published",
    featured: row.featured_kind === "editorial" || row.featured_kind === "commercial" ? true : undefined,
  };
}

export function organizationFromPublic(row: PublicOrganizationRow): Organization {
  const d = row.data ?? {};
  return {
    slug: row.slug,
    name: str(d.name),
    aliases: strArray(d.aliases).length ? strArray(d.aliases) : undefined,
    category: str(d.category),
    categoryKey: opt(d.categoryKey) ?? row.category_key ?? undefined,
    subcategories: strArray(d.subcategories).length ? strArray(d.subcategories) : undefined,
    keywords: strArray(d.keywords).length ? strArray(d.keywords) : undefined,
    city: str(d.city) || "Piumhi",
    address: str(d.address),
    phone: str(d.phone),
    whatsapp: opt(d.whatsapp),
    // `summary` do registro legado pode conter nota interna e não é exposto. O portal
    // sempre publicou publicSummary ou esta frase-padrão (mesma regra de lib/data.ts).
    summary: opt(d.publicSummary) ?? `Informações públicas reunidas a partir da fonte indicada. Confirme detalhes diretamente com ${str(d.name)}.`,
    publicSummary: opt(d.publicSummary),
    services: strArray(d.services),
    logoUrl: opt(d.logoUrl),
    coverImageUrl: opt(d.coverImageUrl),
    hours: opt(d.hours),
    website: opt(d.website),
    mapUrl: opt(d.mapUrl),
    displayOrder: typeof d.displayOrder === "number" ? d.displayOrder : row.display_order ?? undefined,
    publicationStatus: "published",
    featured: row.featured_kind === "commercial" ? true : undefined,
  };
}

export function articleFromPublic(row: PublicArticleRow): Article {
  const d = row.data ?? {};
  const body = Array.isArray(d.body) ? strArray(d.body) : str(d.body) ? str(d.body).split(/\n{2,}/) : undefined;
  return {
    slug: row.slug,
    category: str(d.category),
    title: str(d.title) || str(row.title),
    excerpt: str(d.excerpt),
    city: str(d.city),
    author: opt(d.author),
    authorRole: opt(d.authorRole),
    date: opt(d.date),
    readingTime: opt(d.readingTime),
    episodeSlug: opt(d.episodeSlug),
    professionalSlug: opt(d.professionalSlug),
    imageUrl: opt(row.cover_url),
    body,
  };
}

export function podcastFromPublic(row: PublicPodcastRow): PodcastEpisode {
  const d = row.data ?? {};
  return {
    slug: row.slug,
    guest: str(d.guest),
    role: str(d.role),
    topic: str(d.topic),
    publishedAt: str(d.publishedAt),
    duration: str(d.duration),
    status: str(d.status),
    episodeUrl: opt(d.episodeUrl),
    imageUrl: opt(d.imageUrl),
    professionalSlugs: strArray(d.professionalSlugs).length ? strArray(d.professionalSlugs) : undefined,
  };
}

export function magazineFromPublic(row: PublicMagazineRow): MagazineEdition {
  const d = row.data ?? {};
  const flipbook = d.flipbook as { dir?: unknown; pages?: unknown } | undefined;
  return {
    slug: row.slug,
    number: str(d.number),
    year: str(d.year),
    title: str(d.title),
    description: str(d.description),
    editorial: opt(d.editorial),
    featured: d.featured === true,
    articleSlugs: strArray(d.articleSlugs).length ? strArray(d.articleSlugs) : undefined,
    coverUrl: opt(d.coverUrl) ?? opt(row.cover_url),
    pdfUrl: opt(row.media_url),
    flipbook: flipbook && typeof flipbook.dir === "string" && typeof flipbook.pages === "number" ? { dir: flipbook.dir, pages: flipbook.pages } : undefined,
  };
}
