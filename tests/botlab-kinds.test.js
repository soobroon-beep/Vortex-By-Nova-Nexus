const test = require('node:test'), assert = require('node:assert'), B = require('../botlab-engine.js'), K = require('../botlab-kinds.js');
const H = 36e5, near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) <= e * Math.max(1, Math.abs(b)), a + ' ≠ ' + b);
const walk = (n, seed, vol = .01, drift = 0) => { let s = seed; const R = () => (s = s * 16807 % 2147483647) / 2147483647, C = []; let p = 100; for (let i = 0; i < n; i++) { const o = p, c = o * (1 + (R() - .5) * vol * 2 + drift), h = Math.max(o, c) * (1 + R() * vol / 2), l = Math.min(o, c) * (1 - R() * vol / 2); C.push({t: 1.7e12 + i * H, o, h, l, c, v: 1}); p = c; } return C; };
const flat = (arr) => arr.map(([o, h, l, c], i) => ({t: 1.7e12 + i * H, o, h, l, c, v: 1}));
const mk = (kind, o, costs) => B.normalizeSpec({name: 'x', kind, symbol: 'BTCUSDT', interval: '1h', costs: Object.assign({feePct: 0, slipPct: 0, makerPct: 0, fundPct: 0}, costs), risk: {capital: 1000}, [kind]: o});

