import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { articles, articleImage, magazineEditions } from "../lib/data";
import { featuredProfessionalSlugs } from "../lib/featured-professionals";
import { publicProfessionals, publishedOrganizations, organizationsForProfessional } from "../lib/public-directory";
import { podcastCatalogEpisodes } from "../lib/public-podcasts";
import { isFeaturedOrganization } from "../lib/search";

const [directory, commit, destination] = process.argv.slice(2);
if (!directory || !commit || !destination) {
  throw new Error("Uso: export-etapa10-catalog-manifest.ts <out> <sha> <destino.json>");
}
const out = path.resolve(directory);
const read = (name: string) => readFile(path.join(out, name), "utf8");
const hash = (data: string) => createHash("sha256").update(data).digest("hex");
const hashJson = (value: unknown) => hash(JSON.stringify(value));

const [sitemap, rawProfiles, rawPodcasts, feed] = await Promise.all([
  read("sitemap.xml"),
  read("app-data/profiles.json"),
  read("app-data/podcasts.json"),
  read("app-data/podcast-youtube.json"),
]);
const { profiles, redirects } = JSON.parse(rawProfiles) as {
  profiles: Record<string, unknown>;
  redirects: Record<string, string>;
};
const { episodes } = JSON.parse(rawPodcasts) as { episodes: ReturnType<typeof podcastCatalogEpisodes> };
assert.deepEqual(episodes, JSON.parse(JSON.stringify(podcastCatalogEpisodes())));
assert.deepEqual(Object.keys(profiles).sort(), publicProfessionals.map(({ slug }) => slug).sort());

const businesses = await publishedOrganizations();
const routes = (await readdir(out, { recursive: true, withFileTypes: true }))
  .filter((file) => file.isFile() && file.name.endsWith(".html"))
  .map((file) => path.relative(out, path.join(file.parentPath, file.name))
    .replace(/(^|\/)index\.html$/, "$1"))
  .map((file) => `/${file}`)
  .sort();
const routeSet = new Set(routes);
const sitemapUrls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
assert.equal(new Set(sitemapUrls).size, sitemapUrls.length);
for (const url of sitemapUrls) assert(routeSet.has(new URL(url).pathname), url);

const professionals = publicProfessionals.map((professional) => ({
  slug: professional.slug,
  url: `/profissionais/${professional.slug}/`,
  specialty: professional.specialty,
  featured: featuredProfessionalSlugs.has(professional.slug),
  organizations: organizationsForProfessional(professional, businesses).map(({ slug }) => slug),
  episodes: episodes.filter(({ professionalSlugs }) => professionalSlugs?.includes(professional.slug)).map(({ slug }) => slug),
  appProfileSha256: hashJson(profiles[professional.slug]),
}));
const organizations = businesses.map((item) => ({
  slug: item.slug,
  url: `/empresas/${item.slug}/`,
  featured: isFeaturedOrganization(item.slug),
  publicUpdatedOn: item.updatedAt ?? null,
  professionals: professionals.filter(({ organizations }) => organizations.includes(item.slug)).map(({ slug }) => slug),
}));
const editorialArticles = articles.map((item, index) => ({
  slug: item.slug,
  url: `/materias/${item.slug}/`,
  position: index + 1,
  episode: item.episodeSlug ?? null,
  professional: item.professionalSlug ?? null,
  contentSha256: hashJson({ article: item, image: articleImage(item) }),
}));
const magazines = magazineEditions.map((item) => ({
  slug: item.slug,
  url: `/revista/${item.slug}/`,
  sortOrder: parseInt(item.number, 10),
  featured: item.featured,
  eligibleForHighlight: Boolean(item.flipbook || item.coverUrl),
  articles: item.articleSlugs ?? [],
  contentSha256: hashJson(item),
}));
const podcasts = episodes.map((item) => ({
  slug: item.slug,
  catalogUrl: "/podcast/",
  externalUrl: item.episodeUrl ?? null,
  professionals: item.professionalSlugs ?? [],
  contentSha256: hashJson(item),
}));
for (const { url } of [...professionals, ...organizations, ...editorialArticles, ...magazines]) {
  assert(routeSet.has(url), url);
}
const magazineHighlight = magazines.find((item) => item.eligibleForHighlight) ?? magazines[0];
const manifest = {
  commit,
  routes,
  sitemapUrls,
  redirects: { app: redirects, web: JSON.parse(await readFile("vercel.json", "utf8")).redirects },
  highlights: {
    magazine: magazineHighlight?.slug,
    professionals: professionals.filter((item) => item.featured).map(({ slug }) => slug),
    organizations: organizations.filter((item) => item.featured).map(({ slug }) => slug),
  },
  professionals,
  organizations,
  articles: editorialArticles,
  magazines,
  podcasts,
  exportSha256: {
    sitemap: hash(sitemap),
    profiles: hashJson({ profiles, redirects }),
    podcasts: hashJson({ episodes }),
    podcastYoutube: hash(feed),
  },
};
await writeFile(destination, `${JSON.stringify(manifest, null, 2)}\n`);
console.log({
  routes: routes.length, sitemap: sitemapUrls.length, professionals: professionals.length,
  organizations: organizations.length, articles: editorialArticles.length, magazines: magazines.length,
  podcasts: podcasts.length, editorialHighlights: manifest.highlights.professionals.length,
  commercialHighlights: manifest.highlights.organizations.length, publicDates: organizations.filter((item) => item.publicUpdatedOn).length,
});
