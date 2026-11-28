// Exportação canônica dos estabelecimentos publicados para o Supabase (etapa 6).
// Usa as mesmas funções do portal (organizations → publishedOrganizations), então
// filtros, enriquecimentos e correções editoriais são exatamente os do site.
// Uso: node --import tsx scripts/supabase/export-organizations.ts
import { mkdir, writeFile } from "node:fs/promises";
import { organizations } from "../../lib/data";
import { publishedOrganizations } from "../../lib/public-directory";
import { isFeaturedOrganization } from "../../lib/search";
import { categoryForOrganization } from "../../lib/service-taxonomy";
import { featuredProfessionalSlugs } from "../../lib/featured-professionals";

function neighborhoodFrom(address: string, explicit?: string) {
  if (explicit) return explicit;
  const tail = address.split(",").map((part) => part.trim()).filter(Boolean).at(-1) ?? "";
  return tail && !/\d/.test(tail) && tail.length <= 40 ? tail : null;
}
function publicContact(value?: string) {
  return value && /\d{8,}/.test(value.replace(/\D/g, "")) ? value : null;
}

const published = await publishedOrganizations(organizations);
const rows = published.map((item, index) => {
  const category = categoryForOrganization(item);
  const featured = isFeaturedOrganization(item.slug);
  return {
    slug: item.slug,
    name: item.name,
    category: item.category,
    category_key: category?.key ?? item.categoryKey ?? null,
    category_label: category?.label ?? null,
    subcategories: item.subcategories ?? [],
    aliases: item.aliases ?? [],
    keywords: item.keywords ?? [],
    city: item.city,
    address: item.address || null,
    neighborhood: neighborhoodFrom(item.address, item.neighborhood),
    phone: publicContact(item.phone),
    whatsapp: publicContact(item.whatsapp),
    website: item.website ?? null,
    instagram: item.instagram ?? null,
    hours: item.hours ?? null,
    summary: item.publicSummary ?? item.summary ?? null,
    services: item.services ?? [],
    logo_url: item.logoUrl ?? null,
    cover_image_url: item.coverImageUrl ?? null,
    map_url: item.mapUrl ?? null,
    verification_status: item.verificationStatus ?? null,
    publication_status: item.publicationStatus ?? null,
    last_verified_at: item.lastVerifiedAt ?? null,
    source_urls: item.sourceUrls ?? (item.source ? [item.source] : []),
    display_order: item.displayOrder ?? null,
    // Ordem efetiva no portal: a lista já sai ordenada por displayOrder.
    portal_position: index + 1,
    relationship: item.relationship ?? "organic",
    // Destaque comercial vem de isFeaturedOrganization (lib/search.ts); não há
    // contrato, plano ou vigência registrados no código.
    featured,
    featured_kind: featured ? "commercial" : null,
    sponsored: Boolean(item.sponsored),
    public_record: item,
  };
});

const out = new URL("../../out/supabase/", import.meta.url);
await mkdir(out, { recursive: true });
await writeFile(new URL("organizations.json", out), JSON.stringify(rows, null, 1));
await writeFile(new URL("featured-professionals.json", out), JSON.stringify([...featuredProfessionalSlugs].sort(), null, 1));
const byCategory: Record<string, number> = {};
for (const row of rows) byCategory[row.category_key ?? "sem-categoria"] = (byCategory[row.category_key ?? "sem-categoria"] ?? 0) + 1;
console.log(`Estabelecimentos publicados: ${rows.length} (brutos: ${organizations.length})`);
console.log("Por categoria:", byCategory);
console.log("Destaques comerciais:", rows.filter((row) => row.featured).map((row) => row.slug));
console.log("Profissionais em destaque (curadoria):", featuredProfessionalSlugs.size);
console.log("Duplicidade de slug:", rows.length - new Set(rows.map((row) => row.slug)).size);
