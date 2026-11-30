// Cobertura de CSS (Chromium): bytes de regras usadas em ao menos uma página/largura, por arquivo.
const { chromium } = require('playwright');
const fs = require('fs');
const routes = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
(async () => {
  const browser = await chromium.launch();
  const used = new Map();
  const texts = new Map();
  for (const w of [360, 768, 1440]) {
    for (const route of routes) {
      const page = await browser.newPage({ viewport: { width: w, height: 900 } });
      await page.route(/^https?:\/\/(?!localhost)/, (r) => r.abort());
      await page.coverage.startCSSCoverage();
      try { await page.goto('http://localhost:4173' + route, { waitUntil: 'networkidle', timeout: 20000 }); } catch (e) { /* segue */ }
      for (const sel of ['button[aria-expanded="false"]', '[role=tab]']) {
        const els = await page.$$(sel);
        for (const el of els.slice(0, 4)) { try { await el.click({ timeout: 800 }); } catch (e) { /* segue */ } }
      }
      const cov = await page.coverage.stopCSSCoverage();
      for (const entry of cov) {
        const key = entry.url.split('/').pop() || 'inline';
        texts.set(key, entry.text);
        const set = used.get(key) || new Set();
        for (const range of entry.ranges) set.add(range.start + ':' + range.end);
        used.set(key, set);
      }
      await page.close();
    }
  }
  const out = {};
  for (const [key, set] of used) {
    const text = texts.get(key) || '';
    const mark = new Uint8Array(text.length);
    for (const item of set) { const [a, z] = item.split(':').map(Number); mark.fill(1, a, z); }
    let count = 0; for (const v of mark) count += v;
    out[key] = { bytes: text.length, usados: count, pct: text.length ? Math.round((100 * count) / text.length) : 0 };
  }
  console.log(JSON.stringify(out, null, 1));
  await browser.close();
})();
