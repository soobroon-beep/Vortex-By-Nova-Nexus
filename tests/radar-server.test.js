// Radar de Nexus Pixel en el servidor: elige candidatas del Screener y arma el aviso
const test = require('node:test'), assert = require('node:assert');
test('radar del servidor', async () => {
  const R = await import('../worker/radar-server.mjs');
  const rows = [{symbol: 'AUSDT', sg: {side: 'buy', score: 5, ago: 0}}, {symbol: 'BUSDT', sg: {side: 'sell', score: 2, ago: 0}}, {symbol: 'CUSDT', sg: {side: 'buy', score: 4, ago: 3}}, {symbol: 'DUSDT', sg: {side: 'buy', score: 4, ago: 1, range: true}}];
  assert.deepStrictEqual(R.pickCands(rows).map(r => r.symbol), ['AUSDT']);
  const t = R.opText({symbol: 'SOLUSDT', side: 'buy', tf: '4h', v: 'fuerte', entry: 150, stop: 140, target: 170, ai: 82, why: 'Rompe estructura'});
  assert.match(t.title, /Gran oportunidad · SOL LONG 4h/); assert.match(t.body, /confianza IA 82%/);
  const kv = {m: {}, get: async (k) => kv.m[k] ? JSON.parse(kv.m[k]) : null, put: async (k, v) => { kv.m[k] = v; }};
  const st = await R.loadState({KV: kv}); assert.strictEqual(st.min, 70); assert.ok(Array.isArray(st.log));
});

test('radar: una señal nueva de la misma moneda se vuelve a analizar; la ya juzgada o vigente no', async () => {
  const R = await import('../worker/radar-server.mjs');
  const H = 36e5, now = 1000 * H + 6e4, row = {symbol: 'SOLUSDT', sg: {side: 'buy', score: 4, ago: 0}}, st = {seen: {}, log: []};
  st.seen[R.seenKey(row, '1h', now)] = now;
  assert.strictEqual(R.freshCands([row], '1h', st, now).length, 0);
  assert.strictEqual(R.freshCands([{symbol: 'SOLUSDT', sg: {side: 'buy', score: 4, ago: 1}}], '1h', st, now + H).length, 0, 'la misma vela un turno después');
  assert.strictEqual(R.freshCands([row], '1h', st, now + 3 * H).length, 1, 'señal nueva horas después');
  st.log = [{symbol: 'SOLUSDT', tf: '1h', side: 'buy', at: now}];
  assert.strictEqual(R.freshCands([row], '1h', st, now + 3 * H).length, 0, 'ya hay una oportunidad vigente');
});

test('radar: si Pollinations no contesta, opina la IA gratis', async () => {
  const R = await import('../worker/radar-server.mjs'), prev = globalThis.fetch;
  globalThis.fetch = async () => ({ok: false, status: 402});
  try {
    const free = async () => ({text: '{"veredicto":"buena","confianza":75}'});
    assert.strictEqual((await R.ask({sys: 's', user: 'u'}, 'sk_x', free)).conf, 75);
    assert.strictEqual((await R.ask({sys: 's', user: 'u'}, '', free)).v, 'buena');
    assert.strictEqual(await R.ask({sys: 's', user: 'u'}, '', async () => null), null);
  } finally { globalThis.fetch = prev; }
});
