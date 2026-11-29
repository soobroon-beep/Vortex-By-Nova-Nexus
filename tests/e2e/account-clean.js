// Cada cuenta, su VORTEX: sin sesión solo lo gratis (lo premium ni se ve) en PC, celular y tablet; al cerrar sesión o cambiar de cuenta
// el dispositivo se limpia (sin monedas, tema, Pixel ni Tu IA de la cuenta anterior) y la copia local de cada cuenta se conserva.
// Uso: node tests/e2e/account-clean.js
const {chromium} = require('playwright-core'); const http = require('http'), fs = require('fs'), path = require('path');
const root = path.resolve(__dirname, '..', '..') + '/';
const mime = {'.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2'};
const t0 = Date.UTC(2026, 9, 1); let p = 91000; const kl = [];
for (let i = 0; i < 400; i++) { const o = p, c = o + Math.sin(i / 12) * 220; kl.push([t0 + i * 36e5, o, Math.max(o, c) + 40, Math.min(o, c) - 40, c, 120, t0 + i * 36e5 + 36e5 - 1]); p = c; }
const ok = (c, m) => { console.log((c ? 'OK    · ' : 'FALLA · ') + m); if (!c) process.exitCode = 1; };
(async () => {
  const srv = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]); const f = root + (u === '/' ? 'index.html' : u.slice(1)); fs.readFile(f, (e, d) => { if (e) { r.statusCode = 404; return r.end(); } r.setHeader('content-type', mime[path.extname(f)] || 'text/plain'); r.end(d); }); });
  await new Promise(r => srv.listen(0, r)); const port = srv.address().port;
  const br = await chromium.launch({executablePath: process.env.CHROME || '/opt/pw-browsers/chromium', args: ['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader']});
  const mk = async (vp, q, seed) => {
    const ctx = await br.newContext({viewport: vp, hasTouch: !!(q || '').includes('tablet')}); const page = await ctx.newPage(), errs = []; let loads = 0;
    page.on('pageerror', e => errs.push(e.message)); page.on('load', () => loads++);
    if (seed) await page.addInitScript(s => { if (sessionStorage.getItem('seeded')) return; sessionStorage.setItem('seeded', '1'); for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v); }, seed);
    await page.route('**/*', rt => { const u = rt.request().url(), cors = {'access-control-allow-origin': '*'};
      if (u.includes('/klines')) return rt.fulfill({json: kl, headers: cors});
      if (u.includes('api.binance.com')) return rt.fulfill({json: [{symbol: 'BTCUSDT', lastPrice: String(p), priceChangePercent: '1.2', quoteVolume: '1e9'}], headers: cors});
      if (u.startsWith('http://localhost')) return rt.continue(); return rt.abort(); });
    await page.goto(`http://localhost:${port}/${q || ''}`); await page.waitForTimeout(6000);
    return {page, errs, ctx, loads: () => loads};
  };
  const PREM = '#rrBotLab, .right-rail [data-side="screenerView"], .right-rail [data-side="lensView"], .right-rail [data-side="aiView"], #liqBtn, #rrDiscord, .bottom-nav [data-view="screenerView"], .bottom-nav [data-view="lensView"], .bottom-nav [data-view="aiView"]';
  const visPrem = page => page.evaluate(sel => [...document.querySelectorAll(sel)].filter(e => e.getClientRects().length && getComputedStyle(e).display !== 'none').map(e => e.id || e.dataset.side || e.dataset.view), PREM);

  // 1) visitante nuevo: no se recarga de más y lo premium no se ve
  { const {page, errs, ctx, loads} = await mk({width: 1500, height: 900});
    ok(loads() === 1, 'visitante nuevo: la app abre una sola vez (sin recargas extra)');
    const v = await visPrem(page); ok(!v.length, 'PC sin sesión: no se ve nada premium' + (v.length ? ' → ' + v.join(', ') : ''));
    ok(await page.evaluate(() => !document.querySelector('.gx-lock')), 'PC sin sesión: sin botones con galaxia (solo lo gratis)');
    ok(!errs.length, 'PC: sin errores' + (errs.length ? ' → ' + errs.slice(0, 2).join(' | ') : ''));
    await ctx.close(); }
  { const {page, ctx} = await mk({width: 400, height: 860}); await page.evaluate(() => document.querySelectorAll('.vw-ov').forEach(x => x.remove()));
    const v = await visPrem(page); ok(!v.length, 'celular sin sesión: no se ve nada premium' + (v.length ? ' → ' + v.join(', ') : '')); await ctx.close(); }

  // 2) dispositivo con cosas de otra cuenta guardadas (como tu iPad): al abrir sin sesión se limpia y queda VORTEX nuevo
  const owner = 'AbCdEfGhIjKlMnOpQrStUvWxYz12';
  const seed = {cct_mobile_v1: JSON.stringify({symbols: ['PEPEUSDT', 'WIFUSDT'], symbol: 'PEPEUSDT', light: true, alerts: [{id: 'a1', symbol: 'PEPEUSDT', price: 1, dir: 'up', on: true}]}),
    cct_pixel_v1: JSON.stringify({rules: 'mis reglas secretas'}), cct_ownai_v1: JSON.stringify({on: true, provider: 'anthropic', key: 'sk-ant-secreta'}), 'vx-style': 'space',
    ['cct_mobile_v1_' + owner]: JSON.stringify({symbols: ['SOLUSDT']}), cct_dev_acct: owner, vortex_tour_done: '1', cct_app_icon_v1: 'i07'};
  { const {page, errs, ctx, loads} = await mk({width: 1180, height: 820}, '?tablet=1', seed);
    const st = await page.evaluate(() => ({ks: Object.keys(localStorage), sym: (JSON.parse(localStorage.getItem('cct_mobile_v1') || '{}').symbols || [])}));
    ok(loads() === 2, `cerró sesión de otra cuenta: se limpió y se volvió a abrir una vez (aperturas: ${loads()})`);
    const vals = await page.evaluate(() => [localStorage.getItem('cct_pixel_v1'), localStorage.getItem('cct_ownai_v1'), localStorage.getItem('vx-style')]); ok(!JSON.stringify(vals).includes('secreta') && vals[2] !== 'space', 'sin sesión: no quedan Pixel, Tu IA ni el tema de la otra cuenta → ' + JSON.stringify(vals).slice(0, 160));
    ok(!st.sym.includes('PEPEUSDT'), 'sin sesión: no quedan las monedas de la otra cuenta (seguimiento nuevo)');
    ok(await page.evaluate(() => !document.body.classList.contains('light') && !(document.querySelector('.alert-row'))), 'sin sesión: sin sus alertas ni su tema');
    ok(st.ks.includes('cct_mobile_v1_' + 'AbCdEfGhIjKlMnOpQrStUvWxYz12') && st.ks.includes('cct_app_icon_v1') && st.ks.includes('vortex_tour_done'), 'se conservan la copia local de esa cuenta (para cuando vuelva a entrar), el icono instalado y la bienvenida');
    ok(await page.evaluate(() => localStorage.getItem('cct_dev_acct') === '-'), 'el dispositivo queda marcado como «sin sesión»');
    const v = await visPrem(page); ok(!v.length, 'tablet sin sesión: no se ve nada premium');
    ok(!errs.length, 'sin errores' + (errs.length ? ' → ' + errs.slice(0, 2).join(' | ') : ''));
    await ctx.close(); }
  await br.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
