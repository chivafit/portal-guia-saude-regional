// Etapa 9: rotas do painel no export estático — existem, não são indexadas,
// ficam fora do sitemap, não expõem segredos e não pesam no portal público.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";

const ROUTES = ["", "qualidade", "indicadores", "profissionais", "estabelecimentos", "especialidades", "convenios", "cidades", "materias",
  "revistas", "podcasts", "midia", "plantoes", "agenda", "emergencia", "anunciantes", "planos", "destaques", "solicitacoes", "usuarios",
  "permissoes", "auditoria", "configuracoes", "financeiro", "contratos", "pagamentos", "beneficios", "promocoes", "espacos", "veiculacoes"];
const built = existsSync("out/index.html");

test("todas as rotas do painel existem com noindex", { skip: !built }, async () => {
  for (const route of ROUTES) {
    const file = `out/admin/${route ? `${route}/` : ""}index.html`;
    assert.ok(existsSync(file), file);
    const html = await readFile(file, "utf8");
    assert.match(html, /<meta name="robots" content="noindex, nofollow/, file);
  }
});

test("painel fora do sitemap e bloqueado no robots.txt", { skip: !built }, async () => {
  const sitemap = await readFile("out/sitemap.xml", "utf8");
  assert.doesNotMatch(sitemap, /\/admin\//);
  assert.match(await readFile("out/robots.txt", "utf8"), /Disallow: \/admin/);
});

test("página inicial não carrega o código do painel", { skip: !built }, async () => {
  const html = await readFile("out/index.html", "utf8");
  for (const [src] of html.matchAll(/\/_next\/static\/[^"]+\.js/g)) {
    const js = await readFile(`out${src}`, "utf8");
    assert.doesNotMatch(js, /admin_dashboard|ga-sidebar|Painel administrativo/, src);
  }
});

test("módulos declarados no menu têm página", async () => {
  const resources = await readFile("lib/admin/resources.ts", "utf8");
  const hrefs = [...resources.matchAll(/href: "\/admin\/([a-z-]*)\/?/g)].map((match) => match[1]);
  for (const href of new Set(hrefs)) assert.ok(existsSync(`app/admin/${href ? `${href}/` : ""}page.tsx`), href);
});

test("painel não usa chaves privilegiadas", async () => {
  for (const file of ["lib/admin/media.ts", "components/admin/AdminShell.tsx", "components/admin/ResourceViews.tsx", "components/admin/Settings.tsx", "components/admin/Operations.tsx"]) {
    const source = await readFile(file, "utf8");
    assert.doesNotMatch(source, /service_role|sb_secret|SERVICE_ROLE/i, file);
  }
});
