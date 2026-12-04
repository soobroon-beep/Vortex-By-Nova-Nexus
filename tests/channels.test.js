const test = require('node:test'), assert = require('node:assert');
const C = require('../channels.js');
// Canal ascendente: tendencia +0.5 por vela con oscilación ±6
function rising(n = 160) { const out = []; for (let i = 0; i < n; i++) { const m = 100 + i * .5 + Math.sin(i / 3) * 6; out.push({t: i * 6e4, o: m - .3, h: m + 1.5, l: m - 1.5, c: m + .2, v: 10}); } return out; }
test('detecta un canal ascendente y lo contiene', () => {
  const c = rising(), r = C.detect(c, {len: 4, count: 1});
  assert.equal(r.list.length, 1); const q = r.list[0];
  assert.equal(q.dir, 1); assert.ok(q.up.p2 > q.lo.p2); assert.equal(q.i2, c.length - 1);
  assert.ok(Math.abs(q.mid.p2 - (q.up.p2 + q.lo.p2) / 2) < 1e-9);
  const s = (q.up.p2 - q.up.p1) / (q.i2 - q.i1); assert.ok(s > .3 && s < .7, 'pendiente ~0.5, fue ' + s);
});
test('descarta el canal si el precio lo rompe', () => {
  const c = rising(); c[c.length - 1] = {...c[c.length - 1], c: 400, h: 401};
  assert.equal(C.detect(c, {len: 4, count: 1}).list.length, 0);
});
test('pocas velas: sin canales y sin errores', () => { assert.deepEqual(C.detect([], {}).list, []); assert.deepEqual(C.detect(rising(10), {}).list, []); });
test('lateral: dir 0', () => {
  const c = []; for (let i = 0; i < 160; i++) { const m = 100 + Math.sin(i / 3) * 6; c.push({t: i, o: m, h: m + 1.5, l: m - 1.5, c: m, v: 1}); }
  const r = C.detect(c, {len: 4, count: 1}); if (r.list.length) assert.equal(r.list[0].dir, 0);
});

/* Figuras dinámicas (4 dic 2026): triángulos, cuñas, banderas y banderines, y el filtro de figuras */
const zig = (n, f) => { const out = []; for (let i = 0; i < n; i++) { const [hiP, loP] = f(i); const ph = (Math.sin(i / 2.2) + 1) / 2, m = loP + (hiP - loP) * ph; out.push({t: i, o: m, h: Math.min(hiP, m + .4), l: Math.max(loP, m - .4), c: m, v: 1}); } return out; };
test('triángulo ascendente: techo plano y suelo que sube', () => {
  const c = zig(120, i => [120, 100 + i * .12]);
  const r = C.detect(c, {len: 3, count: 1}); assert.equal(r.list.length, 1); assert.equal(r.list[0].type, 'triA'); assert.equal(r.list[0].bias, 1);
});
test('triángulo descendente: techo que baja y suelo plano', () => {
  const c = zig(120, i => [120 - i * .12, 100]);
  const r = C.detect(c, {len: 3, count: 1}); assert.equal(r.list.length, 1); assert.equal(r.list[0].type, 'triD');
});
test('cuña ascendente: ambos suben y se juntan (bajista)', () => {
  const c = zig(120, i => [120 + i * .2, 100 + i * .33]);
  const r = C.detect(c, {len: 3, count: 1}); assert.equal(r.list.length, 1); assert.equal(r.list[0].type, 'wedU'); assert.equal(r.list[0].bias, -1);
});
test('bandera alcista: impulso fuerte y luego canal que baja', () => {
  const c = []; for (let i = 0; i < 20; i++) { const m = 100; c.push({t: i, o: m, h: m + .5, l: m - .5, c: m, v: 1}); }
  for (let i = 0; i < 10; i++) { const m = 100 + i * 4; c.push({t: c.length, o: m, h: m + .6, l: m - .6, c: m + 1, v: 1}); }
  zig(40, i => [140 - i * .15, 133 - i * .15]).forEach(x => c.push({...x, t: c.length}));
  const r = C.detect(c, {len: 2, count: 1}); assert.equal(r.list.length, 1); assert.equal(r.list[0].type, 'flagU'); assert.ok(r.list[0].pole);
});
test('filtro de figuras: si se apaga el tipo, no sale', () => {
  const c = zig(120, i => [120, 100 + i * .12]);
  assert.equal(C.detect(c, {len: 3, count: 1, types: {triA: false}}).list.length, 0);
});
