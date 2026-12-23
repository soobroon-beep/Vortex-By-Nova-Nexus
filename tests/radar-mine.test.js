'use strict';
/* Nexus Pixel también busca en Atlas y en los screeners de cada quien, con los mismos filtros, y avisa solo a su dueño */
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path'), RM = require('../scripts/radar-mine.js'), RD = require('../radar.js'), AR = require('../scripts/atlas-run.js'), SM = require('../scripts/scr-mine.js'), SC = require('../scr-core.js'), A = require('../atlas-core.js'); require('../nova-nexus.js');
const H = 36e5, now = 5e5 * 4 * H + 12e4, MS = {'1h': H, '4h': 4 * H, '1d': 24 * H}, up = tf => { const m = MS[tf], end = Math.floor(now / m) * m - m; return Array.from({length: 400}, (_, i) => { const t = end - (399 - i) * m, x = 100 + i * .05 + 3 * Math.sin(i / 12); return {t, o: x - .1, c: x, h: x + .4, l: x - .4, v: i > 397 ? 400 : 100}; }); };
const getK = async (s, tf) => up(tf), st = () => ({min: 50, w: Object.assign({}, RD.DEF.w), log: []}), si = async () => ({v: 'fuerte', conf: 85, stop: null, target: null, why: 'Todo acompaña'}), C = (s, x) => Object.assign({s, tf: '4h', side: 'buy', sc: 5, src: 'Mi RSI'}, x);
const go = (users, o = {}) => { const S = {}, sent = []; return RM.round(Object.assign({users: new Map(Object.entries(users)), getK, st: st(), ask: si, load: async u => S[u] || (o.logs && o.logs[u]) || [], store: async (u, l) => { S[u] = l; }, send: async (u, m) => { sent.push([u, m]); return {sent: 1}; }, now}, o.x)).then(r => ({r, S, sent})); };
test('cada quien recibe solo lo de sus screeners y una misma señal se le pregunta una vez a la IA', async () => {
  let n = 0; const {r, S, sent} = await go({u1: [C('AUSDT'), C('AUSDT', {src: 'Otro'})], u2: [C('AUSDT', {src: 'Privado'}), C('BUSDT', {src: 'Privado'})]}, {x: {ask: async P => { n++; assert.doesNotMatch(P.user, /Mi RSI|Privado/); return si(); }}});
  assert.equal(n, 2); assert.equal(r.found, 3); assert.deepEqual(sent.map(x => [x[0], x[1].length]), [['u1', 1], ['u2', 2]]); assert.match(sent[0][1][0].title, /Gran oportunidad · A LONG 4h/); assert.match(sent[0][1][0].body, /^Mi RSI/); assert.doesNotMatch(JSON.stringify(S.u1), /Privado/); assert.equal(S.u2.length, 2);
});
test('no baja la exigencia: si no pasa los filtros no se consulta a la IA, y si la IA duda no se avisa', async () => {
  let n = 0; const alto = Object.assign(st(), {min: 101}); assert.equal((await go({u: [C('AUSDT')]}, {x: {st: alto, ask: async () => { n++; return si(); }}})).sent.length, 0); assert.equal(n, 0);
  for (const ai of [{v: 'debil', conf: 95}, {v: 'fuerte', conf: 60}, null]) assert.equal((await go({u: [C('AUSDT')]}, {x: {ask: async () => ai}})).sent.length, 0);
});
test('no repite lo que ya avisó, ni aquí ni en el radar de Nova Nexus, y sigue cada oportunidad hasta su final', async () => {
  const ya = {id: 'x', symbol: 'AUSDT', tf: '4h', side: 'buy', at: now - H, t: now, entry: 1, stop: .1, target: 1e9}; assert.equal((await go({u: [C('AUSDT')]}, {logs: {u: [ya]}})).sent.length, 0);
  assert.equal((await go({u: [C('AUSDT')]}, {x: {st: Object.assign(st(), {log: [ya]})}})).sent.length, 0); const k = up('4h'), vieja = {id: 'v', symbol: 'AUSDT', tf: '4h', side: 'buy', at: k[350].t, t: k[350].t, entry: k[350].c, stop: 1, target: k[350].c + 1}; assert.equal((await go({u: []}, {logs: {u: [vieja]}})).S.u[0].res, 'win');
});
test('Atlas: solo lo que acaba de confirmarse, con el SL y el TP2 de su propio plan', async () => {
  const slot = A.lastSlot('1h', now), o = {d: -1, t: slot, e: 100, sl: 104, st: 104, R: 4, tp1: 94, tp2: 88, h: 0}, P = (x, t = slot) => ({t, y: {Equilibrado: {open: x}}}), D = {plan: {s: {AUSDT: P(o), VIEJA: P(Object.assign({}, o, {t: slot - H})), SIN: P(null), ATRAS: P(o, slot - H)}}, rows: [{s: 'SIN', tf: '1h', t: slot, k: 'entrar', d: 1, v: 0, a: 1, c: 50, stp: 48}, {s: 'AUSDT', tf: '1h', t: slot, k: 'entrar', d: 1, v: 0, c: 50, stp: 48}, {s: 'SIN', tf: '1h', t: slot, k: 'entrar', d: 1, v: 2, c: 50, stp: 48}]};
  const c = AR.pixelCands(D, now); assert.deepEqual(c.map(x => [x.s, x.src, x.side]), [['AUSDT', 'Atlas A+', 'sell'], ['SIN', 'Atlas', 'buy']]); assert.equal(c[1].tp, 54);
  const {S} = await go({u: [C('AUSDT', {src: 'Atlas A+', e: 120, sl: 110, tp: 150})]}, {x: {ask: async () => ({v: 'buena', conf: 80, stop: 119, target: 121, why: ''})}}); assert.deepEqual([S.u[0].entry, S.u[0].stop, S.u[0].target], [120, 110, 150]);
});
test('con Pixel encendido se revisan todos los screeners de esa persona aunque no tengan avisos; sin Pixel, nada', async () => {
  const num = v => ({k: 'num', v}), d = (id, on) => Object.assign(SC.norm({name: id, long: [{a: {k: 'close'}, op: 'crossUp', b: num(110)}], av: {on}}), {id, at: 1}), cl = [...Array(199).fill(100), 115], k = cl.map((c, i) => ({t: i * H, o: i ? cl[i - 1] : c, h: c + 1, l: 99, c, v: 1})), got = [], sent = [];
  const run = pix => SM.round({users: [{uid: 'u1', plan: 'infinity', pix, items: [d('aaaa', false), d('bbbb', false)]}], tfs: ['1h'], syms: ['XUSDT'], now: 200 * H + 12e4, getK: async () => k, run: async () => null, nova: globalThis.NovaNexus, onCands: (u, l) => got.push([u, l[0].s, l[0].src]), send: async (u, m) => { sent.push(m); return {sent: 1}; }});
  await run(true); assert.deepEqual(got, [['u1', 'XUSDT', 'aaaa'], ['u1', 'XUSDT', 'bbbb']]); assert.equal(sent.length, 0); got.length = 0; await run(false); assert.equal(got.length, 0);
});
test('Nova Nexus: el Screener, Discord y el servidor usan la regla de siempre', () => {
  for (const f of ['screener.js', 'scripts/discord-screener.js', 'worker/screener.mjs']) { const s = fs.readFileSync(path.join(__dirname, '..', f), 'utf8'); assert.match(s, /compute\(cs, \{cooldown: 0, minScore: 1, hl2Range: true\}\)/, f); assert.doesNotMatch(s, /compute\(cs, \{\}\)/, f); }
});
