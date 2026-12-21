// HalfTrend (gratuito): mismo cálculo que una versión independiente en JS, sin repintar y sin marcar la vela abierta
const {test} = require('node:test'), assert = require('node:assert/strict'), P = require('../pine.js');
global.self = global; require('../free-ind.js'); const code = global.CCTFree.find(f => f.id === 'halftrend').code;
const H = 36e5, T0 = Date.UTC(2024, 0, 1), cs = []; { let s = 7, p = 100; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 1500; i++) { const o = p, c = o + (rnd() - .5) * 2 + Math.sin(i / 40) * .15; cs.push({t: T0 + i * H, o, c, h: Math.max(o, c) + rnd() * .6, l: Math.min(o, c) - rnd() * .6, v: 100}); p = c; } }
const run = (c, inputs, sec) => { const r = P.run(code, c, {interval: '1h', symbol: 'BTCUSDT', inputs, sec}); assert.ok(r.ok, r.error && r.error.msg); assert.equal(r.warnings.length, 0); return r; };
const inp = title => run(cs.slice(0, 5)).inputs.find(i => i.title === title).key, bars = (r, k) => r.shapes.find(s => s.title === k).pts.map(p => p[0]);
function ref(c, A = 2, N = 100) { // amplitud 2
  let tr = 0, nx = 0, ml = c[0].l, mh = c[0].h, up = 0, dn = 0, atr = 0, sum = 0; const out = [];
  c.forEach((b, i) => { const p = c[i - 1] || b, w = c.slice(Math.max(0, i - A + 1), i + 1), tR = Math.max(b.h - b.l, Math.abs(b.h - p.c), Math.abs(b.l - p.c)), hi = Math.max(...w.map(x => x.h)), lo = Math.min(...w.map(x => x.l)), hm = w.length < A ? NaN : w.reduce((a, x) => a + x.h, 0) / A, lm = w.length < A ? NaN : w.reduce((a, x) => a + x.l, 0) / A, was = tr;
    if (i < N) { sum += tR; atr = sum / (i + 1); } else atr = (atr * (N - 1) + tR) / N;
    if (nx === 1) { ml = Math.max(lo, ml); if (hm < ml && b.c < p.l) { tr = 1; nx = 0; mh = hi; } } else { mh = Math.min(hi, mh); if (lm > mh && b.c > p.h) { tr = 0; nx = 1; ml = lo; } }
    const u = up, d = dn; if (tr === 0) up = was !== 0 ? d : i ? Math.max(ml, u) : ml; else dn = was !== 1 ? u : Math.min(mh, d);
    out.push({tr, line: tr ? dn : up, a: atr / 2, flip: i > 0 && tr !== was}); }); return out;
}
test('línea, canal y señales iguales a la referencia', () => {
  const r = run(cs), R = ref(cs); for (let i = 100; i < cs.length; i++) { const x = R[i], v = r.plots[x.tr].values[i]; assert.ok(Math.abs(v - x.line) < 1e-9, 'línea ' + i); assert.equal(r.plots[1 - x.tr].values[i], null); assert.ok(Math.abs(r.plots[2].values[i] - x.line - 2 * x.a) < 1e-9); assert.ok(Math.abs(r.plots[3].values[i] - x.line + 2 * x.a) < 1e-9); }
  for (const [k, d] of [['Compra', 0], ['Venta', 1]]) { const e = R.map((x, i) => x.flip && x.tr === d ? i : -1).filter(i => i >= 0); assert.ok(e.length > 5); assert.deepEqual(bars(r, k), e); }
});
test('las señales no cambian al llegar velas nuevas ni al suavizar la línea', () => {
  const a = run(cs), b = run(cs.slice(0, 900)); for (const k of ['Compra', 'Venta']) assert.deepEqual(bars(b, k), bars(a, k).filter(i => i < 900));
  const s = run(cs, {[inp('Suavidad de la línea')]: 12}); assert.deepEqual(bars(s, 'Compra'), bars(a, 'Compra')); assert.notDeepEqual(s.plots[0].values, a.plots[0].values);
});
test('temporalidad mayor: solo velas cerradas, no se repinta', () => {
  const d = []; for (const x of cs) { const k = Math.floor(x.t / (4 * H)) * 4 * H, q = d[d.length - 1]; if (q && q.t === k) { q.h = Math.max(q.h, x.h); q.l = Math.min(q.l, x.l); q.c = x.c; } else d.push(Object.assign({}, x, {t: k})); }
  const go = n => run(cs.slice(0, n), {[inp('Temporalidad')]: '4 horas'}, {'BTCUSDT|4h': d.filter(x => x.t <= cs[n - 1].t)}), a = go(1500), b = go(1001);
  assert.ok(bars(a, 'Compra').length > 2 && bars(a, 'Compra').length < bars(run(cs), 'Compra').length); for (let k = 0; k < 4; k++) assert.deepEqual(b.plots[k].values, a.plots[k].values.slice(0, 1001));
});
test('vela abierta: espera al cierre (y si se apaga, avisa antes)', () => {
  const k = bars(run(cs), 'Compra').at(-1), off = Date.now() - 6e5 - cs[k].t, live = cs.slice(0, k + 1).map(x => Object.assign({}, x, {t: x.t + off}));
  assert.ok(!bars(run(live), 'Compra').includes(k)); assert.ok(bars(run(live, {[inp('Solo con la vela cerrada')]: false}), 'Compra').includes(k));
});
