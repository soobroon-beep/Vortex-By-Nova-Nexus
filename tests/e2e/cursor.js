/* Cursores «Estrella» y «Órbita»: el punto exacto es el cursor nativo, el adorno es una capa chica que lo sigue, y con el mouse quieto nada sigue dibujando. También el brillo de los botones del tema Espacial.
   node tests/e2e/cursor.js [pc|movil] [clasico|minimal|espacial] [claro] */
const go = require('./_vx.js'), A = process.argv, kind = A.includes('movil') ? 'movil' : 'pc', style = ['clasico', 'minimal', 'espacial'].find(k => A.includes(k)) || 'espacial', light = A.includes('claro');
let bad = 0; const ok = (n, c, x = '') => { if (!c) bad++; console.log(c ? 'ok   ' : 'FALLA', n, c ? '' : x); };
(async () => {
  const a = await go({vp: kind === 'pc' ? {width: 1440, height: 860} : {width: 390, height: 844}, kind, style, light, hook: true}), p = a.page, W = ms => p.waitForTimeout(ms); if (kind === 'movil') await a.run(() => switchView('chartView')); await W(1500);
  const see = () => p.evaluate(() => { const r = document.getElementById('starCursor'), c = r && r.querySelector('canvas'); if (!r) return {}; const m = new DOMMatrix(getComputedStyle(r.querySelector('.sc-mv')).transform), q = c.width ? c.getContext('2d').getImageData(0, 0, c.width, c.height).data : []; let ink = 0; for (let i = 3; i < q.length; i += 4) if (q[i]) ink++; return {on: r.classList.contains('on'), op: +getComputedStyle(r).opacity, x: m.e, y: m.f, w: c.clientWidth, px: c.width * c.height, ink, busy: CCTStarCursor.busy, core: getComputedStyle(r.querySelector('.sc-core')).display !== 'none'}; });
  const b = await p.$eval('#priceCanvas', e => { const r = e.getBoundingClientRect(); return {x: Math.round(r.left + r.width * .5), y: Math.round(r.top + r.height * .5)}; }), S = await p.evaluate(() => innerWidth * innerHeight);
  if (kind === 'movil') { // sin mouse no hay cursor nativo: la estrella sale bajo el dedo y se va al soltar
    await a.run(c => setCursorMode(c), 'Estrella'); const c = await a.cx.newCDPSession(p), T = (type, x, y) => c.send('Input.dispatchTouchEvent', {type, touchPoints: x ? [{x, y}] : []});
    await T('touchStart', b.x, b.y); for (let i = 1; i < 14; i++) { await T('touchMove', b.x - i * 7, b.y + i); await W(16); } await W(40); const s = await see(); ok('al tocar sale la estrella y sigue al dedo', s.on && s.core && Math.hypot(s.x - (b.x - 91), s.y - (b.y + 13)) < 2, JSON.stringify(s)); ok('deja estela', s.ink > 50, s.ink);
    await T('touchEnd'); await W(1900); const f = await see(); ok('al soltar se va y deja de dibujar', !f.on && !f.ink && !f.busy, JSON.stringify(f));
  } else for (const m of ['Estrella', 'Órbita']) {
    await a.run(c => setCursorMode(c), m); await p.mouse.move(b.x - 80, b.y); await p.mouse.move(b.x, b.y, {steps: 6}); await W(500); let s = await see();
    const cur = await p.$eval('#priceCanvas', e => getComputedStyle(e).cursor); ok(`${m}: el punto es el cursor del sistema`, /^url\("data:image\/svg/.test(cur) && /16 16, crosshair$/.test(cur), cur.slice(-40));
    ok(`${m}: el cursor carga`, await p.evaluate(c => new Promise(r => { const i = new Image(); i.onload = () => r(i.width === 32); i.onerror = () => r(false); i.src = c.match(/url\("(.*)"\)/)[1].replace(/\\"/g, '"'); }), cur));
    ok(`${m}: el adorno está justo en el puntero`, s.on && s.op === 1 && Math.hypot(s.x - b.x, s.y - b.y) < .3, JSON.stringify(s)); ok(`${m}: la capa es chica, no del tamaño de la pantalla`, s.px < S * .12, s.px);
    await p.mouse.down(); for (let i = 1; i < 22; i++) { await p.mouse.move(b.x + i * 8, b.y + i); await W(8); } s = await see(); ok(`${m}: se dibuja al arrastrar`, s.ink > 50 && !s.core, JSON.stringify(s));
    if (m === 'Órbita') { await p.mouse.up(); await p.mouse.down(); ok('Órbita: suelta una onda al presionar', await p.evaluate(() => document.querySelector('.sc-ping').getAnimations().length === 1)); } await p.mouse.up();
    await W(m === 'Estrella' ? 1900 : 9000); s = await see(); ok(`${m}: quieto, nada sigue dibujando`, s.on && !s.busy, JSON.stringify(s)); if (m === 'Estrella') ok('Estrella: la estela se limpia', !s.ink, s.ink);
    await p.mouse.move(b.x, b.y, {steps: 3}); await W(60); if (m === 'Órbita') ok('Órbita: al mover vuelve a girar', (await see()).busy);
    const k = await p.$eval('.right-rail .rr-btn', e => { const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }); await p.mouse.move(...k); await W(350); s = await see(); ok(`${m}: fuera del gráfico se esconde`, !s.on && s.op === 0 && !s.busy, JSON.stringify(s));
    await p.evaluate(() => document.querySelector('.chart-area').classList.add('drawing')); await p.mouse.move(b.x, b.y); await W(250); ok(`${m}: dibujando sale la cruz de precisión`, !(await see()).on && await p.$eval('#priceCanvas', e => getComputedStyle(e).cursor) === 'crosshair'); await p.evaluate(() => document.querySelector('.chart-area').classList.remove('drawing'));
  }
  for (const [m, c] of [['Flecha', 'default'], ['Cruz', 'crosshair']]) { await a.run(c => setCursorMode(c), m); if (kind === 'pc') { await p.mouse.move(b.x + 9, b.y); await p.mouse.move(b.x, b.y); } await W(200); ok(`${m}: sin adorno`, !(await see()).on && await p.$eval('#priceCanvas', e => getComputedStyle(e).cursor) === c); }
  if (style === 'espacial' && kind === 'pc') { // el brillo «respira» con el reloj del cielo; corriendo solo obligaba a componer la pantalla completa en cada cuadro
    const g = () => p.evaluate(() => document.getAnimations().filter(x => x.animationName === 'vxGal').map(x => [x.playState, x.currentTime])); const A = await g(); await W(1500); const B = await g();
    ok('los botones activos respiran sin pedir cuadros extra', A.length && B.every(x => x[0] === 'paused') && B[0][1] - A[0][1] > 600 && B[0][1] - A[0][1] < 2200, JSON.stringify([A[0], B[0]])); }
  ok('el gráfico no guarda animaciones ya terminadas (dejaban lenta la app tras elegir estilo)', await p.evaluate(() => ['chartView', 'priceCanvas'].every(i => !document.getElementById(i).getAnimations().length)));
  ok('sin errores', !a.errs.length, a.errs.slice(0, 4).join(' | ')); await a.close(); process.exit(bad ? 1 : 0);
})().catch(e => { console.log('FALLA', e.message); process.exit(1); });
