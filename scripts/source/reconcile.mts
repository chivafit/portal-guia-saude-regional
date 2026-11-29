// Etapa 10.4 — Conciliação entre a fonte estática (código) e a projeção pública do
// Supabase. Lê um snapshot exportado só com os campos permitidos (nunca colunas
// internas) e compara campo a campo com o que o portal publica hoje.
//   node --import tsx scripts/source/reconcile.mts <snapshot.json> <saida.json>
import { readFileSync, writeFileSync } from "node:fs";
import { publicProfessionals, publishedOrganizations } from "../../lib/public-directory";
import { articles, magazineEditions, podcasts } from "../../lib/data";
import { featuredProfessionalSlugs } from "../../lib/featured-professionals";
import { buildProfileView } from "../../lib/profile-view";
import { articleFromPublic, magazineFromPublic, organizationFromPublic, podcastFromPublic, professionalFromPublic } from "../../lib/source/mappers";

const [snapshotPath, outPath] = process.argv.slice(2);
const snap = JSON.parse(readFileSync(snapshotPath, "utf8"));

const norm = (value: unknown): unknown => {
  if (value === undefined || value === null || value === "") return null;
  if (Array.isArray(value)) return value.length ? value.map(norm) : null;
  if (typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>).map(([k, v]) => [k, norm(v)] as const).filter(([, v]) => v !== null);
    return entries.length ? Object.fromEntries(entries.sort(([a], [b]) => a.localeCompare(b))) : null;
  }
  return value;
};
const same = (a: unknown, b: unknown) => JSON.stringify(norm(a)) === JSON.stringify(norm(b));

type FieldReport = Record<string, { diferentes: number; exemplos: { slug: string; atual: unknown; banco: unknown }[] }>;
function compare<T extends { slug: string }>(label: string, current: T[], fromDb: T[], fields: (keyof T)[]) {
  const db = new Map(fromDb.map((item) => [item.slug, item]));
  const cur = new Map(current.map((item) => [item.slug, item]));
  const onlyCurrent = [...cur.keys()].filter((slug) => !db.has(slug));
  const onlyDb = [...db.keys()].filter((slug) => !cur.has(slug));
  const report: FieldReport = {};
  for (const field of fields) {
    for (const [slug, item] of cur) {
      const other = db.get(slug);
      if (!other) continue;
      if (!same(item[field], other[field])) {
        report[String(field)] ??= { diferentes: 0, exemplos: [] };
        report[String(field)].diferentes++;
        if (report[String(field)].exemplos.length < 3) report[String(field)].exemplos.push({ slug, atual: item[field], banco: other[field] });
      }
    }
  }
  const identical = [...cur.keys()].filter((slug) => db.has(slug) && fields.every((field) => same(cur.get(slug)![field], db.get(slug)![field]))).length;
  return { label, atual: cur.size, banco: db.size, soNoAtual: onlyCurrent, soNoBanco: onlyDb, registrosIdenticos: identical, camposDivergentes: report };
}

const dbProfessionals = snap.professionals.map(professionalFromPublic);
const currentOrganizations = await publishedOrganizations();
const dbOrganizations = snap.organizations.map(organizationFromPublic);

const result = {
  geradoEm: new Date().toISOString(),
  snapshot: { geradoEm: snap.generatedAt, mediaAssets: snap.media_assets, storageObjects: snap.storage_objects },
  profissionais: compare("profissionais", publicProfessionals, dbProfessionals,
    ["name", "profession", "specialty", "city", "organization", "registration", "verified", "summary", "services", "audience", "education", "insuranceInfo", "imageUrl", "locations", "phone", "whatsapp", "aliases", "website", "instagram", "confirmedAt"]),
  perfilExibido: compare("perfil exibido (buildProfileView: página e /app-data)", publicProfessionals.map(buildProfileView), dbProfessionals.map(buildProfileView),
    ["name", "profession", "professionLabel", "specialty", "city", "organization", "imageUrl", "hasRealPhoto", "initials", "verified", "registration", "summary", "services", "education", "audience", "insuranceInfo", "locations", "primaryPhone", "primaryPhoneLabel", "primaryWhats", "primaryMapHref", "podcast", "confirmedAt", "canonicalUrl"]),
  estabelecimentos: compare("estabelecimentos", currentOrganizations, dbOrganizations,
    ["name", "aliases", "category", "categoryKey", "subcategories", "keywords", "city", "address", "phone", "whatsapp", "publicSummary", "services", "logoUrl", "coverImageUrl", "hours", "website", "instagram", "mapUrl", "neighborhood", "displayOrder"]),
  materias: compare("matérias", articles, snap.articles.map(articleFromPublic), ["title", "category", "excerpt", "city", "author", "authorRole", "date", "readingTime", "episodeSlug", "professionalSlug", "imageUrl", "body"]),
  podcasts: compare("podcasts", podcasts, snap.podcasts.map(podcastFromPublic), ["guest", "role", "topic", "publishedAt", "duration", "status", "episodeUrl", "imageUrl", "professionalSlugs"]),
  revistas: compare("revistas", magazineEditions, snap.magazines.map(magazineFromPublic), ["number", "year", "title", "description", "editorial", "featured", "articleSlugs", "coverUrl", "pdfUrl", "flipbook"]),
  destaques: {
    editoriaisAtual: featuredProfessionalSlugs.size,
    editoriaisBanco: snap.professionals.filter((row: { featured_kind?: string }) => row.featured_kind === "editorial").length,
    editoriaisIguais: snap.professionals.filter((row: { featured_kind?: string; slug: string }) => row.featured_kind === "editorial").every((row: { slug: string }) => featuredProfessionalSlugs.has(row.slug))
      && [...featuredProfessionalSlugs].every((slug) => snap.professionals.some((row: { slug: string; featured_kind?: string }) => row.slug === slug && row.featured_kind === "editorial")),
    comerciaisBanco: snap.organizations.filter((row: { featured_kind?: string }) => row.featured_kind === "commercial").map((row: { slug: string }) => row.slug),
  },
};
writeFileSync(outPath, JSON.stringify(result, null, 2));
for (const key of ["profissionais", "perfilExibido", "estabelecimentos", "materias", "podcasts", "revistas"] as const) {
  const r = result[key];
  console.log(`${r.label}: atual=${r.atual} banco=${r.banco} idênticos=${r.registrosIdenticos} só_atual=${r.soNoAtual.length} só_banco=${r.soNoBanco.length}`);
  for (const [field, info] of Object.entries(r.camposDivergentes)) console.log(`   ${field}: ${info.diferentes}`);
}
console.log("destaques:", JSON.stringify(result.destaques));
