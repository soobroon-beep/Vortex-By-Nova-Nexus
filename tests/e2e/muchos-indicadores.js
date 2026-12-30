// Con ~20 indicadores el gráfico no se traba: el precio en vivo y el cursor usan el cuadro ligero (capas LY de app.js), el cuadro ligero se ve igual que el completo
// y a los scripts solo viaja la vela que cambió. Uso: node tests/e2e/muchos-indicadores.js [pc|movil]
const fs = require('fs'), path = require('path'), assert = require('assert'), boot = require('./_vx.js'), kind = process.argv[2] || 'pc';
const live = () => { window.WebSocket = class { constructor(u) { setTimeout(() => { this.onopen && this.onopen({}); if (/aggTrade/.test(u)) this.t = setInterval(() => !window.__quieto && this.onmessage && this.onmessage({data: JSON.stringify({stream: 'x', data: {e: 'aggTrade', p: String(88000 + Math.sin(Date.now() / 900) * 60), q: '0.1', T: Date.now(), E: Date.now()}})}), 100); }, 50); } send() {} close() { clearInterval(this.t); } addEventListener() {} }; };
const HOOK = `window.__T = {
  poner(std, pine) { for (const k of std) state.indicators[k] = true; state.pine = pine.map(sid => ({sid, on: true, inputs: {}})); legOpen = true; recalc(); pineKey = ''; schedulePine(); render(); },
  listos: () => state.pine.length && state.pine.every(p => pineRes[p.sid] && pineRes[p.sid].ok), errores: () => state.pine.filter(p => pineRes[p.sid] && !pineRes[p.sid].ok).map(p => p.sid),
  contar() { const N = window.__n = {completo: 0, ligero: 0, corridas: 0, velas: 0}, a = renderCore, b = lyDraw, f = pineFeed; renderCore = () => { N.completo++; return a(); }; lyDraw = () => { const r = b(); if (r) N.ligero++; return r; }; pineFeed = (w, m) => { const r = f(w, m); N.corridas++; N.velas += (r.feed || [{tail: r.candles}]).reduce((s, q) => s + q.tail.length, 0); return r; }; },
  foto(modo) { const cv = document.querySelector('#priceCanvas'); if (modo === 'directo') { inertiaRaf = 1; render(); inertiaRaf = 0; } else { render(); if (modo === 'ligero' && !lyDraw()) return null; } return cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; }, total: () => candles.length};\n`;
(async () => {
  const a = await boot({vp: kind === 'pc' ? {width: 1440, height: 860} : {width: 390, height: 844}, kind, pre: live}), p = a.page;
  await p.route('**/app.js*', rt => { const s = fs.readFileSync(path.join(__dirname, '../../app.js'), 'utf8'), g = 'window.__cctScripts = {'; if (!s.includes(g)) throw Error('sin gancho'); rt.fulfill({contentType: 'text/javascript', body: s.replace(g, () => HOOK + g)}); }); await a.ready();
  await p.evaluate(() => CCT_switchView('chartView')); await p.waitForTimeout(800);
  await p.evaluate(() => __T.poner(['sma200', 'bollinger', 'supertrend', 'ichimoku', 'vpvr', 'patterns', 'dchan', 'macd'], ['cat:nova-lite', 'free:oss-smc-toolkit-btankutt', 'free:oss-order-blocks-fvg-proea', 'free:oss-volume-profile-plus-btankutt', 'free:emaribbon', 'free:oss-wave-structure-pro-v2-viprasol', 'free:zigzag', 'free:utbot', 'free:squeeze', 'free:wavetrend']));
  await p.waitForFunction(() => __T.listos(), null, {timeout: 60000}); await p.waitForTimeout(2500); await p.evaluate(() => __T.contar());
  await p.waitForTimeout(5000); let n = await p.evaluate(() => Object.assign({}, __n)); console.log('en vivo, 5 s:', JSON.stringify(n));
  // en celular el panel MACD acomoda su escala unos cuadros tras cada recálculo: 51–66 dibujos completos en 5 s, igual en la 1.0.0 oficial (medido el 30 dic 2026); si el precio en vivo dejara de usar el cuadro ligero, «ligero» sería 0
  const pc = kind === 'pc'; assert(n.ligero > (pc ? 3 : 2) * n.completo, 'el precio en vivo casi siempre usa el cuadro ligero'); assert(n.completo < (pc ? 60 : 80), 'no se redibuja todo con cada precio');
  assert(!n.corridas || n.velas / n.corridas < (await p.evaluate(() => __T.total())) / 4, 'a los scripts solo viaja lo que cambió');
  await p.evaluate(() => { window.__quieto = true; }); await p.waitForTimeout(2500);
  if (kind === 'pc') { const b = await p.$eval('#priceCanvas', e => { const r = e.getBoundingClientRect(); return {x: r.left + r.width * .6, y: r.top + r.height * .3}; }), c0 = await p.evaluate(() => Object.assign({}, __n)); for (let i = 0; i < 40; i++) { await p.mouse.move(b.x + i * 3, b.y + i); await p.waitForTimeout(16); } n = await p.evaluate(() => Object.assign({}, __n)); console.log('cursor:', n.completo - c0.completo, 'completos,', n.ligero - c0.ligero, 'ligeros'); assert(n.ligero - c0.ligero > 3 * (n.completo - c0.completo), 'el cursor no redibuja los indicadores'); await p.mouse.move(b.x, 5); await p.waitForTimeout(300); }
  const d = await p.evaluate(() => { // las tres fotos en el mismo instante, sin que entre un precio en medio
    const F = ['directo', 'capas', 'ligero'].map(m => __T.foto(m)); if (!F[2]) return null;
    const dif = (x, y) => { let k = 0; for (let i = 0; i < x.length; i += 4) { let m = 0; for (let j = 0; j < 3; j++) m = Math.max(m, Math.abs(x[i + j] * x[i + 3] - y[i + j] * y[i + 3])); if (m / 255 > 24) k++; } return k / (x.length / 4) * 100; }; return [dif(F[0], F[1]), dif(F[1], F[2])]; });
  assert(d, 'con el gráfico quieto hay cuadro ligero'); console.log('píxeles distintos: directo/capas', d[0].toFixed(3) + '%', '· capas/ligero', d[1].toFixed(3) + '%'); assert(d[0] < 1 && d[1] < .2, 'las capas se ven igual');
  assert.deepEqual(await p.evaluate(() => __T.errores()), []); assert.deepEqual(a.errs, []); console.log('ok', kind); await a.close();
})().catch(e => { console.error(e); process.exit(1); });