test('DCA: compra, promedia y cierra en su objetivo con las cuentas exactas', () => {
  const sp = mk('dca', {basePct: 10, soPct: 10, soMax: 1, stepPct: 10, volK: 1, stepK: 1, tpPct: 5}), st = K.init(sp, 1000, 0), run = c => K.step(st, c, H, sp, true);
  const C = flat([[100, 101, 99, 100], [100, 100, 89, 92], [92, 100.5, 92, 100]]);
  assert.strictEqual(run(C[0]).length, 0); near(st.pos.avg, 100); assert.strictEqual(run(C[1]).length, 0); near(st.pos.qty, 1 + 100 / 90); near(st.pos.avg, 200 / (1 + 100 / 90));
  const t = run(C[2])[0]; near(t.exit, st.pos ? 0 : 200 / (1 + 100 / 90) * 1.05); near(t.net, 10); assert.strictEqual(t.fills, 2); near(st.cash, 1010);
});
test('DCA: el stop pierde lo que dice y en corto es el espejo', () => {
  const sp = mk('dca', {basePct: 50, soMax: 0, tpPct: 5, slPct: 10}), st = K.init(sp, 1000, 0), t = flat([[100, 101, 85, 88]]).flatMap(c => K.step(st, c, H, sp, true))[0]; near(t.net, -50); assert.match(t.why, /Stop/);
  const s2 = mk('dca', {side: 'short', basePct: 50, soMax: 0, tpPct: 5, slPct: 10}), a = K.init(s2, 1000, 0), t2 = flat([[100, 115, 99, 110]]).flatMap(c => K.step(a, c, H, s2, true))[0]; near(t2.net, -50);
});
test('DCA: tocar la línea no la llena; hay que atravesarla', () => { const sp = mk('dca', {basePct: 10, soPct: 10, soMax: 1, stepPct: 10, tpPct: 5}), st = K.init(sp, 1000, 0); for (const c of flat([[100, 104.9, 90, 100], [100, 105, 95, 100]])) assert.strictEqual(K.step(st, c, H, sp, true).length, 0); assert.strictEqual(st.pos.n, 1); });
test('con apalancamiento y sin stop se liquida y nunca queda debiendo', () => {
  const sp = mk('dca', {basePct: 100, soMax: 0, lev: 5, tpPct: 50}), v = B.validateSpec(sp); assert.ok(v.ok, v.errors); const s5 = mk('dca', {basePct: 100, soPct: 100, soMax: 4, volK: 1, stepPct: 2, stepK: 1, lev: 5, tpPct: 50}); assert.ok(B.validateSpec(s5).ok);
  const st = K.init(s5, 1000, 0); let out = []; for (const c of flat([[100, 101, 99, 100], [100, 100, 50, 55], [55, 60, 50, 55]])) out = out.concat(K.step(st, c, H, s5, true)); assert.match(out[0].why, /LIQUIDACIÓN/); assert.ok(st.cash >= 0 && st.cash < 30, 'queda ' + st.cash); assert.ok(st.dead); assert.strictEqual(out.length, 1);
});
test('Grid: cada ida y vuelta gana la distancia entre líneas', () => {
  const sp = mk('grid', {dir: 'long', rangePct: 10, n: 4, mode: 'arit', stopPct: 0, lev: 1}), st = K.init(sp, 1000, 0); let o = K.step(st, flat([[100, 100.1, 99.9, 100]])[0], H, sp, true); assert.strictEqual(st.grid.c.filter(x => x.h).length, 2); // 90,95,100,105,110: compra las de arriba (100 y 105)
  o = K.step(st, {t: 1.7e12 + H, o: 100, h: 105.5, l: 94, c: 105, v: 1}, H, sp, true); assert.ok(o.length >= 2, o.length); const q = 970 / 4 / 100; near(o[0].net, 5 * q); near(st.cash, 1000 + o.reduce((a, t) => a + t.net, 0));
});
test('Grid: en caída sin stop la pérdida NO se esconde (cuenta en el resultado)', () => { const sp = mk('grid', {dir: 'long', rangePct: 10, n: 10, stopPct: 0, lev: 1, renew: false}), C = walk(300, 5, .004, -.002), r = B.backtest(C, sp); assert.ok(r.metrics.net < 0); assert.ok(r.trades.find(t => t.open)); near(r.trades.reduce((a, t) => a + t.net, 0), r.metrics.net, 1e-6); });
test('las cuentas cuadran siempre: capital + operaciones = valor final (300 mercados al azar)', () => {
  for (let k = 1; k <= 300; k++) { const kind = k % 2 ? 'dca' : 'grid', o = kind === 'dca' ? {side: k % 3 ? 'long' : 'short', slPct: k % 5 ? 12 : 0, lev: 1 + k % 3, start: k % 4 ? 'siempre' : 'rsi', soMax: k % 6} : {dir: ['long', 'short', 'neutral'][k % 3], n: 5 + k % 20, stopPct: k % 4 ? 3 : 0, lev: 1 + k % 4, renew: k % 5 > 0};
    const sp = mk(kind, o, {feePct: .05, slipPct: .03, makerPct: .02, fundPct: .01}); assert.ok(B.validateSpec(sp).ok, JSON.stringify(B.validateSpec(sp).errors)); const r = B.backtest(walk(400, k * 77, .006 + (k % 7) * .003, (k % 5 - 2) * .0004), sp), sum = r.trades.reduce((a, t) => a + t.net, 0);
    if (!r.halted || !r.trades.some(t => /LIQ/.test(t.why))) near(sum, r.metrics.net, 1e-6); assert.ok(r.equity.every(p => Number.isFinite(p.e) && p.e >= -1e-6), 'valor inválido ' + k); assert.ok(r.trades.every(t => t.exitT >= t.entryT && t.qty > 0 && Number.isFinite(t.net))); }
});
test('avanzar guardando el estado en cada vela da lo mismo que de corrido', () => { for (const [kind, o] of [['dca', {slPct: 10, start: 'rsi'}], ['grid', {dir: 'neutral', n: 12}]]) { const sp = mk(kind, o, {feePct: .05, slipPct: .03}), C = walk(500, 9, .008), go = K.signals(C, sp, B.rsi); let a = K.init(sp, 1000, C[0].t), b = K.init(sp, 1000, C[0].t); const A = [], Z = []; C.forEach((c, i) => { A.push(...K.step(a, c, H, sp, go(i))); b = JSON.parse(JSON.stringify(b)); Z.push(...K.step(b, c, H, sp, go(i))); }); assert.deepStrictEqual(JSON.parse(JSON.stringify(A)), JSON.parse(JSON.stringify(Z))); near(a.cash, b.cash); assert.ok(A.length > 5); } });
test('no mira el futuro: cambiar velas futuras no cambia lo ya cerrado', () => { for (const sp of [mk('dca', {start: 'rsi', slPct: 10}), mk('grid', {n: 10})]) { const C = walk(400, 21, .01), D = C.map((c, i) => i < 300 ? c : Object.assign({}, c, {o: c.o * 1.3, h: c.h * 1.4, l: c.l * 1.2, c: c.c * 1.3})), f = X => B.backtest(X, sp).trades.filter(t => t.exitT < C[300].t && !t.open).map(t => [t.entryT, t.exitT, t.net]); assert.deepStrictEqual(f(C), f(D)); } });
test('reglas imposibles se rechazan con un mensaje claro', () => { assert.match(B.validateSpec(mk('dca', {basePct: 50, soPct: 50, soMax: 5})).errors[0], /suman/); assert.match(B.validateSpec(mk('grid', {rangePct: 1, n: 100}, {makerPct: .02})).errors[0], /comisión/); assert.ok(B.describeSpec(B.PRESETS.dcaBasico()).includes('DCA')); for (const k of ['dcaBasico', 'dcaRsi', 'gridLateral', 'gridLargo']) assert.ok(B.validateSpec(B.PRESETS[k]()).ok, k); });
test('stop y objetivo en la misma vela: las velas de 1 minuto deciden; sin ellas se supone el stop', () => {
  const C = walk(120, 3, .0005); const e = C.length - 5; const sp = Object.assign(B.defaultSpec(), {interval: '1h', entry: {long: [{a: {k: 'close'}, op: 'gt', b: {k: 'num', v: 1}}], short: []}}); sp.risk.sl = {type: 'pct', v: 1}; sp.risk.tp = {type: 'pct', v: 1}; const px = C[e - 1].c; C[e] = {t: C[e].t, o: px, h: px * 1.2, l: px * .8, c: px, v: 1};
  const r = B.backtest(C, sp); assert.strictEqual(r.amb.n, 1); assert.deepStrictEqual(r.amb.t, [C[e].t]); assert.match(r.trades.find(t => t.exitT === C[e].t).why, /Stop/);
  const r2 = B.backtest(C, sp, {fine: t => t === C[e].t ? [{l: px * .999, h: px * 1.2}, {l: px * .8, h: px}] : null}); assert.strictEqual(r2.amb.ok, 1); assert.match(r2.trades.find(t => t.exitT === C[e].t).why, /Take/);
});
const P = require('../botlab-paper.js'), X = require('../botlab-exam.js');
test('en vivo: por partes da lo mismo que de corrido, el libro es íntegro y coincide con el backtest', async () => {
  for (const [kind, o] of [['dca', {slPct: 10}], ['grid', {dir: 'neutral', n: 12, stopPct: 4}]]) {
    const sp = mk(kind, o, {feePct: .05, slipPct: .03, makerPct: .02}), C = walk(700, 31, .01), T0 = C[300].t, mkS = () => P.newSession({id: 'a', v: 1, spec: sp, capital: 1000, startT: T0}), src = now => async (s, i, n) => C.filter(c => c.t + H <= now).slice(-n);
    const a = mkS(), b = mkS(); await P.step(a, src(C[699].t + H), {}, C[699].t + H); let bb = b; for (let i = 305; i <= 700; i += 7) { const now = C[Math.min(699, i)].t + H; await P.step(bb, src(now), {}, now); bb = JSON.parse(JSON.stringify(bb)); } await P.step(bb, src(C[699].t + H), {}, C[699].t + H);
    near(a.cash, bb.cash, 1e-9); assert.strictEqual(a.ledger.length, bb.ledger.length); assert.ok(P.verify(a) && P.verify(bb)); assert.ok(a.ledger.length > 2); assert.strictEqual(a.gaps.length + bb.gaps.length, 0);
    const r = B.backtest(C.slice(300), sp); near(P.stats(a).equity, r.metrics.finalEquity, 1e-9); const q = P.closeOpen(a, 1, 'Pausa'); assert.ok(P.verify(a)); assert.ok(!a.kst && !a.open); void q;
    near(a.ledger.reduce((x, t) => x + t.net, 0) + 1000, a.cash, 1e-6);
  }
});
test('el examen cuenta la pérdida de lo que sigue abierto', () => { const L = Array.from({length: 120}, (_, i) => ({side: 'long', entryT: i * 8e6, exitT: i * 8e6 + 1, net: 1, fees: .1, qty: 1, entry: 100, exit: 101})), base = {ledger: L, capital: 1000, startT: 0, now: 120 * 8e6, slipPct: .01}; assert.strictEqual(X.exam(base).items.find(x => x.k === 'net').ok, true); const e = X.exam(Object.assign({unreal: -500}, base)); assert.strictEqual(e.items.find(x => x.k === 'net').ok, false); assert.strictEqual(e.m.n, 120); });
