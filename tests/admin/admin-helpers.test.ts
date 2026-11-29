// Etapa 9 — utilitários do painel: sanitização do editor (XSS), CSV, slugs e URLs.
import test from "node:test";
import assert from "node:assert/strict";
import { htmlToText, safeUrl, sanitizeHtml, textToHtml } from "../../lib/admin/sanitize";
import { csvCell, fromLocalInput, isHttpUrl, isYoutubeUrl, searchTerm, slugify, toCsv, toLocalInput } from "../../lib/admin/format";

const XSS = [
  "<script>alert(1)</script>",
  "<img src=x onerror=alert(1)>",
  "<img src=\"javascript:alert(1)\">",
  "<a href=\"javascript:alert(1)\">x</a>",
  "<a href=\"JaVaScRiPt&#58;alert(1)\">x</a>",
  "<a href=\"java\tscript:alert(1)\">x</a>",
  "<a href=\"&#106;avascript:alert(1)\">x</a>",
  "<a href=\"data:text/html,<script>alert(1)</script>\">x</a>",
  "<svg onload=alert(1)><circle/></svg>",
  "<iframe src=\"https://evil\"></iframe>",
  "<p style=\"background:url(javascript:alert(1))\" onclick=\"alert(1)\">x</p>",
  "<math><mtext><img src=x onerror=alert(1)></mtext></math>",
  "<<script>alert(1)//<</script>",
  "<a href=\"//evil.com\">x</a>",
  "<img src=\"http://insecure.example/x.png\">",
  "<object data=\"x\"></object><embed src=\"x\">",
  "<!--<img src=x onerror=alert(1)>-->",
  "<scr<script>ipt>alert(1)</script>",
  "<form action=\"https://evil\"><input name=a></form>",
];

test("sanitizeHtml remove scripts, eventos e URLs perigosas", () => {
  for (const payload of XSS) {
    const out = sanitizeHtml(payload);
    assert.doesNotMatch(out, /<\s*script|onerror|onload|onclick|javascript:|data:text|<\s*(svg|iframe|object|embed|math|form|input)|style=/i, `${payload} → ${out}`);
    assert.doesNotMatch(out, /href="\/\/evil/i, out);
  }
});

test("sanitizeHtml mantém a marcação do editor", () => {
  const html = "<h2>Título</h2><p>Texto <strong>forte</strong>, <em>itálico</em> e <a href=\"https://www.guiasaude.app.br/\">link</a>.</p><ul><li>um</li></ul><blockquote>citação</blockquote><img src=\"https://x.supabase.co/a.webp\" alt=\"Foto\">";
  const out = sanitizeHtml(html);
  assert.match(out, /<h2>Título<\/h2>/);
  assert.match(out, /<strong>forte<\/strong>/);
  assert.match(out, /<a href="https:\/\/www\.guiasaude\.app\.br\/" rel="noopener noreferrer">link<\/a>/);
  assert.match(out, /<img src="https:\/\/x\.supabase\.co\/a\.webp" alt="Foto" \/>/);
  assert.equal(sanitizeHtml("<b>a</b><i>b</i>"), "<strong>a</strong><em>b</em>");
  assert.equal(sanitizeHtml("1 < 2 & 3 > 2"), "1 &lt; 2 &amp; 3 &gt; 2");
});

test("safeUrl aceita apenas protocolos seguros", () => {
  assert.equal(safeUrl("https://a.b/c", "href"), "https://a.b/c");
  assert.equal(safeUrl("/profissionais/x/", "href"), "/profissionais/x/");
  assert.equal(safeUrl("mailto:a@b.c", "href"), "mailto:a@b.c");
  assert.equal(safeUrl("vbscript:x", "href"), "");
  assert.equal(safeUrl("http://a.b/x.png", "src"), "");
});

test("conversão texto ↔ HTML preserva parágrafos", () => {
  const html = textToHtml("Primeiro <parágrafo>.\n\nSegundo\ncom quebra.");
  assert.equal(html, "<p>Primeiro &lt;parágrafo&gt;.</p><p>Segundo<br />com quebra.</p>");
  assert.equal(htmlToText(html), "Primeiro <parágrafo>.\n\nSegundo\ncom quebra.");
});

test("CSV protege contra fórmulas e escapa separadores", () => {
  assert.equal(csvCell("=HYPERLINK(\"x\")"), "\"'=HYPERLINK(\"\"x\"\")\"");
  assert.equal(csvCell("+55 37"), "'+55 37");
  assert.equal(csvCell("a;b"), "\"a;b\"");
  assert.equal(csvCell(["a", "b"]), "a, b");
  const csv = toCsv([{ nome: "Ana", cidade: "Piumhi" }], [{ key: "nome", label: "Nome" }, { key: "cidade", label: "Cidade" }]);
  assert.equal(csv, "﻿Nome;Cidade\r\nAna;Piumhi\r\n");
});

test("slugify, URLs e busca", () => {
  assert.equal(slugify("Dra. Ângela & Cia — Clínica São José"), "dra-angela-e-cia-clinica-sao-jose");
  assert.equal(slugify("  --  "), "");
  assert.equal(isHttpUrl("https://www.exemplo.com.br"), true);
  assert.equal(isHttpUrl("javascript:alert(1)"), false);
  assert.equal(isYoutubeUrl("https://www.youtube.com/watch?v=abc"), true);
  assert.equal(isYoutubeUrl("https://youtube.com.evil.com/x"), false);
  assert.equal(searchTerm("a,b(c)*%"), "a b c");
});

test("datas no fuso de Brasília", () => {
  assert.equal(fromLocalInput("2026-12-01T08:30"), "2026-12-01T11:30:00.000Z");
  assert.equal(toLocalInput("2026-12-01T11:30:00.000Z"), "2026-12-01T08:30");
  assert.equal(fromLocalInput(""), null);
});
