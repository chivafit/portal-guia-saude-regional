// Publica as páginas de divulgação (site-publico/) no deploy web da Vercel:
// - /aplicativo/: apresentação do app para download;
// - /anuncie/: página para profissionais e clínicas anunciarem.
// O início do site é o próprio portal. Os builds dos aplicativos (Capacitor, CI do
// Android) não definem VERCEL e ficam sem essas páginas.
import { cp, mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { anuncieAnalyticsSnippet, injectBeforeBodyEnd } from "./lib/anuncie-analytics.mjs";

const force = process.env.APPLY_PUBLIC_SITE === "1";
if (process.env.VERCEL !== "1" && !force) {
  console.log("→ Site público: ignorado (não é deploy da Vercel).");
  process.exit(0);
}

const root = new URL("..", import.meta.url).pathname;
const src = join(root, "site-publico");
const out = join(root, "out");
if (!existsSync(join(out, "index.html"))) throw new Error("out/index.html não existe — rode o build antes.");

// Remove os payloads RSC da rota substituída: sem eles, links internos do portal
// para "/anuncie/" fazem navegação completa e abrem a página nova.
async function dropRsc(dir) {
  for (const f of await readdir(dir)) {
    if (f === "index.txt" || (f.startsWith("__next.") && f.endsWith(".txt"))) await rm(join(dir, f));
  }
}

await mkdir(join(out, "aplicativo"), { recursive: true });
await cp(join(src, "aplicativo", "index.html"), join(out, "aplicativo", "index.html"));
await mkdir(join(out, "anuncie"), { recursive: true });
await cp(join(src, "anuncie", "index.html"), join(out, "anuncie", "index.html"));
await dropRsc(join(out, "anuncie"));
// Etapa 14: medição sem cookies na página de divulgação (desligada sem NEXT_PUBLIC_ANALYTICS_URL).
const analyticsSnippet = anuncieAnalyticsSnippet(process.env.NEXT_PUBLIC_ANALYTICS_URL);
if (analyticsSnippet) {
  const anunciePath = join(out, "anuncie", "index.html");
  await writeFile(anunciePath, injectBeforeBodyEnd(await readFile(anunciePath, "utf8"), analyticsSnippet));
  console.log("→ Medição de uso injetada em /anuncie/.");
}
await cp(join(src, "assets"), join(out, "site", "assets"), { recursive: true });
console.log("→ Site público aplicado: /aplicativo/, /anuncie/ e /site/assets/.");
