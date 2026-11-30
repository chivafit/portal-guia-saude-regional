// Etapa 15: regras do aplicativo (dados vivos, links diretos, favoritos).
import test from "node:test";
import assert from "node:assert/strict";
import { deepLinkTarget } from "../../lib/deep-link";
import { isNewer, liveImage, validCatalog } from "../../lib/app-live";
import { applyPending, mergeFavorites } from "../../lib/favorites-sync";
import { appleAppSiteAssociation, assetLinks } from "../../scripts/lib/app-links.mjs";

test("link do site vira caminho do app", () => {
  assert.equal(deepLinkTarget("https://www.guiasaude.app.br/profissionais/dra-ana/"), "/perfil/?s=dra-ana");
  assert.equal(deepLinkTarget("https://guiasaude.app.br/profissionais/dra-ana"), "/perfil/?s=dra-ana");
  assert.equal(deepLinkTarget("https://www.guiasaude.app.br/buscar/?q=pediatra"), "/buscar/?q=pediatra");
  assert.equal(deepLinkTarget("https://www.guiasaude.app.br/empresas/clinica-x/"), "/empresas/clinica-x/");
  assert.equal(deepLinkTarget("https://www.guiasaude.app.br/redefinir-senha/?code=1"), null, "recuperação de senha fica no navegador");
  assert.equal(deepLinkTarget("https://evil.com/profissionais/x/"), null);
  assert.equal(deepLinkTarget("http://www.guiasaude.app.br/"), null);
  assert.equal(deepLinkTarget("não é url"), null);
});

test("catálogo vivo: só aceita formato válido e mais novo que o pacote", () => {
  const ok = { generatedAt: "2026-12-02T10:00:00Z", professionals: [{ slug: "a", name: "A" }], organizations: [{ slug: "b", name: "B" }] };
  assert.equal(validCatalog(ok), true);
  assert.equal(validCatalog({ ...ok, professionals: [{ slug: 1 }] }), false);
  assert.equal(validCatalog({ generatedAt: "x" }), false);
  assert.equal(isNewer(ok, "2026-12-01T00:00:00Z"), true);
  assert.equal(isNewer(ok, "2026-12-03T00:00:00Z"), false);
  assert.equal(isNewer(null, ""), false);
  assert.equal(liveImage("/profissionais/a.webp"), "https://www.guiasaude.app.br/profissionais/a.webp");
  assert.equal(liveImage("https://cdn.x/a.webp"), "https://cdn.x/a.webp");
});

test("favoritos: junção não perde nada e não duplica", () => {
  const a = { slug: "a", name: "A", profession: "", specialty: "", city: "", organization: "" };
  const b = { ...a, slug: "b", name: "B" };
  const c = { ...a, slug: "c", name: "C" };
  assert.deepEqual(mergeFavorites([a, b], [b, c]).map((x) => x.slug), ["a", "b", "c"]);
  assert.deepEqual(mergeFavorites([], [c]).map((x) => x.slug), ["c"]);
  // Alterações feitas sem internet valem sobre a lista da conta até serem enviadas.
  const pending = { c: { saved: true, item: c }, a: { saved: false, item: a } };
  assert.deepEqual(applyPending([a, b], pending).map((x) => x.slug), ["c", "b"]);
  assert.deepEqual(applyPending([a, b], {}).map((x) => x.slug), ["a", "b"]);
});

test("arquivos de verificação dos links do app", () => {
  assert.equal(assetLinks(""), null);
  assert.equal(appleAppSiteAssociation(undefined), null);
  const fp = Array.from({ length: 32 }, () => "ab").join(":");
  const android = assetLinks(fp)!;
  assert.equal(android[0].target.package_name, "br.com.guiasaude.portal");
  assert.equal(android[0].target.sha256_cert_fingerprints[0], fp.toUpperCase());
  assert.throws(() => assetLinks("12:34"));
  const apple = appleAppSiteAssociation("abcde12345")!;
  assert.deepEqual(apple.applinks.details[0].appIDs, ["ABCDE12345.br.com.guiasaude.portal"]);
  assert.throws(() => appleAppSiteAssociation("curto"));
});
