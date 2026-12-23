'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), A = require('../atlas-core.js'), LB = require('../scripts/atlas-lib.js'), AR = require('../scripts/atlas-run.js'), AL = require('../scripts/atlas-learn.js'), B = require('../botlab-engine.js'), RT = require('../scripts/botlab-retrain.js');
const H = 36e5, base = {reg: 1, pU: .7, pR: .2, pD: .1, est: 0, conf: .5, minCtx: .4, mayor: .5, btc: .3, atr: 1, cierre: 100, R1: 104, S1: 97, gR: 3, gS: 2, pa: .43, velas: 50, motivo: 'rompió la zona'};
test('1h contra 4h: no manda entrar; en 4h la de 1h solo informa', () => {
  const e = Object.assign({}, base, {est: 1, ent: 100, stp: 96, velas: 0}), con = {pU: .1, pR: .2, pD: .7};
  assert.equal(A.plan(e, {tf: '1h', other: con}).k, 'esperar'); assert.equal(A.plan(e, {tf: '4h', other: con}).k, 'entrar'); assert.match(A.plan(e, {tf: '1h', other: {pU: .8, pR: .1, pD: .1}}).s, /4h coincide/);
  assert.equal(A.plan(base, {tf: '1h', other: con}).k, 'esperar'); assert.equal(A.plan(base).k, 'preparar');
});
test('la explicación usa solo razones medidas en las velas', () => {
  const cs = Array.from({length: 160}, (_, i) => ({t: i * H, o: 100, h: 100.6, l: 99.4, c: 100.1, v: 10})); cs[80] = {t: 80 * H, o: 101, h: 104, l: 100, c: 101, v: 10}; const r = A.reasons(104, -1, 3, cs, 1).map(x => x.k); assert.deepEqual(r, ['giros', 'ext']); assert.deepEqual(A.reasons(97, 1, 1, cs, 1), []);
  cs[120] = {t: 120 * H, o: 97.6, h: 97.8, l: 96.8, c: 97, v: 10}; cs[121] = {t: 121 * H, o: 97, h: 101, l: 97, c: 100.8, v: 30}; assert.ok(A.reasons(97, 1, 1, cs, 1).some(x => x.k === 'ob'));
  const t = A.plain(A.story(base, cs)); assert.match(t, /57 % de que baje primero a 97/); assert.match(t, /máximo de las últimas 120 velas/); assert.doesNotMatch(t, /NaN|undefined|stop/);
});
test('marcador: solo entradas de la última vela, no duplica y sale por stop con comisiones', () => {
  const now = 1000 * H + 12e4, cs = Array.from({length: 5}, (_, i) => ({t: (995 + i) * H, o: 100, h: 101, l: 99, c: 100})), d = {abre: [0, 0, 0, 0, 1], up: [], dn: [], stp: 96, atr: 1}, log = [];
  assert.ok(A.openTrade(log, 'X', '1h', d, cs, null, now)); assert.equal(A.openTrade(log, 'X', '1h', d, cs, null, now), null); assert.equal(A.openTrade([], 'X', '1h', {abre: [0, 0, 0, 1, 0], stp: 96}, cs, null, now), null); assert.equal(A.openTrade([], 'X', '1h', d, cs, {pU: .1, pR: .1, pD: .8}, now), null);
  const c2 = cs.concat({t: 1000 * H, o: 100, h: 110, l: 100, c: 109}, {t: 1001 * H, o: 109, h: 109, l: 104, c: 104}); assert.equal(A.follow(log[0], {up: [], dn: [], atr: 1}, c2, 5), true); assert.equal(log[0].w, 'stop'); assert.equal(log[0].x, 105); assert.ok(log[0].r < 5 / 4 && log[0].r > 1.2); assert.equal(A.score(log).n, 1);
});
test('ronda con servidor caído: no guarda nada y se repite', async () => {
  const S = {}, now = 1001 * 4 * H + 12e4, r = await AR.round(S, 'x', ['A', 'B', 'C', 'D', 'E'], async () => { throw new Error('sin red'); }, now); assert.deepEqual(r.news, {}); assert.equal(S.L.log.length, 0); assert.equal(AR.due(S.D, now).length, 2);
});
test('códigos por vela van y vuelven; las entradas de 1h contra 4h no llegan al bot', () => {
  const cs = [0, 1, 2].map(i => ({t: i * H, c: 1})), d = {abre: [1, 0, -1], up: [.8, .1, .2], dn: [.1, .1, .7]}, s = LB.codes(d, cs, '1h', t => t === H ? {pU: .1, pR: .1, pD: .8} : null), m = LB.decode(0, H, s); assert.equal(m.get(0).a, 0); assert.equal(m.get(0).u, true); assert.equal(m.get(2 * H).a, -1); assert.equal(m.get(2 * H).d, true); assert.deepEqual(LB.unz(LB.gz({a: 1})), {a: 1});
});
test('bots Atlas: se crean una vez, sin tocar los demás, y cobran comisión y financiación', () => {
  const S = {bots: [{id: 'a', preset: 'nova1h'}]}, m = AR.addBots(S, 1e12); assert.deepEqual(m.map(b => b.name), ['Atlas 1 hora', 'Atlas 4 horas']); assert.equal(S.bots.length, 3); assert.equal(AR.addBots(S, 2e12).length, 0); const sp = m[0].versions[0].spec; assert.ok(sp.costs.feePct > 0 && sp.costs.slipPct > 0 && sp.risk.riskPct <= 2 && sp.risk.maxLeverage <= 5);
  const C = Array.from({length: 300}, (_, i) => ({t: i * H, o: 100 + i, h: 101 + i, l: 99 + i, c: 100.5 + i, v: 5})); assert.throws(() => B.backtest(C, sp, {}), /las calcula el servidor/); const mm = new Map([[200 * H, {a: 1, u: true}], [250 * H, {a: 0, d: true}]]), r = B.backtest(C, sp, {nova: {atlas: () => mm}}); assert.equal(r.trades.length, 1); assert.equal(r.trades[0].side, 'long');
  const L = RT.atlasLearn({s: {A: {n: 60, w: 30, z: 12}, B: {n: 2, w: 0, z: -2}}}, 1e12); assert.ok(L.by.A.h > L.by.B.h && L.by.B.h > -.2);
});
test('estudio mensual: aprende algo separable, cambia pesos y solo gana si es mejor en todo', () => {
  const n = 3000, NF = 30, X = new Float64Array(n * NF), y = new Uint8Array(n), mir = Array(29).fill(-1); for (let i = 0; i < n; i++) { const v = Math.sin(i * 12.9898) * 2; X[i * NF] = v; X[i * NF + 29] = 1; y[i] = v > .7 ? 2 : v < -.7 ? 0 : 1; } const W = AL.train(X, y, mir, 120); assert.ok(AL.measure(W, X, y).acc > .9);
  const row = c => `var wA${c} = array.from(${Array(30).fill('0.1').join(', ')})\nvar wB${c} = array.from(${Array(30).fill('0.2').join(', ')})`, code = ['d', 'r', 'u'].map(row).join('\n'), c2 = AL.applyModel(code, {A: W}); assert.deepEqual(AL.weightsOf(c2, 'A')[0], W[0].map(x => +x.toFixed(5) + 0)); assert.equal(AL.weightsOf(c2, 'B')[0][0], .2); assert.equal(AL.applyModel(code, {A: [[1]]}), code);
  const o = {ll: 1, acc: .7, r: 10, pf: 1.2}; assert.equal(AL.wins(o, {ll: .98, acc: .71, r: 11, pf: 1.3}), true); assert.equal(AL.wins(o, {ll: .98, acc: .71, r: 9, pf: 1.3}), false); assert.equal(AL.wins(o, {ll: .999, acc: .71, r: 11, pf: 1.3}), false);
});
test('avisos: cada quien recibe solo sus monedas y sus temporalidades', async () => {
  const W = await import('../worker/push-alerts.mjs'), news = [{s: 'SOLUSDT', e: 'in', x: 'Entrar long'}, {s: 'ETHUSDT', e: 'rg', x: 'Salió del rango'}], a = W.sanAtlas({on: true, syms: ['SOLUSDT', '<x>', 5]}); assert.deepEqual(a, {on: true, h1: false, h4: true, pr: true, syms: ['SOLUSDT']}); assert.equal(W.sanAtlas({on: true, syms: []}).on, false); assert.equal(W.sanAtlas(null).on, false);
  assert.equal(W.atlasMsg({atlas: a}, '1h', news), null); const m = W.atlasMsg({atlas: a}, '4h', news); assert.match(m.title, /SOL/); assert.doesNotMatch(m.title + m.body, /ETH/); assert.equal(W.atlasMsg({}, '4h', news), null); assert.equal(W.atlasMsg({atlas: W.sanAtlas({on: true, syms: ['BTCUSDT']})}, '4h', news), null);
});
