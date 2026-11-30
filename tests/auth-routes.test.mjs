// Etapa 8: rotas de autenticação no export estático — existem, não são indexadas,
// ficam fora do sitemap e não expõem credenciais administrativas.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";

const PRIVATE = ["login", "recuperar-senha", "redefinir-senha", "confirmar-email", "minha-conta", "admin", "painel", "painel/perfil", "painel/fotos", "painel/plano", "painel/relatorio"];
const built = existsSync("out/index.html");

test("páginas privadas existem e têm noindex", { skip: !built }, async () => {
  for (const route of PRIVATE) {
    const html = await readFile(`out/${route}/index.html`, "utf8");
    assert.match(html, /<meta name="robots" content="noindex, nofollow/, route);
    assert.doesNotMatch(html, /<link rel="canonical"/, `${route} sem canonical`);
  }
});

test("robots.txt bloqueia e sitemap não lista as rotas privadas", { skip: !built }, async () => {
  const robots = await readFile("out/robots.txt", "utf8");
  const sitemap = await readFile("out/sitemap.xml", "utf8");
  for (const route of PRIVATE) {
    // /painel bloqueia também /painel/perfil/ etc. (o robots.txt bloqueia por prefixo).
    assert.match(robots, new RegExp(`Disallow: /${route.split("/")[0]}\\b`), route);
    assert.doesNotMatch(sitemap, new RegExp(`/${route}/</loc>`), route);
  }
});

async function* files(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) yield* files(path);
    else if (/\.(js|html|txt|json)$/.test(entry.name)) yield path;
  }
}

test("nenhuma chave secreta no site publicado", { skip: !built }, async () => {
  for await (const path of files("out")) {
    const text = await readFile(path, "utf8");
    assert.doesNotMatch(text, /sb_secret_[A-Za-z0-9_-]{8,}/, path);
    assert.doesNotMatch(text, /"role"\s*:\s*"service_role"/, path);
    assert.doesNotMatch(text, /eyJhbGciOi[A-Za-z0-9_-]+\.eyJ[A-Za-z0-9_-]*c2VydmljZV9yb2xl/, path);
  }
});

test("portal público não carrega o cliente Supabase na página inicial", { skip: !built }, async () => {
  const html = await readFile("out/index.html", "utf8");
  const scripts = [...html.matchAll(/src="(\/_next\/static\/[^"]+\.js)"/g)].map((m) => m[1]);
  for (const src of scripts) {
    const js = await readFile(join("out", src), "utf8");
    assert.doesNotMatch(js, /guia-saude-auth/, src);
  }
});

test("rodapé tem o acesso à área restrita", async () => {
  const footer = await readFile("components/PortalFooter.tsx", "utf8");
  assert.match(footer, /href: "\/login\/"/);
});
