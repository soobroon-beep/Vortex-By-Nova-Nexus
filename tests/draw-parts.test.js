'use strict';
// Cajas con sus ocho puntos, fondo aparte de la línea y alertas ligadas a un dibujo (draw-cfg.js, y su parte en el servidor de avisos)
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path'), C = require('../draw-cfg.js');
const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8'), A = {x: 100, y: 200}, B = {x: 400, y: 100};
const keys = H => H.map(h => h.key).sort();

test('una caja tiene 4 esquinas y 4 lados, cada uno en su lugar', () => {
  const H = C.boxHandles(A, B), at = k => { const h = H.find(x => x.key === k); return [h.x, h.y, h.cur]; };
  assert.equal(H.length, 8); assert.deepEqual(at('a'), [100, 200, 'nesw-resize']); assert.deepEqual(at('b'), [400, 100, 'nesw-resize']);
  assert.deepEqual(at('ea-'), [100, 150, 'ew-resize']); assert.deepEqual(at('eb-'), [400, 150, 'ew-resize']); assert.deepEqual(at('e-b'), [250, 100, 'ns-resize']); assert.deepEqual(at('e-a'), [250, 200, 'ns-resize']);
  assert.deepEqual(at('eab'), [100, 100, 'nwse-resize']); assert.deepEqual(at('eba'), [400, 200, 'nwse-resize']);
});
test('una caja muy delgada deja los lados y quita las esquinas; una muy chica, solo sus dos puntos', () => {
  assert.deepEqual(keys(C.boxHandles({x: 0, y: 0}, {x: 300, y: 12})), ['e-a', 'e-b', 'ea-', 'eb-']); assert.deepEqual(keys(C.boxHandles({x: 0, y: 0}, {x: 10, y: 12})), ['a', 'b']);
});
test('un lado cambia solo el largo y arriba/abajo solo el nivel, también con la caja trazada al revés', () => {
  for (const [a, b] of [[{t: 10, p: 5}, {t: 20, p: 9}], [{t: 20, p: 9}, {t: 10, p: 5}], [{t: 10, p: 9}, {t: 20, p: 5}]]) {
    const H = C.boxHandles({x: a.t * 10, y: 100 - a.p * 10}, {x: b.t * 10, y: 100 - b.p * 10}), right = H.find(h => h.cur === 'ew-resize' && h.x === 200).key, top = H.find(h => h.cur === 'ns-resize' && h.y === 10).key;
    const d = {a, b}; C.setEdge(d, right, {t: 50, p: 777}); assert.deepEqual([Math.min(d.a.t, d.b.t), Math.max(d.a.t, d.b.t), Math.min(d.a.p, d.b.p), Math.max(d.a.p, d.b.p)], [10, 50, 5, 9]);
    const e = {a, b}; C.setEdge(e, top, {t: 777, p: 12}); assert.deepEqual([Math.min(e.a.t, e.b.t), Math.max(e.a.t, e.b.t), Math.min(e.a.p, e.b.p), Math.max(e.a.p, e.b.p)], [10, 20, 5, 12]);
  }
  assert.equal(C.setEdge({a: {}, b: {}}, 'a', {t: 1, p: 1}), false);
});
test('se toma el punto más cercano y el centro queda libre para mover la caja', () => {
  const H = C.boxHandles({x: 100, y: 100}, {x: 400, y: 150}), at = (x, y, m = true) => { const h = C.pickHandle(H, {x, y}, m); return h && h.key; };
  assert.equal(at(402, 126), 'eb-'); assert.equal(at(398, 148), 'b'); assert.equal(at(250, 98), 'e-a'); assert.equal(at(250, 125), null); assert.equal(at(250, 125, false), null); assert.equal(at(180, 125, false), null);
});
test('el fondo tiene su propio color en las figuras con borde', () => {
  for (const t of ['rect', 'demand', 'supply', 'ellipse', 'triangle', 'circle', 'diamond', 'parallelogram']) assert.equal(C.fill({type: t}).own, true, t);
  assert.equal(C.fill({type: 'fib'}).own, false); assert.equal(C.fill({type: 'text'}).c, 'bc'); for (const t of ['trend', 'long', 'brush', 'measure']) assert.equal(C.fill({type: t}), null, t);
  assert.match(app, /patchD\(\{col: c, \.\.\.ownFill\(d, c\)\}\)/);
});
test('niveles con alerta de cada dibujo', () => {
  const a = {t: 0, p: 100}, b = {t: 100, p: 200}, L = (type, x = {}, s) => C.alertLevels({type, a, b, ...x}, s), m = l => l.map(q => [q.k, q.ln ? C.lineAt(q.ln, 50) : q.p]);
  assert.deepEqual(m(L('rect')), [['t', 200], ['b', 100]]); assert.deepEqual(m(L('rect', {o: {ml: true}})), [['t', 200], ['m', 150], ['b', 100]]);
  assert.deepEqual(m(L('long', {}, 50)), [['o', 200], ['e', 100], ['s', 50]]); assert.deepEqual(m(L('trend')), [['l', 150]]);
  assert.deepEqual(m(L('channel', {c: {t: 50, p: 170}})), [['l2', 170], ['l', 150]]); assert.deepEqual(m(L('channel', {c: {t: 50, p: 130}})), [['l', 150], ['l2', 130]]);
  const f = Object.fromEntries(m(L('fib'))); assert.equal(f['L0'], 200); assert.equal(f['L1'], 100); assert.equal(f['L0.5'], 150); assert.equal(Object.fromEntries(m(L('fibext', {c: {t: 120, p: 150}})))['L1'], 250);
  assert.deepEqual(C.alertLevels({type: 'horizontal', a}), [{k: 'p', n: 'Precio', p: 100}]);
  for (const t of ['measure', 'daterange', 'brush', 'vertical', 'text', 'emoji']) assert.deepEqual(L(t), [], t);
  assert.deepEqual(L('rect', {pane: 'rsi'}), [], 'sobre un oscilador no hay precio'); assert.deepEqual(C.alertLevels({type: 'trend', a, b: {t: 0, p: 9}}), [], 'línea vertical');
});
test('el id dice de qué dibujo es la alerta y pasa la limpieza de la app y del servidor', async () => {
  const W = await import('../worker/push-alerts.mjs');
  for (const k of ['t', 'l2', 'L0.618', 'Ln10.1234']) { const id = C.alertId('mydr6jpe342', k, 'x1y2'); assert.ok(id.length <= 40); assert.deepEqual(C.alertOf({id}), {d: 'mydr6jpe342', k}); assert.equal(W.sanAlert({id, symbol: 'BTCUSDT', price: 5, dir: 'up'}).id, id); }
  assert.equal(C.alertOf({id: 'almydr6jpe342'}), null); assert.equal(C.alertOf({id: 'ad-x-t-1', kind: 'ind'}), null);
});
test('servidor: una alerta en línea inclinada usa el precio de la línea en ese momento', async () => {
  const W = await import('../worker/push-alerts.mjs'), T = 1.8e12, mk = x => W.sanAlert({id: 'ad-d1-l-x', symbol: 'BTCUSDT', price: 100, dir: 'up', ln: {t: T, p: 100, m: 10 / 36e5}, ...x});
  const a = mk(); assert.equal(W.alertLvl(a, T + 2 * 36e5), 120);
  assert.equal(W.evalAlerts([a], {BTCUSDT: 110}, T + 2 * 36e5).fired.length, 0, 'la línea ya va en 120'); assert.equal(a.on, true);
  const r = W.evalAlerts([a], {BTCUSDT: 121}, T + 2 * 36e5); assert.equal(r.fired.length, 1); assert.match(r.fired[0].body, /subió a \$120/); assert.equal(a.on, false);
  assert.equal(mk({ln: {t: 1, p: 'x', m: 2}}).ln, undefined); assert.equal(W.alertLvl(mk({ln: undefined}), T), 100);
  assert.equal(W.alertLvl(mk({ln: {t: T, p: 100, m: -1}}), T + 1e6), 100, 'una línea que ya pasó de cero no deja un precio negativo');
});
