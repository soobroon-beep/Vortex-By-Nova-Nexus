// Seguridad de planes en PC, celular y TABLET: sin sesión nada premium se abre (Screener, Bots, Lens, IA, Desarrollador, Conectar exchange),
// el dock de la tablet no muestra lo premium sin sesión, Claudio/Felipe/Claudia no salen en cuentas que no son del creador,
// y el Screener sí carga en la tablet cuando el plan lo incluye.
// Uso: node tests/e2e/plan-gates.js   (CHROME=/ruta/a/chrome si no está en /opt/pw-browsers/chromium)
const {chromium} = require('playwright-core'); const http = require('http'), fs = require('fs'), path = require('path');
const root = path.resolve(__dirname, '..', '..') + '/';
const mime = {'.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2'};
const t0 = Date.UTC(2026, 9, 1); let p = 91000; const kl = [];
for (let i = 0; i < 500; i++) { const o = p, c = o + Math.sin(i / 12) * 220; kl.push([t0 + i * 36e5, o, Math.max(o, c) + 40, Math.min(o, c) - 40, c, 120, t0 + i * 36e5 + 36e5 - 1]); p = c; }
const ticker = ['BTCUSDT', 'ETHUSDT', 'SOLUSDT'].map(s => ({symbol: s, lastPrice: String(p), priceChangePercent: '1.4', quoteVolume: '1000000000'}));
const ok = (c, m) => { console.log((c ? 'OK    · ' : 'FALLA · ') + m); if (!c) process.exitCode = 1; };
(async () => {
  const srv = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]); const f = root + (u === '/' ? 'index.html' : u.slice(1)); fs.readFile(f, (e, d) => { if (e) { r.statusCode = 404; return r.end(); } r.setHeader('content-type', mime[path.extname(f)] || 'text/plain'); r.end(d); }); });
  await new Promise(r => srv.listen(0, r)); const port = srv.address().port;
  const br = await chromium.launch({executablePath: process.env.CHROME || '/opt/pw-browsers/chromium', args: ['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader']});
  const route = async page => {
    await page.addInitScript(() => { try { localStorage.setItem('vortex_tour_done', '1'); } catch {} });
    await page.route('**/*', rt => { const u = rt.request().url(), cors = {'access-control-allow-origin': '*'};
      if (u.includes('/klines')) return rt.fulfill({json: kl, headers: cors});
      if (u.includes('api.binance.com')) return rt.fulfill({json: ticker, headers: cors});
      if (u.startsWith('http://localhost')) return rt.continue(); return rt.abort(); });
  };
  const open = async (vp, q) => { const ctx = await br.newContext({viewport: vp, hasTouch: !!q, isMobile: false}); const page = await ctx.newPage(), errs = []; page.on('pageerror', e => errs.push(e.message)); await route(page);
    await page.goto(`http://localhost:${port}/${q || ''}`); await page.waitForTimeout(4500);
    await page.evaluate(() => { document.querySelectorAll('[data-wl="close"], [data-pl-close]').forEach(b => b.click()); }); await page.waitForTimeout(300); return {page, errs, ctx}; };
  const blocked = (page, v) => page.evaluate(v => { document.querySelectorAll('.vw-ov').forEach(x => x.remove()); CCT_switchView(v); return !document.getElementById(v).classList.contains('active') && document.body.dataset.side !== v; }, v);

  // ───── TABLET sin sesión ─────
  { const {page, errs, ctx} = await open({width: 1180, height: 820}, '?tablet=1');
    ok(await page.evaluate(() => document.documentElement.classList.contains('vx-tab') && !!document.getElementById('tabDock')), 'tablet: carga con su dock');
    ok(await page.evaluate(() => window.CCT_authReady === true && !CCTPlans.user && CCTPlans.current() === 'free'), 'tablet: sin sesión = Gratis');
    const vis = await page.evaluate(() => [...document.querySelectorAll('#tabDock .td-btn')].filter(b => !b.hidden && getComputedStyle(b).display !== 'none').map(b => b.dataset.v || b.dataset.a));
    ok(!['screenerView', 'botLabView', 'lensView', 'aiView', 'devView'].some(v => vis.includes(v)), 'tablet sin sesión: no salen Screener, Bots, Lens, IA ni Dev en el dock (' + vis.join(', ') + ')');
    for (const v of ['screenerView', 'botLabView', 'lensView', 'aiView', 'devView']) ok(await blocked(page, v), `tablet sin sesión: ${v} no se abre aunque se llame directo`);
    ok(await page.evaluate(() => { CCTExchange.open(); const o = document.querySelector('.xc-ov'); return !o || o.hidden; }), 'tablet sin sesión: «Conectar exchange» no se abre');
    ok(await page.evaluate(() => !!document.querySelector('.vw-ov')), 'sin sesión: al tocar algo de tu cuenta sale la ventana para iniciar sesión');
    await page.evaluate(() => document.querySelectorAll('.vw-ov').forEach(x => x.remove()));
    ok(await page.evaluate(() => [window.CCTClaudioUI, window.CCTFelipeUI, window.CCTClaudiaUI].filter(Boolean).every(U => U.card() === '' && U.liveRow() === null)), 'sin sesión: Claudio, Felipe y Claudia no salen');
    ok(await page.evaluate(() => !(CCTBotLabUI.state().bots || []).some(b => b.preset) && !CCTBotLabUI.state().claudio), 'sin sesión: Nova Bot Lab sin bots del creador');
    // cuenta Gratis con sesión (simulada): los premium salen bloqueados (galaxia) y al tocarlos abren planes, no la sección
    await page.evaluate(async () => { document.body.classList.add('signed-in'); firebase.firestore = () => ({doc: () => ({get: async () => ({exists: false, data: () => ({})})})}); /* la cuenta simulada no tiene plan en el servidor */ await CCTPlans.setUser({uid: 'usuarioPrueba123', email: 'alguien@ejemplo.com'}); document.dispatchEvent(new CustomEvent('vx:account')); });
    await page.waitForTimeout(500);
    const st = await page.evaluate(() => { const b = document.querySelector('#tabDock [data-v="botLabView"]'); return {shown: !b.hidden, lock: b.classList.contains('gx-lock')}; });
    ok(st.shown && st.lock, 'tablet Gratis con sesión: Bots sale con fondo de galaxia (bloqueado)');
    await page.click('#tabDock [data-v="botLabView"]'); await page.waitForTimeout(400);
    ok(await page.evaluate(() => !document.getElementById('botLabView').classList.contains('active') && !!document.querySelector('.pl-ov:not([hidden])')), 'tablet Gratis: tocar Bots abre los planes, no Nova Bot Lab');
    ok(await page.evaluate(() => !CCTPlans.owner && [window.CCTClaudioUI].filter(Boolean).every(U => U.card() === '')), 'cuenta que no es del creador: sin Claudio');
    // Screener en la tablet cuando el plan lo incluye (se simula el permiso del plan): ahora sí carga
    await page.evaluate(() => { document.querySelectorAll('[data-pl-close]').forEach(b => b.click()); const P = CCTPlans, can0 = P.can; P.can = f => f === 'screener' || can0(f); CCT_switchView('screenerView'); });
    await page.waitForTimeout(6000);
    const scr = await page.evaluate(() => ({act: document.getElementById('screenerView').classList.contains('active'), html: (document.getElementById('screenerView').innerText || '').length, rows: window.CCTScreener.rows().length, busy: CCTScreener.busy()}));
    ok(scr.act && (scr.rows > 0 || scr.busy) && scr.html > 40, `tablet: el Screener abre y carga (filas ${scr.rows}${scr.busy ? ', escaneando' : ''})`);
    ok(!errs.length, 'tablet: sin errores de JavaScript' + (errs.length ? ' → ' + errs.slice(0, 3).join(' | ') : ''));
    await ctx.close(); }

  // ───── PC sin sesión ─────
  { const {page, errs, ctx} = await open({width: 1500, height: 900});
    for (const v of ['screenerView', 'botLabView', 'lensView', 'aiView', 'devView']) ok(await blocked(page, v), `PC sin sesión: ${v} no se abre`);
    await page.evaluate(() => document.querySelectorAll('.vw-ov').forEach(x => x.remove()));
    ok(await page.evaluate(() => !document.getElementById('rrBotLab').getClientRects().length), 'PC sin sesión: el icono de Nova Bot Lab ni siquiera sale');
    await page.evaluate(() => document.getElementById('rrBotLab').click()); await page.waitForTimeout(300);
    ok(await page.evaluate(() => document.body.dataset.side !== 'botLabView'), 'PC sin sesión: aunque se forzara el clic, Nova Bot Lab no se abre');
    ok(await page.evaluate(() => !document.querySelector('#rrDev, [data-side="devView"], .am-dev')), 'PC sin sesión: nada de desarrollador en la barra ni en la cuenta');
    ok(!errs.length, 'PC: sin errores de JavaScript' + (errs.length ? ' → ' + errs.slice(0, 3).join(' | ') : ''));
    await ctx.close(); }

  // ───── Celular sin sesión ─────
  { const {page, errs, ctx} = await open({width: 400, height: 860});
    for (const v of ['screenerView', 'lensView', 'aiView', 'botLabView']) ok(await blocked(page, v), `celular sin sesión: ${v} no se abre`);
    await page.evaluate(() => document.querySelectorAll('.vw-ov').forEach(x => x.remove()));
    ok(await page.evaluate(() => ['lensView', 'screenerView', 'aiView'].every(v => { const b = document.querySelector(`.bottom-nav [data-view="${v}"]`); return !b || !b.getClientRects().length; })), 'celular sin sesión: Lens, Screener e IA ni siquiera salen en la barra');
    ok(!errs.length, 'celular: sin errores de JavaScript' + (errs.length ? ' → ' + errs.slice(0, 3).join(' | ') : ''));
    await ctx.close(); }
  await br.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
