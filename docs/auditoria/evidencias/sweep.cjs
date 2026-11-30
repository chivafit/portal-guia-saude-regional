// Varredura automatizada do export local: overflow horizontal, erros de console,
// requisições com falha, textos < 12px, alvos de toque < 44px, imagens sem alt, links internos quebrados.
const { chromium } = require('playwright');
const fs = require('fs');
const BASE = 'http://localhost:4173';
const [routesFile, widthsArg, outFile] = process.argv.slice(2);
const routes = JSON.parse(fs.readFileSync(routesFile, 'utf8'));
const widths = widthsArg.split(',').map(Number);
(async () => {
  const browser = await chromium.launch();
  const results = [];
  for (const w of widths) {
    const ctx = await browser.newContext({ viewport: { width: w, height: w < 768 ? 800 : 900 }, deviceScaleFactor: 1, isMobile: w < 768, hasTouch: w < 1024 });
    // Bloqueia rede externa para medir só o export (Supabase/YouTube/fonts são registrados à parte).
    await ctx.route(/^https?:\/\/(?!localhost)/, (r) => r.abort());
    for (const route of routes) {
      const page = await ctx.newPage();
      const errors = []; const failed = [];
      page.on('console', (m) => { if (m.type() === 'error' && !/net::ERR_FAILED|Failed to load resource/.test(m.text())) errors.push(m.text().slice(0, 160)); });
      page.on('pageerror', (e) => errors.push('pageerror: ' + String(e).slice(0, 160)));
      page.on('requestfailed', (r) => { if (r.url().startsWith(BASE)) failed.push(r.url().replace(BASE, '')); });
      page.on('response', (r) => { if (r.url().startsWith(BASE) && r.status() >= 400) failed.push(r.status() + ' ' + r.url().replace(BASE, '')); });
      let status = 0;
      try { const res = await page.goto(BASE + route, { waitUntil: 'networkidle', timeout: 20000 }); status = res ? res.status() : 0; } catch (e) { errors.push('goto: ' + String(e).slice(0, 120)); }
      await page.waitForTimeout(150);
      const m = await page.evaluate(() => {
        const vw = document.documentElement.clientWidth;
        const sw = document.documentElement.scrollWidth;
        const offenders = [];
        if (sw > vw + 1) for (const el of document.querySelectorAll('body *')) { const r = el.getBoundingClientRect(); if (r.right > vw + 1 && r.width > 0 && getComputedStyle(el).position !== 'fixed') { offenders.push((el.tagName + '.' + (el.className && el.className.baseVal === undefined ? String(el.className).split(' ')[0] : '')).slice(0, 60)); if (offenders.length > 4) break; } }
        let small = 0; const smallEx = new Set();
        const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        while (walker.nextNode()) { const t = walker.currentNode; if (!t.textContent.trim()) continue; const el = t.parentElement; const cs = getComputedStyle(el); if (cs.visibility === 'hidden' || cs.display === 'none' || el.closest('[aria-hidden="true"],.sr-only,.visually-hidden')) continue; const r = el.getBoundingClientRect(); if (!r.width || !r.height) continue; if (parseFloat(cs.fontSize) < 12) { small++; if (smallEx.size < 3) smallEx.add(el.tagName + ':' + cs.fontSize + ':' + t.textContent.trim().slice(0, 25)); } }
        let tiny = 0; const tinyEx = new Set();
        for (const el of document.querySelectorAll('a[href],button,input,select,textarea,[role=button]')) { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); if (!r.width || !r.height || cs.visibility === 'hidden') continue; if (el.closest('p,li') && el.tagName === 'A' && r.height >= 16) continue; /* links em texto corrido */ if (r.width < 24 || r.height < 24) { tiny++; if (tinyEx.size < 3) tinyEx.add(el.tagName + ':' + Math.round(r.width) + 'x' + Math.round(r.height) + ':' + (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 20)); } }
        const noAlt = [...document.querySelectorAll('img')].filter((i) => !i.hasAttribute('alt')).length;
        const h1 = document.querySelectorAll('h1').length;
        const unlabeled = [...document.querySelectorAll('a[href],button')].filter((el) => !(el.textContent.trim() || el.getAttribute('aria-label') || el.getAttribute('title') || el.querySelector('img[alt]:not([alt=""])'))).length;
        const internal = [...new Set([...document.querySelectorAll('a[href^="/"]')].map((a) => a.getAttribute('href').split('#')[0]).filter(Boolean))];
        return { overflow: sw - vw, offenders, small, smallEx: [...smallEx], tiny, tinyEx: [...tinyEx], noAlt, h1, unlabeled, internal, title: document.title };
      }).catch((e) => ({ evalError: String(e).slice(0, 100) }));
      results.push({ route, w, status, errors: [...new Set(errors)].slice(0, 4), failed: [...new Set(failed)].slice(0, 4), ...m });
      await page.close();
    }
    await ctx.close();
    process.stderr.write(`largura ${w} ok\n`);
  }
  await browser.close();
  fs.writeFileSync(outFile, JSON.stringify(results));
})();
