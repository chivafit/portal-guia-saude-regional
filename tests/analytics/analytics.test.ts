// Etapa 14: regras da medição sem cookies (site, coletor e relatório).
import test from "node:test";
import assert from "node:assert/strict";
import { contactChannel, countsView, pageContext, trackingAllowed } from "../../lib/analytics/track";
import { cleanBatch, cleanEvent, MAX_EVENTS, originAllowed } from "../../supabase/functions/collect/sanitize";
import { metricsCsv, monthLabel } from "../../lib/auth/panel";
import { anuncieAnalyticsSnippet, injectBeforeBodyEnd } from "../../scripts/lib/anuncie-analytics.mjs";

test("medição desligada sem endereço e com 'não rastrear'", () => {
  assert.equal(trackingAllowed("", {}), false);
  assert.equal(trackingAllowed("https://x.supabase.co/functions/v1/collect", {}), true);
  assert.equal(trackingAllowed("https://x", { doNotTrack: "1" }), false);
  assert.equal(trackingAllowed("https://x", { globalPrivacyControl: true }), false);
});

test("tipo de página e slug a partir do endereço", () => {
  assert.deepEqual(pageContext("/"), { page_type: "home" });
  assert.deepEqual(pageContext("/profissionais/dra-ana/"), { page_type: "professional", slug: "dra-ana" });
  assert.deepEqual(pageContext("/empresas/clinica-x/?a=1"), { page_type: "organization", slug: "clinica-x" });
  assert.deepEqual(pageContext("/profissionais/"), { page_type: "search" });
  assert.deepEqual(pageContext("/materias/vacina/"), { page_type: "article", slug: "vacina" });
  assert.deepEqual(pageContext("/profissionais/Ma%20lo/"), { page_type: "search" });
  assert.equal(countsView("/painel/plano/"), false);
  assert.equal(countsView("/admin/"), false);
  assert.equal(countsView("/profissionais/dra-ana/"), true);
});

test("canal de contato do link", () => {
  assert.equal(contactChannel("tel:+5537999990000"), "phone");
  assert.equal(contactChannel("https://wa.me/5537999990000?text=oi"), "whatsapp");
  assert.equal(contactChannel("https://www.google.com/maps/search/?api=1&query=x"), "map");
  assert.equal(contactChannel("https://maps.app.goo.gl/abc"), "map");
  assert.equal(contactChannel("mailto:a@b.c"), "email");
  assert.equal(contactChannel("/profissionais/x/"), undefined);
});

test("coletor só aceita campos permitidos e descarta o resto", () => {
  const event = cleanEvent({ kind: "view", page_type: "professional", slug: "dra-ana", ip: "1.2.3.4", userAgent: "x", id: "abc" });
  assert.deepEqual(event, { kind: "view", page_type: "professional", slug: "dra-ana", source: "web" });
  assert.equal(cleanEvent({ kind: "contact_click", page_type: "professional" }), null);
  assert.equal(cleanEvent({ kind: "vital", metric: "LCP", value: -1 }), null);
  assert.deepEqual(cleanEvent({ kind: "vital", metric: "CLS", value: 0.12345678 }), { kind: "vital", page_type: "other", source: "web", metric: "CLS", value: 0.123 });
  assert.equal(cleanEvent({ kind: "view", slug: "../etc" })?.slug, undefined);
  assert.equal(cleanEvent("x"), null);
});

test("lote: JSON do sendBeacon, limite de eventos e de tamanho", () => {
  const many = JSON.stringify({ events: Array.from({ length: 40 }, () => ({ kind: "view", page_type: "home" })) });
  assert.equal(cleanBatch(many).length, MAX_EVENTS);
  assert.deepEqual(cleanBatch("não é json"), []);
  assert.deepEqual(cleanBatch("x".repeat(9000)), []);
  assert.equal(cleanBatch(JSON.stringify([{ kind: "lead", page_type: "anuncie" }])).length, 1);
});

test("origens aceitas pelo coletor", () => {
  assert.equal(originAllowed("https://www.guiasaude.app.br"), true);
  assert.equal(originAllowed("https://guiasaude.app.br"), true);
  assert.equal(originAllowed("capacitor://localhost"), true);
  assert.equal(originAllowed("https://guiasaude.app.br.evil.com"), false);
  assert.equal(originAllowed(null), false);
});

test("medição na página Anuncie: só com endereço válido", () => {
  assert.equal(anuncieAnalyticsSnippet(""), "");
  assert.equal(anuncieAnalyticsSnippet("javascript:alert(1)"), "");
  const snippet = anuncieAnalyticsSnippet("https://abc.supabase.co/functions/v1/collect");
  assert.match(snippet, /kind:"lead"/);
  assert.match(snippet, /doNotTrack/);
  assert.doesNotMatch(snippet, /cookie|localStorage/);
  const html = injectBeforeBodyEnd("<html><body><p>x</p></body></html>", snippet);
  assert.ok(html.indexOf(snippet) < html.indexOf("</body>"));
  assert.throws(() => injectBeforeBodyEnd("<p>sem corpo</p>", snippet));
});

test("relatório do titular em CSV", () => {
  assert.equal(monthLabel("2026-12"), "dez/2026");
  const csv = metricsCsv([{ month: "2026-12", name: 'Dra. "Ana"', page_type: "professional", slug: "dra-ana", views: 10, phone: 2, whatsapp: null, map: 1, other_contacts: null }]);
  assert.equal(csv.split("\r\n")[1], '"dez/2026";"Dra. ""Ana""";"10";"2";"0";"1";"0"');
});
