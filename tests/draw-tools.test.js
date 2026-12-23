'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path');
const I = require('../indicators.js'), C = require('../draw-cfg.js'), app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
const c = [[10, 1], [20, 3], [30, 0], [40, 4]].map(([p, v], i) => ({t: i, o: p, h: p, l: p, c: p, v}));

test('VWAP anclado: promedio ponderado por volumen solo desde la vela elegida', () => {
  const w = I.anchoredVwap(c, 0); assert.equal(w.i0, 0); assert.deepEqual(w.v.map(x => +x.toFixed(6)), [10, 17.5, 17.5, 28.75]);
  assert.ok(Math.abs(w.sd[3] - Math.sqrt((1 * 18.75 ** 2 + 3 * 8.75 ** 2 + 4 * 11.25 ** 2) / 8)) < 1e-9);
  assert.deepEqual(I.anchoredVwap(c, 1).v.map(x => +x.toFixed(4)), [20, 20, 31.4286]);
});
test('VWAP anclado: sin volumen o fuera de las velas no inventa nada', () => {
  assert.equal(I.anchoredVwap(c.map(x => ({...x, v: 0})), 0), null); assert.equal(I.anchoredVwap(c, 9), null); assert.equal(I.anchoredVwap(c, -1), null); assert.equal(I.anchoredVwap([], 0), null);
  assert.deepEqual(I.anchoredVwap(c, 2).v, [null, 40]);
});
test('ajustes de las herramientas nuevas', () => {
  assert.equal(C.get({type: 'demand'}, 'xr'), true); assert.equal(C.get({type: 'supply'}, 'fo'), 16); assert.equal(C.get({type: 'rangevp'}, 'rw'), 24); assert.equal(C.get({type: 'emoji'}, 'sz'), 1);
  assert.deepEqual(C.sanitize({sz: 2.35}), {sz: 2.35});
});
test('el perfil de rango fijo pide el mismo plan que el VPVR y los emojis se limpian al cargar', () => {
  assert.match(app, /k === 'rangevp' && !planOk\('proInd'\)/); assert.match(app, /if \(!planOk\('proInd'\)\) return; const v = rangeVpOf\(d\)/); assert.match(app, /o\.emo != null && !EMO_OK\(o\.emo\)\) delete o\.emo/);
});
