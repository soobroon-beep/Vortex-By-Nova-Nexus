const test = require('node:test'), assert = require('node:assert');
const T = require('../tradfi.js'), M = require('../markets.js'), Pine = require('fs').readFileSync(__dirname + '/../pine.js', 'utf8');

test('claves: acciones, índices, forex y materias primas se guardan como SÍMBOLO@yh', () => {
  for (const x of T.CATALOG) { assert.ok(T.valid(x.sym), x.sym); assert.deepStrictEqual(M.parse(x.sym + '@yh'), {sym: x.sym, src: 'yh'}); }
  assert.strictEqual(new Set(T.CATALOG.map(x => x.sym)).size, T.CATALOG.length);
});
test('buscador: nombres en español, inglés y ticker', () => {
  const first = q => T.search(q)[0].sym;
  assert.strictEqual(first('oro'), 'GC=F'); assert.strictEqual(first('gold'), 'GC=F'); assert.strictEqual(first('eurusd'), 'EURUSD=X');
  assert.strictEqual(first('apple'), 'AAPL'); assert.strictEqual(first('spx'), '^GSPC'); assert.ok(T.search('', 'forex').every(x => x.cat === 'forex'));
  assert.strictEqual(T.search('zzzzqq').length, 0);
});
test('forex con más decimales; lo demás usa la regla de la app', () => {
  assert.strictEqual(T.decimals('EURUSD=X', 1.08), 5); assert.strictEqual(T.decimals('USDJPY=X', 150), 3); assert.strictEqual(T.decimals('AAPL', 200), null);
});
test('precios y velas salen del servidor y nunca se sustituyen por un par de cripto', async () => {
  const asked = [];
  T.setFetcher(async u => { asked.push(u); return u.includes('/yhq') ? {q: {AAPL: {p: 110, prev: 100}}} : {cs: []}; });
  const t = await M.tickers(['AAPL@yh']);
  assert.strictEqual(+t['AAPL@yh'].lastPrice, 110); assert.ok(Math.abs(+t['AAPL@yh'].priceChangePercent - 10) < 1e-9);
  await assert.rejects(M.klinesAny('AAPL@yh', '1h', 100));
  await assert.rejects(M.fallbackChain('yh', 'AAPL', '1h', 100));
  assert.ok(asked.every(u => u.startsWith('https://vortex-push.soobroon.workers.dev/yh')));
  assert.deepStrictEqual(await M.klinesBefore('yh', 'AAPL', '1h', Date.now(), 100), []);
  T.setFetcher(null);
});
test('Worker: la última operación se une a su vela, y búsqueda/precio filtran bien', async () => {
  const W = await import('../worker/push-alerts.mjs');
  const res = body => async () => ({ok: true, json: async () => body});
  const t0 = 1700000000 - (1700000000 % 3600), q = {open: [1, 2, 3], high: [2, 3, 4], low: [0.5, 1, 2], close: [2, 3, 3.5], volume: [10, 10, 0]};
  const cs = await W.yhCandles('AAPL', '1h', res({chart: {result: [{timestamp: [t0, t0 + 3600, t0 + 4200], indicators: {quote: [q]}, meta: {}}]}}));
  assert.strictEqual(cs.length, 2); assert.strictEqual(cs[1].c, 3.5); assert.strictEqual(cs[1].h, 4);
  assert.deepStrictEqual(await W.yhQuote('AAPL', res({chart: {result: [{meta: {regularMarketPrice: 5, chartPreviousClose: 4}}]}})), {p: 5, prev: 4});
  const r = await W.yhSearch('x', res({quotes: [{symbol: 'RIVN', quoteType: 'EQUITY', shortname: 'Rivian'}, {symbol: 'BTC-USD', quoteType: 'CRYPTOCURRENCY'}]}));
  assert.deepStrictEqual(r.map(x => x.sym), ['RIVN']);
  for (const s of ['^GSPC@yh', 'EURUSD=X@yh', 'F@yh', 'BTCUSDT', 'BTC-USDT@bingxf']) assert.ok(W.sanAlert({id: 'a', symbol: s, price: 1, dir: 'up'}), s);
  assert.strictEqual(W.sanAlert({id: 'a', symbol: '<x>@yh', price: 1, dir: 'up'}), null);
});
