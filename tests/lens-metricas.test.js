// Nexus Lens: caída máxima en % y desviación a la baja, contra ejemplos hechos a mano
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'lens.js'), 'utf8'), {downside, ddPct} = new Function(src.match(/const downside = [^\n]+/)[0] + '\n' + src.match(/function ddPct[^\n]+/)[0] + '\nreturn {downside, ddPct};')();
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, a + ' ≠ ' + b);
test('caída en % contra el capital que había en ese pico', () => { near(ddPct([100, -550, 5000], 1000), -550 / 1100); near(ddPct([1000, -100, 9000, -500], 1000), -100 / 2000); near(ddPct([10, 20], 1000), 0); assert.ok(Number.isNaN(ddPct([1], 0))); });
test('Sortino: pérdidas iguales ya no dan infinito', () => { near(downside([-100, -100, 300, 300]), Math.sqrt(20000 / 4)); assert.equal(downside([1, 2]), 0); });
