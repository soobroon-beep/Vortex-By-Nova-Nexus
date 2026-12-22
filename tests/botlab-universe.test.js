'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const B = require('../botlab-engine.js'), P = require('../botlab-paper.js'), U = require('../botlab-universe.js'), O = require('../botlab-optimizer.js'), CPT = require('../botlab-compact.js'); require('../nova-nexus.js'); const NN = globalThis.NovaNexus;
const IV = 9e5, T0 = Math.floor(Date.UTC(2026, 0, 1) / IV) * IV;
function walk(n, seed) { let s = seed, x = 100, v = 0; const r = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648; return Array.from({length: n}, (_, i) => { const o = x; v = v * .96 + (r() - .5) * .25; x = Math.max(5, x + v + (r() - .5) * 1.1); return {t: T0 + i * IV, o, c: x, h: Math.max(o, x) + r() * .6, l: Math.min(o, x) - r() * .6, v: 500 + r() * 900}; }); }
const SY = ['AAAUSDT', 'BBBUSDT', 'CCCUSDT'], N = 2000, DATA = Object.fromEntries(SY.map((s, i) => [s, walk(N, 11 + i * 7)]));
const getC = now => async (sym, iv, n) => DATA[sym].filter(c => c.t + IV <= now).slice(-n);
const spec0 = () => B.normalizeSpec(Object.assign(B.PRESETS.nova15m(), {universe: 3})), bot = {id: 'b1', name: 'Nova 15 minutos', mainV: 1, uni: true}, close = i => T0 + (i + 1) * IV;
async function run(from, to, late = 2 * 6e4, step = 1, top = () => SY) { let D = null; const op = [], cl = []; for (let i = from; i <= to; i += step) { const now = close(i) + late, r = await U.round(D, bot, spec0(), top(i), true, getC(now), {nova: NN}, now); D = JSON.parse(JSON.stringify(r.doc)); op.push(...r.opened.map(t => Object.assign({i}, t))); cl.push(...r.closed); } return {D, op, cl}; }

