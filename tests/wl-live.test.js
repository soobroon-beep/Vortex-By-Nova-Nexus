const test = require('node:test'), assert = require('node:assert'); const {SRC, change, tailAt, dash} = require('../wl-live.js');
test('cada exchange: identificador, suscripción y lectura del precio', () => {
  assert.deepEqual(SRC.binance.sub(['BTCUSDT'])[0].params, ['btcusdt@miniTicker']);
  assert.deepEqual(SRC.binance.parse({stream: 'btcusdt@miniTicker', data: {e: '24hrMiniTicker', s: 'BTCUSDT', c: '101', o: '100'}}), [{id: 'BTCUSDT', p: 101, o: 100}]);
  assert.match(SRC.binancef.urls[0], /\/market\/stream$/); // Binance Futuros retiró la dirección sin /market
  assert.equal(SRC.bybit.sub(Array.from({length: 23}, (_, i) => 'A' + i)).length, 3); // máx. 10 por mensaje
  const d = SRC.bybitf.parse({topic: 'tickers.ETHUSDT', type: 'delta', data: {symbol: 'ETHUSDT', markPrice: '5'}})[0]; assert.ok(Number.isNaN(d.p)); // aviso parcial sin precio: no inventa
  assert.equal(SRC.okx.id('SOLUSDT'), 'SOL-USDT'); assert.equal(SRC.okxf.id('SOL-USDT'), 'SOL-USDT-SWAP');
  assert.deepEqual(SRC.okx.parse({arg: {channel: 'tickers'}, data: [{instId: 'SOL-USDT', last: '9', open24h: '10'}]}), [{id: 'SOL-USDT', p: 9, o: 10}]);
  assert.equal(SRC.bingxf.sub(['BTC-USDT', 'ETH-USDT']).length, 2);
  assert.deepEqual(SRC.bingxf.parse({dataType: 'BTC-USDT@ticker', data: {e: '24hTicker', s: 'BTC-USDT', c: '5', o: '4'}}), [{id: 'BTC-USDT', p: 5, o: 4}]);
  assert.deepEqual(SRC.bingx.parse({code: 0, timestamp: 1, data: {e: '24hTicker', s: 'BTC-USDT', c: 5, o: 4}}), [{id: 'BTC-USDT', p: 5, o: 4}]); // BingX Spot no manda dataType
  for (const s of Object.values(SRC)) { assert.deepEqual(s.parse({result: null, id: 1}), []); assert.deepEqual(s.parse({event: 'subscribe', arg: {channel: 'tickers'}}), []); }
});
test('cambio de 24 h y parte que cambió', () => {
  assert.equal(change(110, 100).toFixed(2), '10.00'); assert.ok(Number.isNaN(change(1, 0)));
  assert.equal(tailAt('87,642.10', '87,645.10'), 5); assert.equal(tailAt('999.9', '1,000.0'), 0); assert.equal(dash('BTCUSDT'), 'BTC-USDT');
});
