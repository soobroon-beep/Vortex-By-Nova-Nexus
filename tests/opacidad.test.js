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
test('opacidad: la fila enseña solo el color; el número sale si no es 100 %', () => {
  const a = O.swatch({v: 100, c: '#089981', attrs: 'data-k="x" data-part="o"'}, 'data-k="x" data-part="c"'), b = O.swatch({v: 40, c: '#089981'}, ''), c = O.swatch({v: null, c: '#089981'}, '');
  assert.match(a, /<input type="color" value="#089981" data-k="x" data-part="c">/); assert.match(a, /<input type="range" hidden min="0" max="100" step="1" value="100" data-k="x" data-part="o"/); assert.ok(!a.includes('data-t>') && a.includes('<em></em>')); assert.match(b, /<em>40 %<\/em>/); assert.ok(!c.includes('type="range"'));
  assert.match(O.chip({v: 80, inv: true, attrs: 'data-k="t"'}), />80 %<\/button><input type="range" hidden .*data-k="t".*data-inv>/);
});
test('dibujos: opacidad de línea y de texto en todos; de fábrica no se guarda', () => {
  const C = require('../draw-cfg.js'); for (const t of Object.keys(C.SCHEMA)) { const d = {type: t}; if (t === 'emoji') { assert.equal(C.get(d, 'ca'), undefined); continue; } if (t === 'highlighter') continue; assert.equal(C.get(d, t === 'brush' ? 'op' : 'ca'), 100, t); if (t !== 'brush') assert.deepEqual([C.set(d, 'ca', 40), C.set({type: t, o: {ca: 40}}, 'ca', 100)], [{ca: 40}, null]); assert.ok(!C.schema(d).some(f => f.k === 'ca' || f.k === 'ta')); }
  assert.deepEqual(C.sanitize({ca: 40, ta: 60, ba: 20}), {ca: 40, ta: 60, ba: 20});
});
