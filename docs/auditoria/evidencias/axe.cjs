// axe-core (WCAG 2.0/2.1/2.2 A e AA) + foco: elementos focáveis dentro de aria-hidden.
const { chromium } = require('playwright');
const fs = require('fs');
const AXE = fs.readFileSync(__dirname + '/axe/node_modules/axe-core/axe.min.js', 'utf8');
const [routesFile, widthsArg, outFile, base = 'http://localhost:4173'] = process.argv.slice(2);
const routes = JSON.parse(fs.readFileSync(routesFile, 'utf8'));
(async () => {
  const b = await chromium.launch(); const out = [];
  for (const w of widthsArg.split(',').map(Number)) {
    const ctx = await b.newContext({ viewport: { width: w, height: 900 }, isMobile: w < 768, hasTouch: w < 1024 });
    if (base.includes('localhost')) await ctx.route(/^https?:\/\/(?!localhost)/, (r) => r.abort());
    for (const route of routes) {
      const p = await ctx.newPage();
      try { await p.goto(base + route, { waitUntil: 'networkidle', timeout: 25000 }); } catch (e) {}
      await p.addScriptTag({ content: AXE });
      const res = await p.evaluate(async () => {
        const r = await axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] }, resultTypes: ['violations'] });
        const hiddenFocusable = [...document.querySelectorAll('[aria-hidden="true"]')].flatMap((h) => [h, ...h.querySelectorAll('a[href],button,input,select,textarea,[tabindex]')]).filter((el) => el.matches('a[href],button,input,select,textarea,[tabindex]') && el.tabIndex >= 0 && !el.disabled).map((el) => el.outerHTML.slice(0, 90));
        return { v: r.violations.map((v) => ({ id: v.id, impact: v.impact, n: v.nodes.length, ex: v.nodes.slice(0, 12).map((n) => n.target.join(' ') + ' :: ' + (n.failureSummary || '').split('\n')[1]?.slice(0, 110)) })), hiddenFocusable };
      }).catch((e) => ({ err: String(e).slice(0, 100) }));
      out.push({ route, w, ...res }); await p.close();
    }
    await ctx.close(); process.stderr.write('axe ' + w + ' ok\n');
  }
  await b.close(); fs.writeFileSync(outFile, JSON.stringify(out));
})();
