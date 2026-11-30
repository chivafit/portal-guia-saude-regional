import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import test from "node:test";

// O HTML de site-publico/ só substitui /anuncie/ nos builds da Vercel ou com
// APPLY_PUBLIC_SITE=1 (scripts/apply-public-site.mjs). Nos builds dos apps e locais a
// rota é a página Next, então a verificação do catálogo publicado não se aplica.
const publicSiteApplied = process.env.VERCEL === "1" || process.env.APPLY_PUBLIC_SITE === "1";

test("Anuncie exportado mantém catálogo comercial e seleção de interesse", { skip: publicSiteApplied ? false : "site público não aplicado neste build (sem VERCEL=1 ou APPLY_PUBLIC_SITE=1)" }, () => {
  const html = readFileSync(new URL("../out/anuncie/index.html", import.meta.url), "utf8");
  for (const value of ["Profissionais Fundadores", "R$ 49,90/mês", "R$ 99,90/mês", "R$ 199,90/mês", "R$ 69,90/mês", "R$ 499/ano", "R$ 999/ano", "R$ 1.999/ano", "R$ 149,90/mês", "R$ 299,90/mês", "R$ 499,90/mês", "R$ 990/mês"]) {
    assert.ok(html.includes(value), value);
  }
  assert.match(html, /<a class="gs-skip" href="#conteudo">Ir para o conteúdo<\/a>/);
  assert.match(html, /<main id="conteudo" tabindex="-1">/);
  assert.ok(html.includes('id="planos"'));
  assert.ok(html.includes('id="form-proposta"'));
  const formats = JSON.parse(html.match(/var FORMATOS = (\[[^\n]+\]);/)[1]);
  for (let i = 0; i < formats.length; i++) {
    assert.ok(html.includes('data-chip="' + i + '"'), formats[i]);
    assert.ok(html.includes('data-pick="' + i + '"'), formats[i]);
  }
});
