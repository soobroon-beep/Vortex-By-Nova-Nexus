const test = require('node:test'), assert = require('node:assert');
const T = require('../ai-trade.js'); const mod = require('../nova-nexus.js'), NN = mod.compute ? mod : global.NovaNexus;
const fmt = v => String(+(+v).toFixed(2));
function mk(n, drift, seed = 5, amp = 120, iv = 36e5, t0 = 0) { let p = 60000, s = seed; const r = () => (s = s * 16807 % 2147483647) / 2147483647, out = []; for (let i = 0; i < n; i++) { const o = p, c = o + drift + Math.sin(i / 14) * amp + (r() - .5) * 160; out.push({t: t0 + i * iv, o, h: Math.max(o, c) + r() * 60, l: Math.min(o, c) - r() * 60, c, v: 100 + r() * 40}); p = c; } return out; }
const rd = (dir, tf) => ({tf, dir, cloud: dir, osc: dir, zone: '', flux: dir, struct: dir, sup: 1, res: 2});

test('lee una temporalidad: subida clara = alcista, bajada clara = bajista', () => {
  for (const [d, want] of [[120, 1], [-60, -1]]) { const cs = mk(600, d, 5, 30), r = T.readTf(cs, NN.compute(cs, {}), '4h'); assert.equal(r.dir, want); assert.equal(r.cloud, want); assert.ok(r.sup == null || r.sup <= r.px); assert.ok(r.res == null || r.res >= r.px); }
  assert.equal(T.readTf(mk(20, 1), {}, '1h'), null);
});
test('veredicto: coinciden, retroceso, contradicción y lateral', () => {
  const v = (a, b, c) => T.verdict({'1h': rd(a, '1h'), '4h': rd(b, '4h'), '1d': rd(c, '1d')});
  assert.equal(v(1, 1, 1).k, 'ok'); assert.equal(v(-1, 1, 1).k, 'pull'); assert.match(v(-1, 1, 1).t, /retroceso/); assert.equal(v(1, 1, -1).k, 'clash'); assert.equal(v(0, 0, 0).k, 'mix'); assert.equal(v(1, 0, 0).dir, 0);
  assert.equal(T.verdict({'1h': rd(1, '1h')}).k, 'na'); assert.match(T.mtfText({'1h': rd(1, '1h'), '4h': null, '1d': rd(1, '1d')}, {t: 'x'}, fmt), /4h: sin datos/);
});
test('planes: geometría correcta y el precio actual solo en L1 y S1', () => {
  let n = 0; for (let s = 1; s < 25; s++) { const cs = mk(400, 0, s * 77), px = cs.at(-1).c; for (const p of T.plans(cs)) { n++; assert.ok((p.target - p.entry) * p.side > 0 && (p.entry - p.stop) * p.side > 0, p.id); assert.ok(p.rr >= 1); if (p.now) assert.ok(Math.abs(p.entry - px) < 1); else assert.ok((px - p.entry) * p.side > 0, 'el retroceso entra mejor que el precio actual'); } } assert.ok(n > 30);
});
test('separa la clave del plan y nunca la deja a la vista, tampoco a medias', () => {
  assert.deepEqual(T.splitPlan('### Tendencia\nSube.\n\n**PLAN: L2**'), {text: '### Tendencia\nSube.', id: 'L2'});
  assert.deepEqual(T.splitPlan('Hola\nplan: esperar.'), {text: 'Hola', id: 'ESPERAR'});
  assert.equal(T.splitPlan('Sube.\nPLA').text, 'Sube.'); assert.equal(T.splitPlan('Sube.\nPLAN: ').text, 'Sube.');
  const k = T.splitPlan('Mi plan: entrar en L2 con calma y esperar confirmación de volumen.'); assert.equal(k.id, null); assert.match(k.text, /Mi plan/);
});
const B = {side: 1, entry: 100, stop: 98, target: 104, reads: {'4h': rd(1), '1d': rd(1)}, eventMs: null, liq: [], riskPct: 1, hist: {n: 9, wr: .6, pnl: 30}, base: 'BTC'};
test('revisión: verde con todo a favor y cada regla cambia el color', () => {
  assert.equal(T.check(B).lvl, 'green');
  assert.equal(T.check({...B, reads: {'4h': rd(-1), '1d': rd(1)}}).lvl, 'yellow'); assert.equal(T.check({...B, reads: {'4h': rd(-1), '1d': rd(-1)}}).lvl, 'red');
  assert.equal(T.check({...B, eventMs: 3 * 36e5, eventName: 'CPI'}).lvl, 'yellow'); assert.equal(T.check({...B, eventMs: 10 * 6e4}).lvl, 'red');
  assert.equal(T.check({...B, liq: [{p: 98.1}]}).lvl, 'yellow'); assert.equal(T.check({...B, riskPct: 3}).lvl, 'red'); assert.equal(T.check({...B, target: 101}).lvl, 'red');
  assert.equal(T.check({...B, lev: 100, liqPrice: 99}).lvl, 'red'); assert.equal(T.check({...B, hist: {n: 9, wr: .3, pnl: -5}}).lvl, 'yellow');
  const na = T.check({...B, liq: null, hist: null, eventMs: undefined}); assert.equal(na.items.filter(x => x.s === 'na').length, 3); assert.equal(na.lvl, 'green');
  assert.equal(T.check({...B, side: -1, stop: 102, target: 96, reads: {'4h': rd(-1), '1d': rd(-1)}}).lvl, 'green');
});
test('momentos parecidos: casos separados, sin usar el futuro y sin ventaja inventada en azar puro', () => {
  let sig = 0, tot = 0; for (let s = 1; s <= 24; s++) { let p = 1000, q = s * 991; const r = () => (q = q * 16807 % 2147483647) / 2147483647, cs = []; for (let i = 0; i < 2500; i++) { const o = p, c = o * (1 + (r() - .5) * .01); cs.push({t: i * 36e5, o, h: Math.max(o, c) * 1.001, l: Math.min(o, c) * .999, c, v: 1}); p = c; } const x = T.similar(cs, NN.compute(cs, {smc: false})); if (!x) continue; tot++; if (x.sig) sig++; assert.equal(x.up + x.dn, x.n); assert.ok(x.lo <= x.med && x.med <= x.hi); }
  assert.ok(tot > 15); assert.ok(sig / tot <= .25, `en azar puro casi nunca debe decir que hay ventaja (${sig}/${tot})`);
  assert.equal(T.similar(mk(300, 0), NN.compute(mk(300, 0), {})), null);
});
test('marcador: gana, pierde, espera, expira y el stop manda si toca los dos', () => {
  const e = {key: 'B', tf: '1h', side: 1, e: 100, s: 98, t: 104, at: 1000, now: true, rr: 2}, c = (t, h, l) => ({t, o: 100, h, l, c: 100});
  assert.equal(T.resolve(e, [c(0, 101, 99), c(2000, 105, 99)]).st, 'win'); assert.equal(T.resolve(e, [c(0, 200, 1), c(2000, 101, 99)]).st, 'live', 'ignora velas anteriores');
  assert.equal(T.resolve(e, [c(0, 1, 1), c(2000, 105, 97)]).st, 'loss'); assert.equal(T.resolve({...e, now: false, e: 99}, [c(0, 101, 100), c(2000, 103, 100)]).st, 'wait');
  assert.equal(T.resolve({...e, now: false, e: 99}, [c(0, 101, 100), c(1000 + 36e5 * 60, 101, 100)]).st, 'exp'); assert.equal(T.resolve(e, [c(9e9, 1, 1)]).st, 'na');
  assert.equal(T.resolve({...e, side: -1, s: 102, t: 96}, [c(0, 100, 100), c(2000, 101, 95)]).st, 'win');
  const s = T.stats([{st: 'win', rr: 2, b: 'BTC', tf: '1h', side: 1}, {st: 'loss', rr: 2, b: 'BTC', tf: '1h', side: 1}, {st: 'live', b: 'ETH', tf: '4h', side: -1}]); assert.equal(s.n, 2); assert.equal(s.r, 1); assert.equal(s.open, 1); assert.equal(s.coins.length, 1);
  assert.equal(T.fineTf(2 * 36e5, '1h'), '1m'); assert.equal(T.fineTf(30 * 864e5, '1h'), '1h'); assert.ok(T.sameIdea(e, {...e, e: 100.3})); assert.ok(!T.sameIdea(e, {...e, e: 103}));
});
test('repaso: encuentra el plan y compara la salida', () => {
  const tr = {sym: 'BTC', side: 'long', ts: 5e6, exit: 102}, p = {b: 'BTC', side: 1, e: 100, s: 98, t: 106, at: 1e6, src: 'ia'};
  assert.equal(T.matchPlan(tr, [p, {...p, src: 'caja'}]).src, 'caja'); assert.equal(T.matchPlan(tr, [{...p, at: 9e6}, {...p, side: -1}, {...p, b: 'ETH'}]), null);
  const a = T.review(tr, p, [{t: 6e6, h: 107, l: 101}], fmt); assert.equal(a.k, 'early'); assert.match(a.later, /llegó al objetivo/); assert.match(T.review(tr, p, [{t: 6e6, h: 103, l: 97}], fmt).later, /te ayudó/);
  assert.equal(T.review({...tr, exit: 98}, p, [], fmt).k, 'sl'); assert.equal(T.review({...tr, exit: 95}, p, [], fmt).k, 'over'); assert.equal(T.review({...tr, exit: 106}, p, [], fmt).k, 'tp'); assert.equal(T.review({...tr, exit: NaN}, p, [], fmt), null);
});
