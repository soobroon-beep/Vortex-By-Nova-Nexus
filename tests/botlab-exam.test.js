const test = require('node:test'), assert = require('node:assert/strict'), X = require('../botlab-exam.js'), G = require('../botlab-guard.js'), P = require('../botlab-paper.js'), B = require('../botlab-engine.js');
const DAY = 864e5, T0 = Date.UTC(2026, 0, 1), now = T0 + 60 * DAY;
let sd = 1; const rnd = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
const mk = (n, f) => Array.from({length: n}, (_, i) => { const t = T0 + i * 60 * DAY / n + 36e5, net = f(i), e = 100, q = 10; return {side: i % 2 ? 'long' : 'short', sym: i % 3 ? 'BTCUSDT' : 'ETHUSDT', entryT: t, exitT: t + 72e5, entry: e, exit: e + 1, qty: q, net, fees: .5, rp: 100.01}; });
const O = (ledger, x) => Object.assign({ledger, capital: 1000, startT: T0, now, slipPct: .03, ivMs: 36e5}, x);
test('examen: pasa solo con los diez requisitos', () => {
  const good = mk(150, () => rnd() < .6 ? 6 : -4), e = X.exam(O(good)); assert.equal(e.total, 10); assert.equal(e.level, 'listo', JSON.stringify(e.items.filter(x => !x.ok))); assert.equal(X.advice(O(good)).k, 'listo');
  const fail = (o, k) => { const r = X.exam(o); assert.equal(r.ready, false); assert.notEqual(r.items.find(x => x.k === k).ok, true, k); };
  fail(O(good.slice(0, 80)), 'n'); fail(O(good, {now: T0 + 10 * DAY}), 'days'); fail(O(good, {verified: false}), 'book'); fail(O(good, {gaps: 1}), 'book'); fail(O(good, {maxDDPct: 40}), 'dd');
  fail(O(good.map(t => Object.assign({}, t, {rp: undefined}))), 'real'); // sin precios medidos no pasa
  fail(O(good.map(t => Object.assign({}, t, {rp: t.side === 'long' ? 101 : 99}))), 'real'); // con el precio que de verdad había, pierde
  fail(O(mk(150, i => i === 70 ? 900 : -2)), 'few'); // todo vino de una sola operación
  fail(O(mk(150, () => rnd() < .5 ? 5 : -4.9)), 'luck');
});
test('precio real: comprar más caro y vender más barato resta exactamente la diferencia', () => {
  assert.ok(Math.abs(X.realNet({side: 'long', entry: 100, exit: 110, qty: 2, net: 20, rp: 101, xp: 109}) - 16) < 1e-9);
  assert.ok(Math.abs(X.realNet({side: 'short', entry: 100, exit: 90, qty: 2, net: 20, rp: 99}) - 18) < 1e-9);
});
test('recomendaciones: esperar, cambiar, eliminar y qué quitar', () => {
  assert.equal(X.advice(O(mk(10, () => -5))).k, 'esperar'); assert.equal(X.advice(O(mk(120, () => rnd() < .3 ? 4 : -4))).k, 'eliminar');
  assert.equal(X.advice(O([], {open: false})).k, 'cambiar'); assert.equal(X.advice(O([], {open: true})).k, 'esperar'); assert.equal(X.advice(O([], {ivMs: 7 * DAY})).k, 'esperar'); // en velas semanales, 60 días no son nada
  const a = X.advice(O(mk(150, i => i % 3 ? (rnd() < .65 ? 6 : -4) : -3))); assert.equal(a.k, 'seguir'); assert.ok(a.tips.some(t => /Quítale ETH/.test(t)), a.tips.join());
});
test('puro azar: casi nunca pasa el examen ni recibe «eliminar»', () => { let ok = 0, del = 0; for (let k = 0; k < 60; k++) { const L = mk(120, () => rnd() < .5 ? 5 : -5); if (X.exam(O(L)).ready) ok++; if (X.advice(O(L)).k === 'eliminar') del++; } assert.ok(ok <= 3, 'pasaron ' + ok); assert.ok(del <= 9, 'eliminar ' + del); });
test('mejora: se confirma solo si gana en las mismas velas; si no lo demuestra, regresa', () => {
  const A = {capital: 1000, ledger: mk(60, () => rnd() < .65 ? 6 : -4)}, C = {capital: 1000, ledger: mk(60, () => rnd() < .4 ? 5 : -5)}, bot = {mainV: 2, versions: [{v: 1}, {v: 2, probation: {since: now - 10 * DAY, prevV: 1}}], paper: []}, ev = (p, t) => G.evaluate(bot, t || now, null, p);
  assert.equal(ev(X.versus(A, C)).action, 'confirm'); assert.equal(ev(X.versus(C, A)).action, 'rollback'); const same = X.versus(A, A); assert.equal(same.diff, 0); assert.equal(ev(same).action, 'wait');
  const r = ev(same, now + 25 * DAY); assert.equal(r.action, 'rollback'); assert.equal(r.unproven, true); assert.equal(ev({nNew: 3, nOld: 3, retNew: 9, retOld: 1, diff: 8, p: 1}).action, 'wait');
});
test('el precio real se anota sin alterar el libro ni su verificación', () => {
  const s = P.newSession({id: 'a', v: 1, spec: Object.assign(B.defaultSpec(), {interval: '1h'}), capital: 1000, startT: T0}); s.open = {side: 'long', entryT: T0, entry: 100, qty: 1, unreal: 1}; s.last = {t: T0, c: 101};
  P.stamp(s, 0, null, () => ({a: 100.2, b: 100.1}), T0 + 3e5); assert.equal(s.open.rp, 100.2); P.closeOpen(s, T0 + 6e5, 'Bot en pausa'); assert.equal(s.ledger[0].rp, 100.2); assert.ok(P.verify(s));
  const o = P.newSession({id: 'b', v: 1, spec: B.defaultSpec(), capital: 1000, startT: T0}); o.open = {side: 'long', entryT: T0, entry: 100, qty: 1}; P.stamp(o, 0, null, () => ({a: 1, b: 1}), T0 + 9 * 36e5); assert.equal(o.open.rp, undefined, 'una puesta al día no se mide');
});
