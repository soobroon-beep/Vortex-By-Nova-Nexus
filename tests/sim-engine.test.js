'use strict';
// Gravedad Cero (simulador de trading): órdenes, salidas, costos, liquidación, velas, mezcla de dos aparatos
const test = require('node:test'), assert = require('node:assert'), E = require('../sim-engine.js');
const T = Date.UTC(2026, 0, 5, 1), near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) <= e, `${a} ≈ ${b}`);
const free = {mk: 0, tk: 0, slip: 0, fund: 0}, A = (c, start = 10000) => E.newAcct('t', start, Object.assign({}, free, c), 'x');
const go = (a, o, px = 100, t = T) => { const r = E.place(a, Object.assign({sym: 'BTCUSDT', side: 1, type: 'market', qty: 10, lev: 5}, o), px, t); assert.ok(r.ok, r.error); return r; };

test('mercado: entra, gana y cierra con el saldo exacto', () => {
  const a = A(); go(a, {}); assert.equal(a.pos.length, 1); near(E.avail(a), 9800); near(E.equity(a, () => 110), 10100);
  const ev = E.closePos(a, a.pos[0].id, 110, 1, T + 1000); near(E.bal(a), 10100); assert.equal(a.pos.length, 0); assert.equal(ev[0].k, 'close'); near(a.hist[0].net, 100);
});
test('cobra comisión y deslizamiento al entrar y al salir', () => {
  const a = A({tk: .05, slip: .02}); go(a, {}); const p = a.pos[0]; near(p.entry, 100.02); const f1 = 10 * 100.02 * .0005; near(E.bal(a), 10000 - f1);
  E.closePos(a, p.id, 100, 1, T + 1); const x = 99.98, net = (x - 100.02) * 10 - f1 - 10 * x * .0005; near(E.bal(a), 10000 + net); near(a.hist[0].net, net);
});
test('límite espera el precio; límite del otro lado entra al momento', () => {
  const a = A(); go(a, {type: 'limit', price: 95}); assert.equal(a.pos.length, 0); assert.equal(a.ord.length, 1); near(E.avail(a), 10000 - 190);
  E.tick(a, 'BTCUSDT', 100, 96, T + 1); assert.equal(a.pos.length, 0); const ev = E.tick(a, 'BTCUSDT', 96, 94, T + 2); assert.equal(a.pos.length, 1); near(a.pos[0].entry, 95); assert.ok(ev.some(e => e.k === 'filled'));
  const b = A(); go(b, {type: 'limit', price: 105}); assert.equal(b.pos.length, 1); near(b.pos[0].entry, 100);
});
test('stop, stop límite y vencimiento', () => {
  const a = A(); assert.match(E.place(a, {sym: 'B', side: 1, type: 'stop', price: 90, qty: 1}, 100, T).error, /arriba/); go(a, {type: 'stop', price: 105}); E.tick(a, 'BTCUSDT', 100, 106, T + 1); near(a.pos[0].entry, 105);
  const b = A(); go(b, {type: 'slim', price: 105, lim: 104}); const ev = E.tick(b, 'BTCUSDT', 100, 106, T + 1); assert.ok(ev.some(e => e.k === 'trig')); assert.equal(b.pos.length, 0); assert.equal(b.ord[0].type, 'limit'); E.tick(b, 'BTCUSDT', 106, 103, T + 2); near(b.pos[0].entry, 104);
  const c = A(); go(c, {type: 'limit', price: 90, exp: T + 1000}); E.tick(c, 'BTCUSDT', 100, 80, T + 2000); assert.equal(c.ord.length, 0); assert.equal(c.pos.length, 0);
});
test('salida escalonada: TP1 parcial, stop a la entrada y TP2 cierra lo que queda', () => {
  const a = A(); go(a, {sl: 95, tp: [{p: 105, f: .5}, {p: 110, f: .5}], be: true}); let ev = E.tick(a, 'BTCUSDT', 100, 106, T + 1); assert.deepEqual(ev.map(e => e.k), ['part', 'be']); near(a.pos[0].qty, 5); near(a.pos[0].sl, 100);
  ev = E.tick(a, 'BTCUSDT', 106, 111, T + 2); assert.equal(ev[0].k, 'close'); near(E.bal(a), 10075); assert.equal(a.hist[0].ex.length, 2); near(a.hist[0].r, 75 / 50, .001);
  const b = A(); go(b, {sl: 95, tp: [{p: 105, f: .5}, {p: 110, f: .5}], be: true}); E.tick(b, 'BTCUSDT', 100, 106, T + 1); E.tick(b, 'BTCUSDT', 106, 90, T + 2); near(E.bal(b), 10025); assert.equal(b.hist[0].why, 'Stop en la entrada');
});
test('stop dinámico sigue al precio y nunca retrocede', () => {
  const a = A(); go(a, {tr: {d: 2}}); E.tick(a, 'BTCUSDT', 100, 110, T + 1); near(E.stopOf(a.pos[0]), 107.8); E.tick(a, 'BTCUSDT', 110, 108, T + 2); near(E.stopOf(a.pos[0]), 107.8); const ev = E.tick(a, 'BTCUSDT', 108, 107, T + 3); assert.equal(ev[0].why, 'Stop dinámico'); near(E.bal(a), 10078);
  const s = A(); go(s, {side: -1, tr: {d: 2}}); E.tick(s, 'BTCUSDT', 100, 90, T + 1); E.tick(s, 'BTCUSDT', 90, 95, T + 2); near(E.bal(s), 10082);
});
test('liquidación: se pierde el margen y nada más; el stop más cercano va primero', () => {
  const a = A(); go(a, {lev: 10}); near(a.pos[0].liq, 90.5); const ev = E.tick(a, 'BTCUSDT', 100, 50, T + 1); assert.equal(ev[0].k, 'liq'); near(E.bal(a), 9905); assert.ok(E.bal(a) >= 9900);
  const b = A(); go(b, {lev: 10, sl: 95}); E.tick(b, 'BTCUSDT', 100, 50, T + 1); near(E.bal(b), 9950); assert.match(E.place(A(), {sym: 'B', side: 1, type: 'market', qty: 1, lev: 50, sl: 90}, 100, T).error, /liquidan/);
  const g = A(); go(g, {lev: 10, sl: 95}); E.bar(g, 'BTCUSDT', {t: T + 6e4, o: 70, h: 72, l: 60, c: 65}, 100); near(E.bal(g), 9900, .001); // hueco: abre muy por debajo, se pierde solo el margen
});
test('vela que toca stop y objetivo: cuenta el stop, en long y en short', () => {
  for (const side of [1, -1]) { const a = A(); go(a, {side, sl: 100 - 5 * side, tp: [{p: 100 + 5 * side, f: 1}]}); E.bar(a, 'BTCUSDT', {t: T + 6e4, o: 100, h: 106, l: 94, c: 100 + 3 * side}, 100); assert.equal(a.hist[0].why, 'Stop loss'); near(E.bal(a), 9950); }
  const f = A(); go(f, {sl: 95, tp: [{p: 105, f: 1}]}); f.pos[0].bar = 1; const ev = []; E.seg(f, 'BTCUSDT', 100, 106, {t: T + 5, bar: 2, full: {l: 94, h: 106}}, ev); assert.equal(ev[0].why, 'Stop loss'); assert.equal(ev[0].same, 1); // repetición
});
test('orden que entra dentro de una vela: su stop cuenta, su objetivo solo si el cierre lo confirma', () => {
  const a = A(); go(a, {type: 'limit', price: 97, sl: 95, tp: [{p: 103, f: 1}]}); E.bar(a, 'BTCUSDT', {t: T + 6e4, o: 100, h: 104, l: 96, c: 101}, 100); assert.equal(a.pos.length, 1);
  const b = A(); go(b, {type: 'limit', price: 97, sl: 95, tp: [{p: 103, f: 1}]}); E.bar(b, 'BTCUSDT', {t: T + 6e4, o: 100, h: 104, l: 94, c: 101}, 100); assert.equal(b.hist[0].why, 'Stop loss');
});
test('modo neto: suma promedia, contraria reduce y voltea, reversa y solo reducir', () => {
  const a = A(); go(a, {}); go(a, {}, 110); near(a.pos[0].entry, 105); near(a.pos[0].qty, 20); go(a, {side: -1, qty: 5}, 115); near(a.pos[0].qty, 15); go(a, {side: -1, qty: 25}, 115); assert.equal(a.pos[0].side, -1); near(a.pos[0].qty, 10); near(E.bal(a), 10200); assert.equal(a.hist.length, 1);
  const r = E.reverse(a, a.pos[0].id, 115, T + 9); assert.ok(r.ok); assert.equal(a.pos[0].side, 1); near(a.pos[0].qty, 10); go(a, {side: -1, qty: 50, ro: true}, 115); assert.equal(a.pos.length, 0); assert.match(E.place(a, {sym: 'BTCUSDT', side: -1, type: 'market', qty: 1, ro: true}, 100, T).error, /reducir/);
});
test('no deja operar más de lo que hay, ni niveles del lado equivocado', () => {
  const a = A(); assert.match(E.place(a, {sym: 'B', side: 1, type: 'market', qty: 1000, lev: 5}, 100, T).error, /No alcanza/); assert.match(E.place(a, {sym: 'B', side: 1, type: 'market', qty: 1, sl: 101}, 100, T).error, /abajo/); assert.match(E.place(a, {sym: 'B', side: -1, type: 'market', qty: 1, tp: [{p: 101, f: 1}]}, 100, T).error, /abajo/); assert.match(E.place(a, {sym: 'B', side: 1, type: 'market', qty: 0}, 100, T).error, /cuánto/);
  const b = A({tk: .05, slip: .05}), q = E.sizeOf(b, 'pct', 100, 100, 5); assert.ok(E.place(b, {sym: 'B', side: 1, type: 'market', qty: q, lev: 5}, 100, T).ok); assert.ok(E.avail(b) >= 0 && E.avail(b) < 1);
});
test('tamaño por riesgo: si toca el stop se pierde justo ese %, con comisiones incluidas', () => {
  for (const side of [1, -1]) { const a = A({tk: .05, slip: .02}), sl = 100 - 4 * side, q = E.sizeOf(a, 'risk', 1, 100, 5, sl); go(a, {side, qty: q, sl}); E.tick(a, 'BTCUSDT', 100, 100 - 6 * side, T + 1); near(E.bal(a), 9900, .1); }
});
test('financiación cada 8 h: el long paga, el short cobra, y no se cobra dos veces', () => {
  const a = A({fund: .01}), t0 = Date.UTC(2026, 0, 5, 1); go(a, {}, 100, t0); E.tick(a, 'BTCUSDT', 100, 100, t0 + 6 * 36e5); near(E.bal(a), 10000); E.tick(a, 'BTCUSDT', 100, 100, t0 + 16 * 36e5); near(E.bal(a), 9999.8); E.tick(a, 'BTCUSDT', 100, 100, t0 + 16.5 * 36e5); near(E.bal(a), 9999.8);
  const s = A({fund: .01}); go(s, {side: -1}, 100, t0); E.tick(s, 'BTCUSDT', 100, 100, t0 + 8 * 36e5); near(E.bal(s), 10000.1);
});
test('editar: mover la orden mueve sus salidas; el stop no puede cruzar el precio', () => {
  const a = A(), o = go(a, {type: 'limit', price: 95, sl: 90, tp: [{p: 105, f: 1}]}).ord; assert.ok(E.edit(a, o.id, {price: 94}, 100).ok); near(a.ord[0].sl, 89); near(a.ord[0].tp[0].p, 104); assert.match(E.edit(a, o.id, {price: 101}, 100).error, /abajo/); assert.ok(E.cancel(a, o.id));
  go(a, {}); const id = a.pos[0].id; assert.match(E.edit(a, id, {sl: 101}, 100).error, /abajo/); assert.ok(E.edit(a, id, {sl: 104}, 110).ok); E.tick(a, 'BTCUSDT', 110, 103, T + 2); near(E.bal(a), 10040); assert.match(E.setLev(a, id, 3, 100).error, /ya no existe/);
});
test('resultados y disciplina', () => {
  const a = A(); for (const [px, sl] of [[110, 95], [94, 95], [105, null]]) { go(a, sl ? {sl} : {}); if (px < 100) E.tick(a, 'BTCUSDT', 100, px, T + 1); else E.closePos(a, a.pos[0].id, px, 1, T + 1); }
  const s = E.stats(a); assert.equal(s.n, 3); assert.equal(s.w, 2); near(s.net, 100); near(s.pf, 3); near(s.dd, 50); near(s.curve.at(-1)[1], 10100); assert.ok(s.disc > 60 && s.disc < 90); assert.match(E.csv(a), /Take|Cierre manual/);
});
test('dos aparatos: la misma salida no se cuenta dos veces y nada se pierde', () => {
  const S = E.fresh(), a = S.acc[0]; Object.assign(a.cfg, free); go(a, {sl: 95}); go(a, {sym: 'ETHUSDT'}); const L = E.parse(JSON.stringify(S)), R = E.parse(JSON.stringify(S));
  E.tick(L.acc[0], 'BTCUSDT', 100, 94, T + 5000); E.tick(R.acc[0], 'BTCUSDT', 100, 94, T + 5600); go(R.acc[0], {sym: 'SOLUSDT'}, 100, T + 6000); E.closePos(L.acc[0], L.acc[0].pos[0].id, 120, 1, T + 7000);
  for (const M of [E.merge(L, R), E.merge(R, L)]) { const m = M.acc[0]; near(E.bal(m), 10000 - 50 + 200); assert.deepEqual(m.pos.map(p => p.sym), ['SOLUSDT']); assert.equal(m.hist.length, 2); }
  const M = E.merge(L, R); assert.equal(JSON.stringify(E.merge(M, M)), JSON.stringify(M)); const Z = E.parse(JSON.stringify(R)); Z.acc[0] = Object.assign(E.newAcct('Principal', 5000, null, 'a1'), {gen: 1}); near(E.bal(E.merge(L, Z).acc[0]), 5000); // reiniciar manda
});
test('el saldo no cambia al recortar movimientos viejos, y lo guardado roto no rompe nada', () => {
  const a = A(); for (let i = 0; i < 900; i++) { go(a, {qty: 1}, 100, T + i * 1000); E.closePos(a, a.pos[0].id, 101, 1, T + i * 1000 + 1); } near(E.bal(a), 10900, .001); assert.ok(a.led.length <= 700); assert.ok(a.hist.length <= 400);
  for (const bad of ['', 'null', '{}', '{"acc":[{}]}', '[1]', '{"acc":[{"id":"q","start":10,"b0":10,"pos":[{"id":1}]}]}']) assert.ok(E.parse(bad).acc.length); assert.ok(E.str(Object.assign(E.fresh(), {acc: [a]}), 90000).length <= 90000);
});
test('azar: el dinero siempre cuadra y nunca queda negativo', () => {
  let r = 7; const R = () => (r = (r * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < 60; k++) { const a = A({mk: .02, tk: .05, slip: .03, fund: .01}, 1000); let px = 100, t = T; for (let i = 0; i < 400; i++) { const nx = Math.max(5, px * (1 + (R() - .5) * .05)); t += 18e5; if (R() < .08) E.place(a, {sym: 'B', side: R() < .5 ? 1 : -1, type: ['market', 'limit', 'stop', 'slim'][Math.floor(R() * 4)], price: px * (.95 + R() * .1), lim: px * (.95 + R() * .1), qty: R() * 40, lev: 1 + R() * 50, sl: R() < .5 ? px * (.9 + R() * .2) : null, tp: R() < .5 ? [{p: px * (.9 + R() * .2), f: .5}, {p: px * (.9 + R() * .2), f: .5}] : [], tr: R() < .2 ? {d: 1 + R() * 3} : null, be: R() < .5}, px, t); if (R() < .5) E.tick(a, 'B', px, nx, t); else E.bar(a, 'B', {t, o: px, h: Math.max(px, nx) * 1.01, l: Math.min(px, nx) * .99, c: nx}, px); px = nx; assert.ok(E.bal(a) > -1 && Number.isFinite(E.bal(a)), 'saldo ' + E.bal(a)); assert.ok(a.pos.length < 2); }
    if (a.pos[0]) E.closePos(a, a.pos[0].id, px, 1, t); near(E.bal(a), 1000 + a.hist.reduce((s, h) => s + h.net, 0), .01); }
});
test('la cuenta demo anterior pasa completa: saldo, posiciones, órdenes e historial', () => {
  const D = require('../trade-engine.js'), px = () => 100, d = D.newAcct(5000); D.place(d, {sym: 'BTCUSDT', side: 1, qty: 10, lev: 5, type: 'market', sl: 95, tp: 110}, px); D.tick(d, 'BTCUSDT', 100, 111, 111); D.place(d, {sym: 'ETHUSDT', side: -1, qty: 5, lev: 5, type: 'market', sl: 105}, px); D.place(d, {sym: 'SOLUSDT', side: 1, qty: 5, lev: 5, type: 'limit', price: 90}, px);
  const a = E.fromDemo(JSON.parse(JSON.stringify(d))); near(E.bal(a), d.bal); assert.equal(a.pos.length, 1); assert.equal(a.ord.length, 1); assert.equal(a.hist.length, 1); assert.equal(a.pos[0].sl, 105); E.tick(a, 'ETHUSDT', 100, 106, Date.now()); assert.equal(a.pos.length, 0); assert.ok(E.bal(a) < d.bal); assert.equal(E.fromDemo(D.newAcct(5000)), null); assert.equal(E.fromDemo(null), null);
  const S = E.fresh(); S.acc.push(a); assert.equal(E.merge(S, E.parse(JSON.stringify(S))).acc.length, 2);
});
test('sincronizar: dos aparatos y la nube terminan iguales, sin pelearse ni perder operaciones', () => {
  let sd = 7; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  for (let q = 0; q < 60; q++) {
    let cloud = null; const D = [E.fresh(), E.fresh()].map(S => ({S, s: null})), all = new Set(); let gen = 0;
    const act = d => { const S = d.S; let a = S.acc.find(x => x.id === S.cur); const t = Date.now(), z = rnd();
      if (!(a.t0 > 0) || z < .05) { gen = a.gen + 1; Object.assign(a, E.newAcct(a.name, 1000 + Math.floor(rnd() * 9) * 1000, a.cfg, a.id), {gen}); }
      else if (z < .12 && S.acc.length < 4) { const n = E.newAcct('X' + q, 500); S.acc.push(n); S.cur = n.id; S.ct = t + Math.floor(rnd() * 1e4); }
      else if (z < .6) E.place(a, {sym: ['BTCUSDT', 'ETHUSDT', 'SOLUSDT'][Math.floor(rnd() * 3)], side: rnd() < .5 ? 1 : -1, qty: 1, lev: 5, type: 'market'}, 100, t);
      else if (a.pos.length) { const p = a.pos[0]; E.closePos(a, p.id, 90 + rnd() * 20, 1, t); }
      d.s = E.str(S); };
    const pull = d => { if (!cloud) return false; const m = d.s ? E.mergeStr(d.s, cloud) : cloud; d.s = m; d.S = E.parse(m); return m !== cloud; }, push = d => { cloud = cloud ? E.mergeStr(d.s, cloud) : d.s; d.s = cloud; d.S = E.parse(cloud); };
    for (let i = 0; i < 14; i++) { const d = D[Math.floor(rnd() * 2)]; act(d); if (rnd() < .5) push(d); if (rnd() < .3) pull(D[0]); }
    let r = 0, more = true; while (more && r < 8) { more = false; for (const d of D) if (d.s && pull(d)) { push(d); more = true; } r++; }
    assert.ok(r <= 4, 'vueltas: ' + r); for (const d of D) if (d.s) { pull(d); assert.equal(d.s, cloud); }
  }
});
test('el reinicio y la cuenta elegida mandan en todos los aparatos', () => {
  const pc = E.fresh(), a = pc.acc[0]; Object.assign(a, E.newAcct('Principal', 5000, null, 'a1'), {gen: 1}); E.place(a, {sym: 'BTCUSDT', side: 1, qty: 1, lev: 5, type: 'market'}, 100, Date.now()); E.closePos(a, a.pos[0].id, 110, 1, Date.now());
  let cel = E.parse(E.mergeStr(E.str(E.fresh()), E.str(pc))); near(E.bal(cel.acc[0]), E.bal(a)); assert.equal(cel.acc[0].start, 5000); assert.deepEqual(E.news(cel, E.seenOf(E.fresh())).map(x => x.k), ['new']);
  let seen = E.seenOf(cel); E.place(a, {sym: 'ETHUSDT', side: 1, qty: 1, lev: 5, type: 'market'}, 100, Date.now()); E.closePos(a, a.pos[0].id, 95, 1, Date.now()); cel = E.parse(E.mergeStr(E.str(cel), E.str(pc))); const n = E.news(cel, seen); assert.equal(n.length, 1); assert.equal(n[0].k, 'done'); assert.ok(n[0].net < 0); assert.equal(E.news(cel, E.seenOf(cel)).length, 0);
  seen = E.seenOf(cel); Object.assign(a, E.newAcct('Principal', 2000, null, 'a1'), {gen: a.gen + 1}); const b = E.newAcct('Swing', 800); pc.acc.push(b); pc.cur = b.id; pc.ct = Date.now(); cel = E.parse(E.mergeStr(E.str(cel), E.str(pc))); near(E.bal(cel.acc[0]), 2000); assert.equal(cel.cur, b.id); assert.deepEqual(E.news(cel, seen).map(x => x.k).sort(), ['new', 'reset']);
});
