const test = require('node:test'), assert = require('node:assert/strict'), O = require('../vx-opa.js');
test('opacidad: lugar y fuerza del color', () => {
  assert.deepEqual(O.calc(65, 0, 100), {p: .65, a: .65}); assert.deepEqual(O.calc(30, 0, 60), {p: .5, a: .3}); assert.deepEqual(O.calc(150, 0, 300), {p: .5, a: 1});
  assert.deepEqual(O.calc(80, 0, 100, true), {p: .8, a: .2}); assert.deepEqual(O.calc(500, 0, 100), {p: 1, a: 1}); assert.deepEqual(O.calc(5, 5, 5), {p: 0, a: .05});
});
test('opacidad: qué ajustes la usan', () => {
  const y = (t, v, o = {}) => O.match({type: 'int', title: t, ...o}, v);
  for (const t of ['Opacidad (%)', 'Opacidad del cursor (%)', 'Volume Profile · opacidad %', 'Zone Opacity']) assert.ok(y(t, 50), t);
  assert.equal(y('Box Transparency', 90).inv, true); assert.equal(y('Opacidad (%)', 28).inv, false); assert.deepEqual(y('Soporte · opacidad %', 100, {min: 0, max: 300}), {min: 0, max: 300, step: 1, inv: false});
  for (const [i, v] of [[{type: 'int', title: 'Período'}, 20], [{type: 'float', title: 'Opacity'}, .5], [{type: 'float', title: 'Opacity', min: 0, max: 1}, .5], [{type: 'int', title: 'Opacity', max: 255}, 300], [{type: 'string', title: 'Opacidad'}, 'x'], [{type: 'int', title: 'Opacidad', options: [10, 20]}, 10], [{type: 'bool', title: 'Usar opacidad'}, true]]) assert.equal(O.match(i, v), null, i.title + i.type);
});
test('opacidad: conserva los datos con los que cada ventana la escucha y no deja pasar código', () => {
  const h = O.html({v: 40, c: '#089981', attrs: 'data-k="x" data-part="o"', label: '<b>"a"'}); assert.match(h, /<input type="range" min="0" max="100" step="1" value="40" data-k="x" data-part="o"/); assert.ok(!h.includes('<b>"a"')); assert.match(h, /aria-valuetext="40 %"/);
});
test('ajustes de indicadores: 1 % en 1 % va y vuelve exacto en el color', () => { const S = require('../pine-settings.js'); for (let p = 0; p <= 100; p++) assert.equal(S.hexOf(S.joinHex('#089981', p)).op, p); });