test('los tres bots: temporalidad, señales del indicador, TP escalonado y solo el stop se puede aprender', () => {
  for (const [k, n, iv] of [['nova15m', 'Nova 15 minutos', '15m'], ['nova1h', 'Nova 1 hora', '1h'], ['nova4h', 'Nova 4 horas', '4h']]) { const s = B.normalizeSpec(B.PRESETS[k]()); assert.equal(s.name, n); assert.equal(s.interval, iv); assert.deepEqual(B.validateSpec(s).errors, []); assert.deepEqual(s.risk.ladder, [1.5, 2.5, 4]); assert.equal(s.risk.sl.v, 1); if (O.space) assert.deepEqual(O.space(s).map(d => d.path), ['risk.sl.v']); }
});
test('entra en CADA señal del indicador, al cierre exacto de esa vela y con su mismo SL y TP3; nunca donde no hay señal', async () => {
  const {D, op} = await run(1000, 1700); let seen = 0, held = 0;
  for (const sym of SY) {
    const mine = op.filter(o => o.sym === sym), by = new Map(mine.map(o => [o.entryT, o])), all = mine.map(o => ({a: o.entryT, b: null}));
    const led = D.s.find(s => s.sym === sym).ledger, spans = led.concat(D.s.find(s => s.sym === sym).open || []);
    for (let i = 1000; i <= 1700; i++) {
      const C = DATA[sym].slice(Math.max(0, i + 1 - 1000), i + 1), r = NN.compute(C, {}), sg = r.bySignal[C.length - 1], o = by.get(close(i));
      if (!sg) { assert.ok(!o, `${sym} entró sin señal en ${i}`); continue; } seen++;
      const side = sg.side === 'buy' ? 'long' : 'short';
      if (!o) { held++; const p = spans.find(t => t.side === side && t.entryT <= DATA[sym][i].t && (t.exitT == null || t.exitT > DATA[sym][i].t)); assert.ok(p, `${sym} se saltó la señal ${i}`); continue; } // única razón válida: ya estaba dentro en el mismo sentido
      assert.equal(o.side, side); assert.ok(Math.abs(o.entry / C[C.length - 1].c - 1) < .00031); assert.ok(Math.abs(o.sl - sg.sl) < 1e-6 * o.sl); assert.ok(Math.abs(o.tp - sg.tp3) < 1e-6 * o.tp);
    }
    void all; assert.ok(P.verify(D.s.find(s => s.sym === sym)));
  }
  assert.ok(seen > 20, 'señales ' + seen); assert.ok(seen - held > 15);
});
test('stop escalonado: TP1 → entrada, TP2 → TP1, cierre en TP3', () => {
  const flat = Array.from({length: 300}, (_, i) => ({t: T0 + i * IV, o: 100, h: 100.5, l: 99.5, c: 100, v: 1})), sp = B.normalizeSpec(Object.assign(B.PRESETS.nova15m(), {universe: undefined, sides: 'long', entry: {long: [{a: {k: 'user', sid: 'x', src: 'y'}, op: 'is'}], short: []}}));
  const go = path => { const C = flat.map(c => Object.assign({}, c)), sig = C.map((_, i) => i === 250 ? 1 : 0); path.forEach(([h, l, c], k) => Object.assign(C[251 + k], {o: k ? path[k - 1][2] : 100, h, l, c})); return B.backtest(C, sp, {user: {'x|y': sig}}).trades[0]; }; // ATR = 1 → TP 101.5 / 102.5 / 104, SL 99
  let t = go([[100.6, 98.9, 99]]); assert.equal(t.why, 'Stop loss');
  t = go([[101.6, 100.2, 101], [101, 99.9, 100]]); assert.match(t.why, /Stop en la entrada/); assert.ok(Math.abs(t.exit - 100) < .1);
  t = go([[102.6, 100.2, 102], [102, 101.4, 101.4]]); assert.match(t.why, /Stop en TP1/); assert.ok(Math.abs(t.exit - 101.5) < .1);
  t = go([[104.2, 100.2, 104]]); assert.equal(t.why, 'Take profit 3'); assert.ok(Math.abs(t.exit - 104) < .1);
});
test('una moneda que sale del Screener no abre más; al volver no opera lo que pasó mientras estuvo fuera', async () => {
  const {op} = await run(1000, 1600, 12e4, 1, i => i > 1200 && i < 1450 ? SY.slice(0, 2) : SY), out = op.filter(o => o.sym === SY[2] && o.entryT > close(1200) && o.entryT < close(1450));
  assert.equal(out.length, 0); assert.ok(op.some(o => o.sym === SY[2] && o.entryT >= close(1450)));
});
test('apagarlo cierra lo abierto; encenderlo sigue con su historial', async () => {
  const {D} = await run(1000, 1300), now = close(1301) + 12e4, off = await U.round(D, bot, spec0(), [], false, getC(now), {nova: NN}, now), n = off.doc.s.reduce((a, s) => a + s.ledger.length, 0);
  assert.ok(off.doc.s.every(s => !s.open)); const n2 = close(1400) + 12e4, on = await U.round(off.doc, bot, spec0(), SY, true, getC(n2), {nova: NN}, n2); assert.ok(on.doc.s.reduce((a, s) => a + s.ledger.length, 0) >= n); assert.ok(on.opened.every(o => o.entryT >= close(1399)));
});
test('el libro largo se resume sin perder totales ni romper los hashes, y la app lo puede dibujar', async () => {
  const {D} = await run(1000, 1900), tot = l => l.reduce((a, s) => a + s.ledger.length + (s.old ? s.old.n : 0), 0), net = l => l.reduce((a, s) => a + s.ledger.reduce((x, t) => x + t.net, 0) + (s.old ? s.old.net : 0), 0), a = tot(D.s), b = net(D.s);
  U.fold(D.s, 25); assert.equal(tot(D.s), a); assert.ok(Math.abs(net(D.s) - b) < 1e-6); assert.ok(D.s.reduce((x, s) => x + s.ledger.length, 0) < a); assert.ok(D.s.every(P.verify));
  for (const s of D.s) assert.ok(Math.abs(s.cash - s.capital - net([s])) < 1e-6);
  const h = U.hydrate(D, spec0()); assert.equal(h.length, 3); assert.ok(h.every(x => x.status === 'running' && x.curve.length && Number.isFinite(P.stats(x).equity)));
  assert.deepEqual(JSON.parse(CPT.pack({bots: [{id: 'b', uni: true, paper: h, versions: [], runs: []}]})).bots[0].paper, []); // no llena el documento de tus bots
});

