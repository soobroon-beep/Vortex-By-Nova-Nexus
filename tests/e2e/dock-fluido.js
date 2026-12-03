/* Prueba e2e: el dock del celular se anima solo con transform/opacity (fluido) y la burbuja termina exacta sobre la sección abierta.
   Uso: node tests/e2e/dock-fluido.js   (necesita playwright-core) */
const {chromium} = require('playwright-core'); const http = require('http'), fs = require('fs'), path = require('path');
const root = path.resolve(__dirname, '..', '..') + '/';
const mime = {'.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2'};
const t24 = ['BTC', 'ETH'].map((b, i) => ({symbol: b + 'USDT', lastPrice: String(1300 - i * 100), priceChangePercent: '4.06', quoteVolume: String(9e9 - i)}));
const kl = () => Array.from({length: 300}, (_, i) => { const t = Date.now() - (300 - i) * 3600e3, p = 1200 + Math.sin(i / 9) * 90; return [t, p, p + 25, p - 25, p + 4, 100, t + 3599e3]; });
let fail = 0; const ok = (c, m) => { console.log((c ? 'OK    · ' : 'FALLA · ') + m); if (!c) fail = 1; };
(async () => {
  const srv = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]), f = root + (u === '/' ? 'index.html' : u.slice(1)); fs.readFile(f, (e, d) => { if (e) { r.statusCode = 404; return r.end(); } r.setHeader('content-type', mime[path.extname(f)] || 'text/plain'); r.end(d); }); });
  await new Promise(r => srv.listen(0, r)); const port = srv.address().port;
  const br = await chromium.launch({executablePath: process.env.CHROME || '/opt/pw-browsers/chromium', args: ['--no-sandbox']});
  const json = (route, body) => route.fulfill({body: JSON.stringify(body), contentType: 'application/json', headers: {'access-control-allow-origin': '*'}});
  const ctx = await br.newContext({viewport: {width: 412, height: 860}, isMobile: true, hasTouch: true}), page = await ctx.newPage(), errs = []; page.on('pageerror', e => errs.push(String(e)));
  await page.route('**/*', route => { const u = route.request().url(); if (u.startsWith('http://localhost')) return route.continue(); if (u.includes('/klines')) return json(route, kl()); if (u.includes('/ticker/24hr')) return json(route, t24); return route.abort(); });
  await ctx.addInitScript(() => { try { localStorage.setItem('vortex_tour_done', '1'); } catch {} });
  await page.goto(`http://localhost:${port}/`); await page.waitForSelector('.bottom-nav.vx-dock .td-bub'); await page.waitForTimeout(2500);
  await page.evaluate(() => document.querySelectorAll('.vw-ov').forEach(e => e.remove()));
  // vigila: durante la animación el ancho de la burbuja y de los nombres NO cambia cuadro a cuadro (no se recalcula el acomodo)
  const views = await page.$$eval('.bottom-nav.vx-dock button', bs => bs.filter(b => b.offsetWidth).map(b => b.dataset.view));
  for (const v of views.slice(0, 4).concat(['chartView'])) {
    const r = await page.evaluate(v => new Promise(res => {
      const nav = document.querySelector('.bottom-nav'), bub = nav.querySelector('.td-bub'), widths = new Set(), anims = [];
      document.querySelector(`.bottom-nav [data-view="${v}"]`).click();
      const t0 = performance.now(); (function f() { widths.add(bub.style.width); nav.querySelectorAll('*').forEach(el => el.getAnimations().forEach(a => { const ks = a.effect && a.effect.getKeyframes ? a.effect.getKeyframes() : []; ks.forEach(k => Object.keys(k).forEach(p => { if (!['offset', 'easing', 'composite', 'computedOffset'].includes(p)) anims.push(p); })); }));
        if (performance.now() - t0 < 700) requestAnimationFrame(f); else {
          const act = nav.querySelector(`button[data-view="${v}"]`), a = act.getBoundingClientRect(), b = bub.getBoundingClientRect();
          res({widths: widths.size, props: [...new Set(anims)], dx: Math.abs(a.left - b.left), dw: Math.abs(a.width - b.width), on: act.classList.contains('on')});
        } })();
    }), v);
    ok(r.on && r.dx < 1.5 && r.dw < 1.5, `${v}: la burbuja termina exacta sobre la sección (Δx ${r.dx.toFixed(1)}, Δancho ${r.dw.toFixed(1)})`);
    ok(r.widths <= 2 && r.props.every(p => ['transform', 'opacity', 'color'].includes(p)), `${v}: solo se anima transform/opacity (y el color del texto) (propiedades: ${r.props.join(',') || '—'}; anchos: ${r.widths})`);
  }
  ok(errs.length === 0, 'sin errores de JavaScript ' + errs.join(' | '));
  await page.screenshot({path: '/tmp/dock-movil.png'});
  await br.close(); srv.close(); process.exit(fail);
})().catch(e => { console.error(e); process.exit(1); });
