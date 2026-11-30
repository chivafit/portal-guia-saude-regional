import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const readJson = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const approved = readJson("../docs/etapa10/catalogo-publico-inicial.json");
const metadata = readJson("../lib/source/catalog-order.json");

test("ordenação e vínculos da sombra correspondem ao manifesto aprovado", () => {
  for (const key of ["professionals", "organizations", "articles", "magazines", "podcasts"]) {
    assert.deepEqual(metadata.order[key], approved[key].map(({ slug }) => slug));
  }
  assert.deepEqual(metadata.professionalHighlights, approved.highlights.professionals);
  assert.deepEqual(metadata.organizationsForProfessional, Object.fromEntries(
    approved.professionals.filter((item) => item.organizations.length).map((item) => [item.slug, item.organizations]),
  ));
  for (const [article, professional] of Object.entries(metadata.articleProfiles)) {
    assert(metadata.order.articles.includes(article));
    assert(metadata.order.professionals.includes(professional));
  }
});
