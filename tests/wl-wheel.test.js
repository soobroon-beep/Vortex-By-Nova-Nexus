/* Ruleta de Mi seguimiento: orden de la lista y física del gesto (sin pantalla). El gesto completo: tests/e2e/ruleta.js */
const {test} = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const W = require('../wl-wheel.js'), root = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(root, f), 'utf8');
test('mismo orden que Mi seguimiento: sin sección primero y luego cada sección, también las plegadas', () => {
  assert.deepEqual(W.order(['A', 'B', 'C', 'D', 'E'], [{id: 'y', collapsed: true}, {id: 'x'}], {A: 'x', C: 'y', E: 'x'}), ['B', 'D', 'C', 'A', 'E']);
  assert.deepEqual(W.order([], [], {}), []); assert.deepEqual(W.order(['A'], null, null), ['A']);
});
test('al soltar cae en una moneda de la lista y un gesto corto y rápido avanza al menos una', () => {
  assert.equal(W.land(3.1, 0, 3, 10), 3); assert.equal(W.land(3.6, 0, 3, 10), 4); assert.equal(W.land(3.1, .004, 3, 10), 4); assert.equal(W.land(2.9, -.004, 3, 10), 2);
  assert.equal(W.land(3.2, -.0035, 3, 10), 3, 'si regresaste el dedo, no avanza'); assert.equal(W.land(8, 1, 3, 10), 9); assert.equal(W.land(0, -1, 0, 10), 0); assert.equal(W.land(0, 0, 0, 1), 0);
});
test('en los extremos cede menos de una moneda y los topes no brincan', () => {
  for (const o of [.1, 1, 5, 500]) { assert.ok(W.band(-o, 5) > -1 && W.band(-o, 5) < 0); assert.ok(W.band(4 + o, 5) < 5 && W.band(4 + o, 5) > 4); } assert.equal(W.band(2.3, 5), 2.3);
  let last = -1; for (let p = 0; p <= 4; p += .01) { const d = W.detent(p); assert.ok(d >= last - 1e-9 && Math.abs(d - p) < .2); last = d; } assert.equal(W.detent(2), 2);
});
test('hacia la orilla con poco sitio cada moneda pide menos dedo', () => {
  const s = W.steps(860, 900); assert.equal(s.up, W.STEP); assert.ok(s.dn >= 12 && s.dn < W.STEP); const t = W.steps(30, 390); assert.equal(t.up, 12); assert.equal(t.dn, W.STEP);
});
test('el resorte llega sin pasarse y en menos de medio segundo', () => {
  for (const dt of [8.3, 16.7, 40]) { const s = {pos: 0, v: 0}; let t = 0, max = 0; while (!W.spring(s, 1, dt)) { t += dt; max = Math.max(max, s.pos); assert.ok(t < 600); } assert.ok(max <= 1.001); }
});
test('la app la carga, la guarda para abrir sin conexión y la tablet y la PC no la usan', () => {
  const h = read('index.html'), s = read('sw.js'); for (const f of ['wl-wheel.js', 'wl-wheel.css']) { assert.ok(h.includes(f)); assert.ok(s.includes(`'${f}'`)); }
  assert.match(read('app.js'), /CCT_wheelHost = \{\s*view: \(\) => \(isDesktop\(\) \? ''/); assert.match(read('wl-wheel.js'), /classList\.contains\('vx-tab'\)[^\n]*return/);
});
