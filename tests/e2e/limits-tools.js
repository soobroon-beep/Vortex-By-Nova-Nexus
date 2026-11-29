// Límite de indicadores por plan (Gratis 5) y herramientas de dibujo en celular/tablet aunque no tengas favoritas.
// Uso: node tests/e2e/limits-tools.js
const {chromium} = require('playwright-core'); const http = require('http'), fs = require('fs'), path = require('path');
const root = path.resolve(__dirname, '..', '..') + '/';
const mime = {'.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2'};
const t0 = Date.UTC(2026, 9, 1); let p = 91000; const kl = [];
for (let i = 0; i < 400; i++) { const o = p, c = o + Math.sin(i / 12) * 220; kl.push([t0 + i * 36e5, o, Math.max(o, c) + 40, Math.min(o, c) - 40, c, 120, t0 + i * 36e5 + 36e5 - 1]); p = c; }
const ok = (c, m) => { console.log((c ? 'OK    · ' : 'FALLA · ') + m); if (!c) process.exitCode = 1; };
(async () => {
  const srv = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]); const f = root + (u === '/' ? 'index.html' : u.slice(1)); fs.readFile(f, (e, d) => { if (e) { r.statusCode = 404; return r.end(); } r.setHeader('content-type', mime[path.extname(f)] || 'text/plain'); r.end(d); }); });
  await new Promise(r => srv.listen(0, r)); const port = srv.address().port;
  const br = await chromium.launch({executablePath: process.env.CHROME || '/opt/pw-browsers/chromium', args: ['--no-sandbox']});
  const mk = async (vp, q) => { const ctx = await br.newContext({viewport: vp, hasTouch: true}); const page = await ctx.newPage(), errs = []; page.on('pageerror', e => errs.push(e.message));
    await page.addInitScript(() => localStorage.setItem('vortex_tour_done', '1'));
    await page.route('**/*', rt => { const u = rt.request().url(), cors = {'access-control-allow-origin': '*'}; if (u.includes('/klines')) return rt.fulfill({json: kl, headers: cors}); if (u.includes('api.binance.com')) return rt.fulfill({json: [{symbol: 'BTCUSDT', lastPrice: String(p), priceChangePercent: '1.2', quoteVolume: '1e9'}], headers: cors}); if (u.startsWith('http://localhost')) return rt.continue(); return rt.abort(); });
    await page.goto(`http://localhost:${port}/${q || ''}`); await page.waitForTimeout(5500); await page.evaluate(() => document.querySelectorAll('.vw-ov').forEach(x => x.remove())); return {page, errs, ctx}; };

  { const {page, errs, ctx} = await mk({width: 1440, height: 860});
    const r = await page.evaluate(() => { const want = ['sma200', 'bollinger', 'vwap', 'macd', 'atr', 'obv', 'cci'], on = () => Object.entries(CCT_ind ? {} : {}).length; const res = [];
      for (const k of want) { const b = document.createElement('button'); b.dataset.ind = k; document.body.appendChild(b); b.click(); b.remove(); }
      return {n: document.getElementById('indicatorCount').textContent}; });
    const n = +(/\((\d+)\)/.exec(r.n) || [])[1]; ok(n === 5, `Gratis: se para en 5 indicadores (${r.n})`);
    ok(await page.evaluate(() => !!document.querySelector('.vw-ov')), 'sin cuenta: al pasar el límite sale la ventana para iniciar sesión');
    await page.evaluate(() => document.querySelectorAll('.vw-ov').forEach(x => x.remove()));
    const al = await page.evaluate(() => { const r = []; for (let i = 0; i < 4; i++) r.push(!!CCT_pixel.addAlert({symbol: 'BTCUSDT', price: 100000 + i * 1000, dir: 'up', last: 95000})); return r; });
    ok(al.join() === 'true,true,true,false', `Gratis: hasta 3 alertas activas (${al.join()})`);
    const dc = await page.evaluate(() => { CCT_switchView('discordView'); CCTDiscord.paint(); const b = document.getElementById('discordBox'); return {open: document.body.dataset.side === 'discordView' || document.getElementById('discordView').classList.contains('active'), join: !!(b && /Unirme a Nova Nexus/.test(b.textContent)), hookLocked: !!(b && b.querySelector('.dc-lock')) && !document.getElementById('dcHook')}; });
    ok(dc.open && dc.join, 'Gratis: el panel de Discord abre y se puede unir al servidor');
    ok(dc.hookLocked, 'Gratis: el canal propio de avisos sale como plan Plus (sin campo para pegar el webhook)');
    ok(!errs.length, 'sin errores' + (errs.length ? ' → ' + errs.slice(0, 2).join(' | ') : '')); await ctx.close(); }

  for (const [vp, q, name] of [[{width: 400, height: 860}, '', 'celular'], [{width: 1180, height: 820}, '?tablet=1', 'tablet']]) {
    const {page, errs, ctx} = await mk(vp, q);
    await page.evaluate(() => CCT_favTools.set([])); await page.waitForTimeout(200); // sin favoritas
    const info = await page.evaluate(() => { const pb = document.getElementById('favPillBtn'); const bar = document.getElementById('favBar'); return {pb: !!pb, kind: pb && pb.dataset.kind, tools: bar ? bar.querySelectorAll('[data-fav-tool]').length : 0, all: bar ? !!bar.querySelector('[data-fav-x="tools"]') : false}; });
    ok(info.pb && info.kind === 'draw' && info.tools >= 6 && info.all, `${name}: sin favoritas la cápsula muestra el lápiz y la barra trae ${info.tools} herramientas + «Todas»`);
    await page.evaluate(() => CCT_favTools.set(['fib', 'long'])); await page.waitForTimeout(200);
    const i2 = await page.evaluate(() => { const bar = document.getElementById('favBar'); return {kind: document.getElementById('favPillBtn').dataset.kind, tools: [...bar.querySelectorAll('[data-fav-tool]')].map(b => b.dataset.favTool), all: !!bar.querySelector('[data-fav-x="tools"]')}; });
    ok(i2.kind === 'fav' && i2.tools.join() === 'fib,long' && i2.all, `${name}: con favoritas salen la estrella, solo tus favoritas y «Todas»`);
    ok(!errs.length, `${name}: sin errores` + (errs.length ? ' → ' + errs.slice(0, 2).join(' | ') : '')); await ctx.close(); }
  await br.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
