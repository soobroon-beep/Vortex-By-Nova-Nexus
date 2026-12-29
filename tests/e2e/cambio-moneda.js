// Al cambiar de moneda (lista o pestaña) Operar y Libro siguen a la nueva, y el precio grande no se atrasa aunque el navegador vaya cargado.
// Uso: node tests/e2e/cambio-moneda.js [pc|tab|movil]. Exchange y precios simulados: no se envía ninguna orden.
const go = require('./_vx.js'), kind = process.argv[2] || 'pc'; let bad = 0; const ok = (n, v, x) => { if (!v) bad++; console.log((v ? 'ok   ' : 'MAL  ') + n, x == null ? '' : x); };
(async () => {
  const a = await go({vp: kind === 'pc' ? {width: 1440, height: 860} : kind === 'tab' ? {width: 820, height: 1180} : {width: 390, height: 844}, kind, pre: () => { try { localStorage.setItem('cct_nov_gz', '1'); } catch {} }}), p = a.page, W = ms => p.waitForTimeout(ms);
  const PX = {BTCUSDT: 87000, ETHUSDT: 2800}; let slow = 0;
  await p.route(/\/depth/, async r => { const s = new URL(decodeURIComponent(r.request().url()).replace(/^.*?(https:\/\/[^?]*binance)/, '$1')).searchParams.get('symbol'), c = PX[s] || 100, w = s === 'BTCUSDT' ? slow : 0; if (w) await new Promise(z => setTimeout(z, w)); await r.fulfill({json: {bids: [[c - 1, 2], [c - 2, 3]], asks: [[c + 1, 2], [c + 2, 3]]}, headers: {'access-control-allow-origin': '*'}}).catch(() => {}); });
  await p.goto(`http://localhost:${a.port}/?cct_debug=1`); await W(4500); await a.clean();
  await p.evaluate(() => { const b = document.querySelector('.vw-ov [data-wl=close]'); if (b) b.click(); document.querySelectorAll('.bottom-nav [data-view=chartView],#tabDock [data-v=chartView]').forEach(x => x.click()); Object.assign(CCTExchange, {canTrade: () => true, connected: () => true, info: () => ({name: 'Prueba'}), permWarn: () => '', snap: () => ({equity: 1000, free: 800, at: Date.now(), positions: [], orders: []}), protections: () => ({}), onChart: () => true}); }); await W(900);
  const sym = () => p.evaluate(() => document.querySelector('#coinTitle').textContent.replace(/\s/g, '')), pick = s => p.evaluate(s => CCT_DEBUG.selectSymbol(s), s), mid = () => p.evaluate(() => { const s = CCTBook.stats(); return s ? Math.round(s.mid) : null; });
  await p.evaluate(() => { CCTTrade.toggle(true); }); await W(400); await p.evaluate(() => { const b = document.querySelector('[data-tr-type="limit"]'); b.click(); const i = document.querySelector('[data-tr-in="price"]'); i.value = '86500'; i.dispatchEvent(new Event('input', {bubbles: true})); });
  await pick('ETHUSDT'); await W(700); let v = await p.evaluate(() => ({p: +document.querySelector('[data-tr-in="price"]').value, u: document.querySelector('.tr-panel').innerText})); ok('Operar: el precio de la moneda anterior no se queda', v.p !== 86500 && !(v.p > 20000), v.p);
  await pick('BTCUSDT'); await W(700); await p.evaluate(() => { CCTTrade.toggle(false); CCTBook.toggle(true); }); await W(1200); ok('Libro de BTC', await mid() === 87000, await mid());
  await pick('ETHUSDT'); await W(700); ok('Libro: cambia al instante a ETH', await mid() === 2800, await mid());
  await pick('BTCUSDT'); await W(900); slow = 1500; await W(2700); await pick('ETHUSDT'); let mix = 0; for (let i = 0; i < 24; i++) { const m = await mid(); if (m && m > 20000) mix++; await W(120); } ok('Libro: una respuesta atrasada de BTC no se muestra como ETH', !mix && await mid() === 2800, `${mix} veces, ${await mid()}`); slow = 0;
  if (kind !== 'movil') { // pestañas
    await p.evaluate(() => document.querySelector('#tabAdd').click()); await W(500); await pick('BTCUSDT'); await W(1000); const b0 = await mid(); await p.evaluate(() => { const t = CCT_DEBUG.state.tabs.find(x => x.s === 'ETHUSDT'); document.querySelector(`#chartTabs [data-tab="${t.id}"]`).click(); }); await W(900); ok('Libro: sigue al cambiar de pestaña', b0 === 87000 && await sym() === 'ETH/USDT' && await mid() === 2800, `${b0} → ${await sym()} ${await mid()}`);
  }
  await p.evaluate(() => CCTBook.toggle(false)); await W(300);
  await p.route(/\/klines/, r => r.abort()); // los precios de prueba de ETH los pone esta parte: una lectura simulada a media prueba los pisaba
  for (const [nm, lag, drop] of [['normal', 0, 0], ['hora de cuadro atrasada', 300, 0], ['casi sin cuadros', 0, 900]]) {
    await p.evaluate(([lag, drop]) => { window.__raf = window.__raf || window.requestAnimationFrame.bind(window); window.requestAnimationFrame = f => (drop ? setTimeout(() => f(performance.now()), drop) : window.__raf(t => f(t - lag))); }, [lag, drop]);
    const r = await p.evaluate(() => new Promise(res => { let k = 0, far = 0; const b = {...__cctReplay.bars().at(-1)}, iv = setInterval(() => { k++; const c = +(2800 + k * 1.5).toFixed(2), z = __cctReplay.bars().at(-1); CCT_DEBUG.applyKline({...b, t: z.t, h: Math.max(b.h, c), l: Math.min(b.l, c), c}); const s = +document.querySelector('#lastPrice').textContent.replace(/,/g, ''); if (Math.abs(s - c) > .02) far++; if (k >= 20) { clearInterval(iv); const s = []; for (let i = 1; i < 11; i++) setTimeout(() => { const v = __cctReplay.bars().at(-1).c; s.push(v); if (i === 10) res({far, c, fin: s.some(v => Math.abs(v - c) < .01), s}); }, i * 110); } }, 130); }));
    ok(`Precio grande al día (${nm})`, r.far <= 1 && r.fin, JSON.stringify(r));
  }
  ok('sin errores', !a.errs.length, a.errs.join(' | ')); console.log(bad ? 'HAY FALLAS' : 'todo bien'); await a.close(); process.exit(bad ? 1 : 0);
})().catch(e => { console.log('FALLA', e.message.slice(0, 400)); process.exit(1); });
