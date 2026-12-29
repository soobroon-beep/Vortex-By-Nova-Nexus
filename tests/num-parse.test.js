// Lo que se escribe en las cajas de precio y monto (prefs.js › num). Antes «97,500» se leía como 97.5 al crear una alerta o preparar una orden real.
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path'), P = require('../prefs.js');
test('miles y decimales, como se escriben en México, España y pegados desde un exchange', () => {
  for (const [t, v] of [['97,500', 97500], ['97,500.25', 97500.25], ['1,234,567', 1234567], ['97.500,25', 97500.25], ['1.234.567,8', 1234567.8], ['$1,200', 1200], ['US$ 5,000', 5000], ['1 200', 1200], ['88000.5', 88000.5], ['.5', .5], ['-1,5', -1.5]]) assert.equal(P.num(t), v, t);
});
test('la coma decimal sigue sirviendo', () => { for (const [t, v] of [['97,5', 97.5], ['0,125', .125], ['0,00001', .00001], ['1,2345', 1.2345], ['1.234', 1.234]]) assert.equal(P.num(t), v, t); });
test('con separadores «1.234,56» elegidos en Ajustes, la coma sola es decimal', () => { assert.equal(P.num('97,500', {sep: 'es'}), 97.5); P.now = () => ({sep: 'es'}); assert.equal(P.num('97,500'), 97.5); P.now = () => P.DEF; });
test('lo que no es un número no se adivina', () => { for (const t of ['', 'abc', '12,345.6.7', null, undefined, '--5']) assert.ok(Number.isNaN(P.num(t)), String(t)); });
test('ninguna caja de precio vuelve a cambiar la coma por punto sin más', () => {
  for (const f of ['app.js', 'trade.js', 'sim.js', 'atlas.js', 'atlas-cfg.js']) { const bad = fs.readFileSync(path.join(__dirname, '..', f), 'utf8').split('\n').filter(l => /parseFloat\(String\([^)]*\)\.replace\(',', '\.'\)\)/.test(l) && !l.includes('#olvNew')); assert.deepEqual(bad.map(l => l.slice(0, 80)), [], f); } // #olvNew = nivel de Fibonacci (1,618): ahí la coma siempre es decimal
});