test('aprender: elige stop y TP por moneda, con poca historia sigue al grupo', () => {
  const mk = f => U.CFG.map((c, i) => f(c, i)), T = {AAA: mk(c => ({n: 5000, z: c.sl === 3 && c.tp[0] === 2 ? 900 : -500, w: 1000})), BBB: mk(c => ({n: 5000, z: c.sl === 2 && c.tp[0] === 3 ? 900 : -500, w: 1000})), CCC: mk((c, i) => ({n: 4, z: i === 0 ? 3 : -1, w: 1}))};
  const L = U.choose(T, 5); assert.deepEqual([L.by.AAA.sl, L.by.AAA.tp[0]], [3, 2]); assert.deepEqual([L.by.BBB.sl, L.by.BBB.tp[0]], [2, 3]); assert.equal(L.by.CCC.sl, L.pool.sl); assert.ok(L.by.AAA.h > 0);
});
test('la simulación del estudio toma las mismas operaciones que el bot en vivo, también con stop y TP aprendidos', async () => {
  const cf = {sl: 2, tp: [2, 3.5, 5.5], n: 50, h: 1, a: 1}, L = {at: 7, by: Object.fromEntries(SY.map(s => [s, cf])), pool: cf}; let D = null;
  for (let i = 1000; i <= 1800; i++) { const now = close(i) + 12e4, r = await U.round(D, bot, spec0(), SY, true, async (s, iv, n) => DATA[s].filter(c => c.t + IV <= now).slice(-n), {nova: NN, learn: L}, now); D = JSON.parse(JSON.stringify(r.doc)); }
  let same = 0, tot = 0; for (const sym of SY) { const C = DATA[sym].slice(0, 1801), sg = NN.compute(C, {}).signals.filter(s => s.i >= 1000), R = U.simulate(C, sg, cf, IV, spec0().costs, 500), led = D.s.find(s => s.sym === sym).ledger; tot += led.length; for (const t of led) { const x = R.find(y => y.a === t.entryT); if (x && Math.abs(x.r - t.r) < .002) same++; } }
  assert.ok(tot > 15 && same === tot, `${same}/${tot}`); assert.ok(D.notes.some(n => n.k === 'ajuste'));
});
test('3 pérdidas seguidas + mal historial → observación con nota; con buen historial sigue; vuelve cuando mejora', async () => {
  const run2 = async h => { const l = {sl: 1, tp: [1.5, 2.5, 4], n: 50, h, a: h}, L = {at: 7, by: Object.fromEntries(SY.map(s => [s, l])), pool: l}; let D = null; const op = [], offAt = {}; for (let i = 1000; i <= 1950; i++) { const now = close(i) + 12e4, wasOff = new Set(D ? D.s.filter(s => s.off).map(s => s.sym) : []), r = await U.round(D, bot, spec0(), SY, true, getC(now), {nova: NN, learn: L}, now); for (const o of r.opened) assert.ok(!wasOff.has(o.sym) || r.doc.notes.some(n => n.k === 'vuelve' && n.sym === o.sym && n.t === now), 'abrió en observación'); D = JSON.parse(JSON.stringify(r.doc)); op.push(...r.opened); } return {D, op, offAt}; };
  const bad = await run2(-.2), good = await run2(.2), k = (D, x) => D.notes.filter(n => n.k === x).length;
  assert.ok(k(bad.D, 'pausa') >= 1); assert.match(bad.D.notes.find(n => n.k === 'pausa').text, /Dejo de operar \w+: perdió 3 seguidas/); assert.ok(k(bad.D, 'vuelve') >= 1, 'nunca volvió'); assert.equal(k(good.D, 'pausa'), 0); assert.ok(k(good.D, 'racha') >= 1); assert.ok(bad.op.length < good.op.length);
  for (const s of bad.D.s) { assert.ok(P.verify(s)); assert.ok(Math.abs(s.cash - s.capital - s.ledger.reduce((a, t) => a + t.net, 0)) < 1e-6); }
});
