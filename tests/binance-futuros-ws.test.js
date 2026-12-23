const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
/* Desde el 23-abr-2026 Binance Futuros solo manda velas, operaciones, precios y liquidaciones por la ruta /market. */
test('ninguna conexión usa la dirección retirada de Binance Futuros', () => {
  const root = path.join(__dirname, '..');
  for (const f of ['app.js', 'liq-live.js', 'wl-live.js']) {
    const u = fs.readFileSync(path.join(root, f), 'utf8').match(/wss:\/\/fstream\.binance\.com[^\s'"`]*/g) || [];
    assert.ok(u.length, f + ' tiene su conexión'); for (const x of u) assert.match(x, /fstream\.binance\.com\/market\//, f + ': ' + x);
  }
});
