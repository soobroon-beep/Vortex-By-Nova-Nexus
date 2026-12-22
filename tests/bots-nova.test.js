'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), {change} = require('../scripts/bots-nova.js');
test('crea los 3 bots una sola vez y borra solo los 3 elegidos', () => {
  const S = {bots: [{id: 'a', preset: 'safe1h', name: 'Seguro 1h'}, {id: 'b', preset: 'safe4h', name: 'Seguro 4h'}, {id: 'c', name: 'Rebote BB en rango 4h'}, {id: 'd', name: 'Nova Nexus · Señales iA 2.7 · bot'}, {id: 'e', preset: 'nova27x1h', name: 'Nova Nexus v2.7 · 1h cortos'}, {id: 'f', preset: 'pachita', name: 'Pachita'}]};
  const r = change(S, 1e12); assert.deepEqual(r.gone.map(b => b.id), ['a', 'c', 'd']); assert.deepEqual(S.bots.map(b => b.name), ['Seguro 4h', 'Nova Nexus v2.7 · 1h cortos', 'Pachita', 'Nova 15 minutos', 'Nova 1 hora', 'Nova 4 horas']);
  const r2 = change(S, 2e12); assert.equal(r2.gone.length + r2.made.length, 0);
});
