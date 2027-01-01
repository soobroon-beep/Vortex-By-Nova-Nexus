/* Tema Espacial: el cielo de estrellas no se reinicia nunca (ventana, giro, diseño, cambio de estilo, volver a abrir) y no da brincos. También el selector de estilo y los logos de Avisos.
   node tests/e2e/cielo.js [pc|tab|movil] [claro] */
const go = require('./_vx.js'), kind = ['pc', 'tab', 'movil'].find(k => process.argv.includes(k)) || 'pc', light = process.argv.includes('claro'), VP = {pc: {width: 1280, height: 800}, tab: {width: 820, height: 1180}, movil: {width: 390, height: 844}}[kind];
let bad = 0; const ok = (n, c, x = '') => { if (!c) bad++; console.log(c ? 'ok   ' : 'FALLA', n, c ? '' : x); };
(async () => {
  const a = await go({vp: VP, kind, style: 'espacial', light, hook: true}), p = a.page, W = ms => p.waitForTimeout(ms);
  const prep = () => p.evaluate(() => {
    /* foto del cielo: cuánta luz hay en cada cuadrito de 5 puntos, en la esquina que siempre se ve */
    window.__foto = () => { const c = document.getElementById('vxStars'), g = c.getContext('2d'), d = Math.min(devicePixelRatio || 1, 1.25), w = Math.round(340 * d), h = Math.round(360 * d), D = g.getImageData(0, 0, w, h).data, q = 5, cw = Math.ceil(w / q), o = new Float32Array(cw * Math.ceil(h / q)); for (let i = 0; i < w * h; i++) { const e = D[i * 4 + 3]; if (e) o[Math.floor(Math.floor(i / w) / q) * cw + Math.floor(i % w / q)] += e / 255; } return o; };
    window.__dif = (a, b) => { if (a.length !== b.length) return 9; let s = 0, t = 0; for (let i = 0; i < a.length; i++) { s += Math.abs(a[i] - b[i]); t += a[i] + b[i]; } return s / (t || 1); }; }); // 0 = el mismo cielo · cerca de 1 = otro cielo
  await W(1800); await prep(); const n0 = await p.evaluate(() => { const f = __foto(); return f.reduce((x, y) => x + (y > .15), 0); }); ok('hay estrellas', n0 > 20, n0);
  const mide = async (n, f, max = .6) => { const d = await p.evaluate(async f => { const A = __foto(); await (0, eval)('(' + f + ')')(); await new Promise(r => setTimeout(r, 60)); return __dif(A, __foto()); }, f.toString()); ok(`${n}: sigue el mismo cielo`, d < max, d.toFixed(2)); };
  await mide('la app avisa que cambió el tamaño (diseños, teclado)', () => { for (let i = 0; i < 5; i++) dispatchEvent(new Event('resize')); });
  let F = await p.evaluate(() => { window.__A = __foto(); }); await p.setViewportSize({width: VP.width, height: VP.height - 90}); await W(120); ok('ventana más baja: sigue el mismo cielo', await p.evaluate(() => __dif(__A, __foto())) < .6);
  await p.evaluate(() => { window.__A = __foto(); }); await p.setViewportSize({width: Math.max(VP.width, VP.height), height: Math.max(420, Math.min(VP.width, VP.height))}); await W(120); ok('girar o ensanchar: sigue el mismo cielo', await p.evaluate(() => __dif(__A, __foto())) < .6); await p.setViewportSize(VP); await W(120);
  await mide('ir a otro estilo y regresar', () => { VXTheme.set('minimal'); VXTheme.set('espacial'); });
  /* sin brincos: ningún cuadro cambia mucho más que los demás */
  const J = await p.evaluate(async () => { let A = __foto(), L = []; const t0 = performance.now(); while (performance.now() - t0 < 6000) { await new Promise(r => setTimeout(r, 70)); const B = __foto(); L.push(__dif(A, B)); A = B; } L.sort((x, y) => x - y); return [L[L.length >> 1], L[L.length - 1], L.length]; }); ok('6 s sin brincos', J[1] < Math.max(.45, J[0] * 5), J.join(' ')); console.log('       cambio entre fotos: normal', J[0].toFixed(3), '· mayor', J[1].toFixed(3));
  /* volver a abrir */
  await p.evaluate(() => dispatchEvent(new Event('pagehide'))); const S = await p.evaluate(() => +localStorage.getItem('vx-sky')); ok('guarda por dónde va el cielo', S > .5, S);
  await p.reload(); await W(4500); const S2 = await p.evaluate(() => { dispatchEvent(new Event('pagehide')); return +localStorage.getItem('vx-sky'); }); ok('al volver a abrir continúa, no empieza de cero', S2 >= S && S2 < S + 30, `${S} → ${S2}`); await a.clean();
  /* selector */
  await a.run(() => switchView('customView')); await W(700); const c = await p.evaluate(() => [...document.querySelectorAll('#customView .stv')].map(b => { const r = b.getBoundingClientRect(), s = b.querySelector('svg').getBoundingClientRect(); return {k: b.dataset.vxPick, on: b.getAttribute('aria-checked'), ok: s.width > 60 && s.height > 80 && r.right <= innerWidth && b.scrollWidth <= b.clientWidth + 5}; }));
  ok('tres miniaturas completas y una elegida', c.length === 3 && c.every(x => x.ok) && c.filter(x => x.on === 'true').length === 1 && c[2].on === 'true', JSON.stringify(c));
  for (const k of ['clasico', 'minimal', 'espacial']) { const r = await p.evaluate(async k => { const b = document.querySelector(`#customView .stv[data-vx-pick=${k}]`); b.click(); await new Promise(r => setTimeout(r, 350)); const q = document.querySelector(`#customView .stv[data-vx-pick=${k}]`); return [q === b, q.classList.contains('on'), q.getAttribute('aria-checked'), VXTheme.get(), document.querySelectorAll('#customView .stv.on').length, document.getElementById('cuStyleEx').textContent]; }, k); ok(`elegir ${k}: cambia y no parpadea`, r[0] && r[1] && r[2] === 'true' && r[3] === k && r[4] === 1, r.join(' ')); }
  /* logos */
  await p.evaluate(() => Object.defineProperty(VortexPush, 'master', {get: () => true, configurable: true})); await a.run(() => switchView('notifView')); await W(600); const g = await p.evaluate(() => { const v = document.querySelector('.nt-card-ic.vx i'), d = document.querySelector('.nt-card-ic.ds path'); return {v: /vortex-mark/.test(getComputedStyle(v).maskImage || getComputedStyle(v).webkitMaskImage), w: v.getBoundingClientRect().width, d: d.getAttribute('d').startsWith('M20.317'), dw: d.getBoundingClientRect().width}; });
  ok('Avisos: logo oficial de VORTEX y de Discord, de buen tamaño', g.v && g.d && g.w >= 40 && g.dw >= 32, JSON.stringify(g));
  ok('sin errores', !a.errs.length, a.errs.slice(0, 4).join(' | ')); await a.close(); process.exit(bad ? 1 : 0);
})().catch(e => { console.log('FALLA', e.message); process.exit(1); });
