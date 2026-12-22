'use strict';
// Indicadores de la librería abierta (oss/lib): catálogo completo, licencias permitidas, créditos, resultados sanos y valores comparados con el motor de Pine de VORTEX.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');
globalThis.self = globalThis; globalThis.CCTFree = []; require('../free-ind-lib.js'); const L = globalThis.CCTFree.filter(f => f.lib), Pine = require('../pine.js');
let s = 42; const rnd = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296, now = Date.UTC(2026, 10, 20, 12), N = 700, cs = []; let p = 64000;
for (let i = 0; i < N; i++) { const o = p, c = +(o * (1 + (rnd() - .5) * .012)).toFixed(2); cs.push({t: now - (N - i) * 36e5, o, h: +(Math.max(o, c) * (1 + rnd() * .003)).toFixed(2), l: +(Math.min(o, c) * (1 - rnd() * .003)).toFixed(2), c, v: +(500 + rnd() * 900).toFixed(3)}); p = c; }
const opts = x => Object.assign({interval: '1h', symbol: 'BTCUSDT', now}, x);
test('catálogo: más de 500, ids únicos, archivo, imagen, licencia permitida y crédito de cada uno', () => {
  assert.ok(L.length > 500); assert.equal(new Set(L.map(f => f.id)).size, L.length); const cred = fs.readFileSync(path.join(root, 'oss-creditos.txt'), 'utf8');
  for (const f of L) { assert.ok(['MIT', 'MPL-2.0', 'CC BY 4.0'].includes(f.oss.license), f.id); assert.ok(f.oss.author, f.id); assert.ok(['trend', 'osc', 'volume', 'volat', 'struct'].includes(f.cat), f.id); assert.ok(fs.existsSync(path.join(root, 'oss/p', f.id + '.webp')), 'imagen ' + f.id); assert.ok(cred.includes(f.name + '\n  Autor: '), 'crédito ' + f.id); assert.ok(!/^\s*(nova|nexus)/i.test(f.name), f.id);
    const h = fs.readFileSync(path.join(root, 'oss/lib/i', f.lib + '.js'), 'utf8').slice(0, 600); assert.ok(h.startsWith('/*') && h.includes('licencia: ' + f.oss.license), f.id); }
  assert.equal(fs.readdirSync(path.join(root, 'oss/lib/i')).length, L.length, 'sin archivos de más');
});
test('todos corren sin error y su resultado se puede mandar por el Worker', async () => {
  const R = await import('../oss/lib/run.js'), malos = [];
  for (const f of L) { const r = await R.run('//@vlib ' + f.lib, cs, opts()); if (!r.ok) { malos.push(f.id + ': ' + r.error.msg); continue; } structuredClone(r); for (const q of r.plots) if (q.values.length < N || q.values.some(v => v !== null && !Number.isFinite(v))) malos.push(f.id + ': valores'); for (const i of r.inputs) if (!i.key || i.value === undefined) malos.push(f.id + ': entrada ' + i.key); }
  assert.deepEqual(malos, []);
});
test('mismos valores que el motor de Pine de VORTEX', async () => {
  const R = await import('../oss/lib/run.js');
  for (const [id, inp, pine] of [['smma', {}, 'ta.rma(close, 7)'], ['momentum', {}, 'close - close[10]'], ['lsma', {}, 'ta.linreg(close, 25, 0)'], ['stdev', {}, 'ta.stdev(close, 20)'], ['bop', {}, '(close - open) / (high - low)'], ['schaff-trend-cycle', null, null]]) {
    const r = await R.run('//@vlib ' + id, cs, opts({inputs: inp || {}})); assert.ok(r.ok, id); if (!pine) { assert.equal(r.meta.overlay, false, 'un oscilador 0–100 va en su panel'); continue; }
    const q = Pine.run('//@version=5\nindicator("x")\nplot(' + pine + ')', cs, opts()), a = r.plots[0].values, b = q.plots[0].values; let n = 0; for (let i = 120; i < N; i++) { assert.ok(Math.abs(a[i] - b[i]) <= 1e-6 * Math.max(1, Math.abs(b[i])), `${id} vela ${i}: ${a[i]} / ${b[i]}`); n++; } assert.ok(n > 500);
  }
});
test('parámetros: uno inválido se ignora, uno válido cambia el resultado; indicador inexistente avisa', async () => {
  const R = await import('../oss/lib/run.js'), run = inputs => R.run('//@vlib momentum', cs, opts({inputs})), d = await run({}), k = d.inputs.find(i => i.type === 'int');
  assert.deepEqual((await run({[k.key]: 'x'})).plots[0].values, d.plots[0].values); assert.notDeepEqual((await run({[k.key]: k.value + 5})).plots[0].values, d.plots[0].values); assert.equal((await R.run('//@vlib no-existe', cs, opts())).ok, false);
});
test('alertas con la app cerrada: encuentran el código de los gratuitos', async () => {
  const get = require('../scripts/ind-alerts.js').makeScripts(null); assert.match((await get('u', 'free:lib-kst')).code, /^\/\/@vlib kst/); assert.match((await get('u', 'free:hma')).code, /ta\.hma/); assert.ok((await get('u', 'free:oss-market-structure-bos-choch')).code.length > 200); assert.equal(await get('u', 'free:nada'), null);
});
test('Comunidad (Pine): ids únicos, autor, licencia, imagen, crédito y código de cada uno; todos corren y sin partes sin soporte', async () => {
  globalThis.CCTFree = []; require('../free-ind-com.js'); const C = globalThis.CCTFree, cred = fs.readFileSync(path.join(root, 'oss-creditos.txt'), 'utf8'), malos = []; assert.ok(C.length > 600); assert.equal(new Set(C.map(f => f.id).concat(L.map(f => f.id))).size, C.length + L.length);
  const S = await import('../scripts/oss-lib/check.mjs'), day = [], h = S.SETS[0][1]; for (let i = 0; i < 500; i++) { const o = 64000 + i; day.push({t: Date.UTC(2025, 6, 10) + i * 864e5, o, h: o + 90, l: o - 90, c: o + 9, v: 9e4}); }
  for (const f of C) {
    assert.ok(['MIT', 'MPL-2.0', 'Apache-2.0', 'BSD', 'ISC', 'Unlicense', 'CC0', 'CC BY 4.0'].includes(f.oss.license), f.id); assert.ok(f.oss.author && /^https:\/\/github\.com\/[^/]+\/[^/]+\/blob\//.test(f.oss.url), f.id); assert.ok(!/^\s*(nova|nexus)/i.test(f.name), f.id); assert.ok(fs.existsSync(path.join(root, 'oss/p', f.id + '.webp')), 'imagen ' + f.id); assert.ok(cred.includes(f.name + '\n  Autor: ' + f.oss.author), 'crédito ' + f.id);
    const code = fs.readFileSync(path.join(root, 'oss', f.id + '.txt'), 'utf8'), o = opts({timeLimitMs: 20000}); let r = Pine.run(code, h, o); for (let k = 0; k < 4 && r.ok && r.needs.length; k++) { o.sec = o.sec || {}; for (const n of r.needs) o.sec[n.symbol + '|' + n.interval] = day; r = Pine.run(code, h, o); }
    if (!r.ok) malos.push(f.id + ': ' + r.error.msg); else if (r.warnings.some(w => w.level === 'unsupported')) malos.push(f.id + ': sin soporte ' + r.warnings.find(w => w.level === 'unsupported').msg);
  }
  assert.deepEqual(malos, []); assert.equal(fs.readdirSync(path.join(root, 'oss')).filter(f => f.startsWith('com-')).length, C.length, 'sin archivos de más');
});
