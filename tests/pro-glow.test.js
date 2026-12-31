const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path'), G = require('../pro-glow.js');
const r = {left: 100, right: 200, top: 50, bottom: 80};
test('brillo Pro: distancia al borde', () => { assert.equal(G.away(r, 150, 60), 0); assert.equal(G.away(r, 230, 60), 30); assert.equal(G.away(r, 203, 84), 5); });
test('brillo Pro: enciende poco a poco y se apaga lejos', () => { assert.equal(G.power(0, 40), 1); assert.equal(G.power(40, 40), 0); assert.equal(G.power(90, 40), 0); let a = 1; for (let d = 1; d <= 40; d++) { const p = G.power(d, 40); assert.ok(p <= a); a = p; } });
test('brillo Pro: mira al cursor (0° arriba, 90° derecha)', () => { assert.equal(G.angle(r, 150, 0), 0); assert.equal(G.angle(r, 300, 65), 90); assert.equal(Math.abs(G.angle(r, 150, 200)), 180); assert.equal(G.angle(r, 0, 65), -90); });
test('brillo Pro: siempre el giro corto', () => { assert.equal(G.turn(170, -170), 20); assert.equal(G.turn(-170, 170), -20); for (let i = -900; i < 900; i += 37) assert.ok(Math.abs(G.turn(i, 45)) <= 180); });
test('lo Pro bloqueado ya no lleva galaxia en ningún estilo', () => { for (const f of fs.readdirSync(path.join(__dirname, '..')).filter(f => f.endsWith('.css') && f !== 'pro-glow.css')) assert.ok(!fs.readFileSync(path.join(__dirname, '..', f), 'utf8').includes('gx-lock'), f); });
