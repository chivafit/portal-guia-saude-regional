import { Suspense } from "react";
import { ServicesDirectory } from "@/components/services/ServicesDirectory";
import { organizations } from "@/lib/data";
import { publishedOrganizations } from "@/lib/public-directory";
import { categoryOptionsFor } from "@/lib/service-taxonomy";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata("Clínicas e serviços", "Encontre clínicas, hospitais, odontologia, academias e outros serviços de saúde publicados em Piumhi.", "/empresas");

export default async function CompaniesPage() {
  const source = await publishedOrganizations(organizations);
  const categories = categoryOptionsFor(source).map(({ key, label, count }) => ({ key, label, count }));
  return <main className="company-directory-page cs-page">
    <Suspense fallback={<div className="cs-shell" role="status">Carregando clínicas e serviços…</div>}><ServicesDirectory organizations={source.map((item) => ({
      slug: item.slug, name: item.name, category: item.category, city: item.city, address: item.address,
      phone: item.phone, whatsapp: item.whatsapp, summary: item.publicSummary ?? item.summary,
      aliases: item.aliases, categoryKey: item.categoryKey, subcategories: item.subcategories,
      keywords: item.keywords, services: item.services, logoUrl: item.logoUrl, coverImageUrl: item.coverImageUrl,
      website: item.website, neighborhood: item.neighborhood, hours: item.hours, mapUrl: item.mapUrl, displayOrder: item.displayOrder,
      updatedAt: item.updatedAt, publicationStatus: item.publicationStatus,
    }))} categories={categories} /></Suspense>
  </main>;
}
