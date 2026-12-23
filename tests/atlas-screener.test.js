'use strict';
/* Atlas en el Screener: debe decir EXACTAMENTE lo mismo que la tarjeta del indicador (dirección, A+, posición abierta, SL y TP) */
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path'), A = require('../atlas-core.js'), LB = require('../scripts/atlas-lib.js'), AR = require('../scripts/atlas-run.js');
const H = 36e5, F4 = 4 * H, base = {s: 'SOLUSDT', tf: '1h', t: 0, k: 'esperar', d: 0, ti: 'Esperar', m: '', c: 100, pU: .4, pR: .3, pD: .3, a: 0, T: null};
const open = {d: -1, t: 5, e: 100, sl: 104, st: 104, R: 4, tp1: 94, tp2: 88, g: 'A+', f: []}, zona = {d: 1, e: 98, far: 96, sl: 94, ok: true, n: 3};
test('operación abierta: el Screener enseña la misma posición que la tarjeta, aunque la tendencia diga otra cosa', () => {
  const M = {open, L: null, S: null, F: zona, dentro: false}, h = A.headline(M, {k: 'seguir', dir: 1}, {ent: 90, stp: 95}), r = A.withPlan(Object.assign({}, base, {k: 'seguir', d: 1, ent: 90, stp: 95}), A.slim(M, 99.5));
  assert.equal(r.ti, h.t); assert.equal(r.m, h.m); assert.equal(r.ti, 'Short A+ activo'); assert.match(r.m, /SL 104.* TP1 94/); assert.equal(r.d, -1); assert.equal(r.ap, 1); assert.equal(r.k, 'entrar');
  assert.equal(A.withPlan(base, A.slim(M, 96)).k, 'seguir'); const t = A.withPlan(base, A.slim({open: Object.assign({}, open, {h: 1, st: 100})}, 93)); assert.equal(t.ti, 'Short A+ · TP1 logrado'); assert.equal(t.k, 'seguir'); assert.match(t.m, /SL 100.*TP2 88/);
});
test('zonas, espera y tendencia usan el mismo texto; lo inválido no cambia la fila', () => {
  const M = {open: null, F: zona, dentro: false}; let r = A.withPlan(base, A.slim(M, 100)); assert.equal(r.ti, A.headline(M, base, {}).t); assert.deepEqual([r.ti, r.k, r.d], ['Zona long vigente', 'preparar', 1]); assert.equal(A.withPlan(base, A.slim(Object.assign({}, M, {dentro: true}), 98)).ti, 'En zona long');
  r = A.withPlan(Object.assign({}, base, {T: {k: 'rango', a: 110, b: 90}}), A.slim({F: Object.assign({}, zona, {ok: false, n: 1})}, 100)); assert.deepEqual([r.ti, r.k, r.d], ['En espera', 'esperar', 0]); assert.match(r.m, /^rango 90/);
  r = A.withPlan(Object.assign({}, base, {k: 'seguir', d: -1, ent: 100, stp: 105}), A.slim(M, 98)); assert.deepEqual([r.ti, r.k, r.d], ['Short en curso', 'seguir', -1]); assert.equal(A.withPlan(base, null), base);
  const l = A.sortRows([Object.assign({}, base, {s: 'A', k: 'seguir'}), Object.assign({}, base, {s: 'B', k: 'seguir', ap: 1})]); assert.equal(l[0].s, 'B');
});
/* Fórmulas de juguete: solo sirven para probar que app y servidor llegan a lo mismo */
const IA = '//@version=5\nindicator("x", overlay = true)\nplot(0.2, "ia_sube")\nplot(0.2, "ia_baja")\nplot(0, "abre")\nplot(float(na), "cierra")\nplot(float(na), "stop")\nif barstate.islast\n    t = table.new(position.top_left, 2, 2)\n    table.cell(t, 0, 0, "reg")\n    table.cell(t, 1, 0, "0")\n';
const ZP = '//@version=5\nindicator("z", overlay = true)\na = ta.atr(14)\nm = ta.sma(close, 20)\nplot(m - 0.3 * a, "l1")\nplot(m - 1.2 * a, "l2")\nplot(m - 2 * a, "l3")\nplot(7, "l4")\nplot(m + 0.3 * a, "s1")\nplot(m + 1.2 * a, "s2")\nplot(m + 2 * a, "s3")\nplot(7, "s4")\nplot(math.sin(bar_index / 9), "ctx")\nplot(a, "atr")\n';
const now = Math.floor(18e11 / F4) * F4 + 2 * H + 12e4, serie = (ms, seed) => { const n = 999, end = Math.floor(now / ms) * ms - ms, out = []; for (let i = 0; i < n; i++) { const t = end - (n - 1 - i) * ms, f = x => 100 + 6 * Math.sin(x / (30 * H) + seed) + 2 * Math.sin(x / (5 * H)); const o = f(t), c = f(t + ms); out.push({t, o, c, h: Math.max(o, c) + .3, l: Math.min(o, c) - .3, v: 10}); } return out; };
const getK = async (s, tf) => { if (s === 'MAL') throw new Error('sin red'); return serie(tf === '1h' ? H : F4, s.length); };
test('servidor: el plan guardado es idéntico al que calcula la app con las mismas velas, en los 3 estilos', async () => {
  const D = {rows: [], at: {}, slot: {}}, Z = {}; assert.equal(AR.planDue(D, now), true); assert.equal(await AR.plans(D, Z, IA, ZP, ['AAA', 'BBBB', 'CCCCC', 'DDDDDD', 'MAL'], getK, now), true); assert.equal(AR.planDue(D, now), false); assert.equal(D.plan.s.MAL, undefined); let trades = 0;
  for (const s of ['AAA', 'BBBB', 'CCCCC']) { const c4 = await getK(s, '4h'), h1 = await getK(s, '1h'), r = require('../pine.js').run(ZP, c4, {interval: '4h', symbol: s, inputs: {}}), z = {t: c4.map(c => c.t), up: c4.map(() => .2), dn: c4.map(() => .2)}; for (const p of r.plots) z[p.title] = p.values; for (const e of Object.keys(A.STY)) { const M = A.master(z, h1, e); trades += M.hist.length; assert.deepEqual(D.plan.s[s].y[e], A.slim(M, h1[998].c), s + ' ' + e); } }
  assert.ok(trades > 10, 'la prueba debe tener operaciones'); const z2 = JSON.parse(JSON.stringify(Z)), D2 = {}; await AR.plans(D2, z2, 'nada', 'nada', ['AAA', 'BBBB'], getK, now); assert.deepEqual(D2.plan.s.AAA, D.plan.s.AAA); // con las zonas guardadas no hay que recalcular
});
test('servidor: si faltan muchas monedas la vela queda pendiente; sin velas no borra lo anterior', async () => {
  const D = {}; await AR.plans(D, {}, IA, ZP, ['AAA', 'MAL', 'MAL'], getK, now); assert.equal(AR.planDue(D, now), true); assert.ok(D.plan.s.AAA); const antes = D.plan; assert.equal(await AR.plans(D, {}, IA, ZP, ['MAL'], getK, now + H), false); assert.equal(D.plan, antes);
});
test('un solo cálculo: la tarjeta, el Screener y el Radar no repiten textos por su cuenta', () => {
  const R = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8'); assert.match(R('atlas.js'), /C\.headline\(M, P, d\)/); assert.match(R('atlas-radar.js'), /C\.withPlan\(/); assert.match(R('atlas-radar.js'), /CCTAtlas\.planLoad/); for (const f of ['atlas.js', 'atlas-radar.js', 'screener.js']) assert.doesNotMatch(R(f), /A\+ activo|Zona (long|short) vigente|En zona (long|short)/, f);
});
