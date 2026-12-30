const test = require('node:test'), assert = require('node:assert/strict'), L = require('../vx-live.js');
test('en vivo: un color se desliza por en medio y termina exacto', () => {
  let st = '#000000', vis = []; for (let i = 0; i < 60; i++) { const r = L.step(st, '#ff8000', .15); st = r[0]; vis.push(r[1]); if (r[2]) break; }
  assert.equal(vis.at(-1), '#ff8000'); assert.ok(vis.length > 8 && vis.length < 50); const R = vis.map(c => L.parse(c)[0]); assert.ok(R.every((v, i) => !i || v >= R[i - 1]), 'sin brincos hacia atrás');
});
test('en vivo: opacidad, números, rgba de los scripts y valores que no se pueden mezclar', () => {
  assert.equal(L.step('#08998180', '#089981', .5)[1], '#089981c0'); assert.deepEqual(L.step(100, 0, .5), [50, 50, false]); assert.deepEqual(L.step(100, 100, .5), [100, 100, true]);
  assert.equal(L.step('rgba(0,0,0,1.000)', 'rgba(100,0,0,0.000)', .5)[1], 'rgba(50,0,0,0.500)'); assert.deepEqual(L.step('', '#ffffff', .5).slice(1), ['#ffffff', true]); assert.deepEqual(L.step('#ffffff', '', .5).slice(1), ['', true]);
});
test('en vivo: 6 dígitos cuando es sólido (quien lo usa para calcular el contraste lo necesita así)', () => { assert.match(L.step('#101010', '#f0f0f0', .3)[1], /^#[0-9a-f]{6}$/); });
