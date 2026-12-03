/* Prueba e2e: Deshacer / Rehacer sirve para TODA la app, no solo para los dibujos.
   Borrar un indicador sin querer → Deshacer lo regresa → Rehacer lo vuelve a quitar. También Mi seguimiento y dibujos,
   y cambiar de moneda (navegación) no entra al historial ni lo borra.
   Uso: node tests/e2e/undo-global.js   (necesita playwright-core) */
const {chromium} = require('playwright-core'); const http = require('http'), fs = require('fs'), path = require('path');
const root = path.resolve(__dirname, '..', '..') + '/';
const mime = {'.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2'};
const SYMS = ['BTC', 'ETH', 'ZEC'], t24 = SYMS.map((b, i) => ({symbol: b + 'USDT', lastPrice: String(1300 - i * 100), priceChangePercent: '4.06', quoteVolume: String(9e9 - i)}));
const kl = () => Array.from({length: 300}, (_, i) => { const t = Date.now() - (300 - i) * 3600e3, p = 1200 + Math.sin(i / 9) * 90 + i * .3; return [t, p, p + 25, p - 25, p + (i % 3 - 1) * 8, 100, t + 3599e3]; });
let fail = 0; const ok = (c, m) => { console.log((c ? 'OK    · ' : 'FALLA · ') + m); if (!c) fail = 1; };
(async () => {
  const srv = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]), f = root + (u === '/' ? 'index.html' : u.slice(1)); fs.readFile(f, (e, d) => { if (e) { r.statusCode = 404; return r.end(); } r.setHeader('content-type', mime[path.extname(f)] || 'text/plain'); r.end(d); }); });
  await new Promise(r => srv.listen(0, r)); const port = srv.address().port;
  const br = await chromium.launch({executablePath: process.env.CHROME || '/opt/pw-browsers/chromium', args: ['--no-sandbox']});
  const json = (route, body) => route.fulfill({body: JSON.stringify(body), contentType: 'application/json', headers: {'access-control-allow-origin': '*'}});
  for (const [name, vp, mobile] of [['PC', {width: 1440, height: 900}, false], ['celular', {width: 412, height: 860}, true]]) {
    const ctx = await br.newContext({viewport: vp, isMobile: mobile, hasTouch: mobile}), page = await ctx.newPage(), errs = []; page.on('pageerror', e => errs.push(String(e)));
    await page.route('**/*', route => { const u = route.request().url(); if (u.startsWith('http://localhost')) return route.continue(); if (u.includes('/klines')) return json(route, kl()); if (u.includes('/ticker/24hr')) return json(route, t24); if (u.includes('/ticker/price')) return json(route, {price: '1300'}); return route.abort(); });
    await ctx.addInitScript(() => { try { localStorage.setItem('vortex_tour_done', '1'); if (!localStorage.getItem('cct_mobile_v1')) localStorage.setItem('cct_mobile_v1', JSON.stringify({symbol: 'ZECUSDT', interval: '1h', symbols: ['BTCUSDT', 'ETHUSDT', 'ZECUSDT'], indicators: {volume: true, ema: true, rsi: true}})); } catch {} });
    await page.goto(`http://localhost:${port}/?cct_debug=1`); await page.waitForSelector('#watchView'); await page.waitForTimeout(2500); await page.evaluate(() => document.querySelectorAll('.vw-ov').forEach(e => e.remove())); // ventana de iniciar sesión: aquí no hace falta
    if (mobile) { await page.evaluate(() => { const b = document.querySelector('.bottom-nav [data-view="chartView"]'); if (b) b.click(); }); await page.waitForTimeout(600); }
    const st = () => page.evaluate(() => JSON.parse(JSON.stringify(window.CCT_DEBUG.state)));
    const undo = () => page.evaluate(() => document.getElementById('undoDraw').click()), redo = () => page.evaluate(() => document.getElementById('redoDraw').click());
    const onInds = s => Object.keys(s.indicators).filter(k => s.indicators[k]).sort().join(',');
    // 1) borrar un indicador desde la leyenda y deshacer
    if (!(await page.$('.leg-row'))) { await page.click('#legToggle'); await page.waitForTimeout(400); }
    const before = onInds(await st());
    await page.click('.leg-row [data-do="del"]'); await page.waitForTimeout(400);
    const afterDel = onInds(await st());
    ok(afterDel !== before, `${name}: eliminar un indicador lo quita (${before} → ${afterDel})`);
    ok(!(await page.$eval('#undoDraw', b => b.disabled)), `${name}: el botón Deshacer queda activo`);
    await undo(); await page.waitForTimeout(500);
    ok(onInds(await st()) === before, `${name}: Deshacer regresa el indicador eliminado (${onInds(await st())})`);
    ok(!(await page.$eval('#redoDraw', b => b.disabled)), `${name}: el botón Rehacer queda activo`);
    await redo(); await page.waitForTimeout(500);
    ok(onInds(await st()) === afterDel, `${name}: Rehacer lo vuelve a quitar`);
    await undo(); await page.waitForTimeout(400);
    // 2) Ctrl+Z con un cambio de Mi seguimiento
    const syms0 = (await st()).symbols.join(',');
    await page.evaluate(() => { const s = window.CCT_DEBUG.state; s.symbols = s.symbols.filter(x => x !== 'ETHUSDT'); document.body.dispatchEvent(new Event('pointerdown', {bubbles: true})); window.CCT_DEBUG.save(); });
    ok((await st()).symbols.join(',') !== syms0, `${name}: se quitó ETH de Mi seguimiento`);
    await page.mouse.click(5, vp.height - 5).catch(() => {}); await page.keyboard.press('Control+z'); await page.waitForTimeout(500);
    ok((await st()).symbols.join(',') === syms0, `${name}: Ctrl+Z regresa la moneda a Mi seguimiento`);
    // 3) dibujos siguen funcionando con el mismo historial
    const nd0 = await page.evaluate(() => window.CCT_DEBUG.getDrawings().length);
    await page.evaluate(() => { document.body.dispatchEvent(new Event('pointerdown', {bubbles: true})); const g = window.CCT_DEBUG.getDrawings(); window.CCT_DEBUG.setDrawings([...g, {id: 'tst' + Date.now(), type: 'horizontal', a: {t: Date.now(), p: 1250}}]); });
    ok(await page.evaluate(() => window.CCT_DEBUG.getDrawings().length) === nd0 + 1, `${name}: se agregó un dibujo`);
    await undo(); await page.waitForTimeout(400);
    ok(await page.evaluate(() => window.CCT_DEBUG.getDrawings().length) === nd0, `${name}: Deshacer quita el dibujo`);
    // 4) cambios automáticos (sin que toques nada) no entran al historial
    await page.waitForTimeout(2700);
    await page.evaluate(() => { const s = window.CCT_DEBUG.state; s.novaParams = Object.assign({}, s.novaParams, {zzAuto: 1}); window.CCT_DEBUG.save(); });
    await redo(); await page.waitForTimeout(300); // rehacer el dibujo
    ok(await page.evaluate(() => window.CCT_DEBUG.getDrawings().length) === nd0 + 1, `${name}: Rehacer regresa el dibujo aunque haya habido un cambio automático en medio`);
    ok((await st()).novaParams.zzAuto === 1, `${name}: el cambio automático no se pierde al deshacer/rehacer`);
    ok(errs.length === 0, `${name}: sin errores de JavaScript ${errs.join(' | ')}`);
    await page.screenshot({path: `/tmp/undo-${mobile ? 'movil' : 'pc'}.png`});
    await ctx.close();
  }
  await br.close(); srv.close(); process.exit(fail);
})().catch(e => { console.error(e); process.exit(1); });
