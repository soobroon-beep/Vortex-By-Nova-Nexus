// Avisos a todos los dispositivos de una cuenta (worker/push-alerts.mjs): las alertas de la cuenta llegan a cada uno, nunca a otra cuenta, sin repetir.
const test = require('node:test'), assert = require('node:assert'), {DatabaseSync} = require('node:sqlite'), FB = require('./fb-token-helper.js'), {subtle} = globalThis.crypto;
const memKV = () => { const m = new Map(); return {m, get: async (k, t) => { const v = m.get(k); return v == null ? null : t === 'json' ? JSON.parse(v) : v; }, put: async (k, v) => { m.set(k, v); }, delete: async k => { m.delete(k); }}; };
const memD1 = () => { const db = new DatabaseSync(':memory:'), stmt = (q, a = []) => ({bind: (...x) => stmt(q, x), first: async () => db.prepare(q).get(...a) || null, all: async () => ({results: db.prepare(q).all(...a)}), run: async () => ({meta: {changes: db.prepare(q).run(...a).changes}}), _x: () => (db.prepare(q).run(...a), {})}); return {db, prepare: q => stmt(q), batch: async l => l.map(s => s._x())}; };
const id = n => 'dev_' + String(n).padStart(20, '0'), A = 'CuentaA12345', Z = 'CuentaZ12345', al = (i, p, o) => ({id: i, symbol: 'BTCUSDT', on: true, price: p, dir: 'up', notify: 'both', ...o});
const HOOK = 'https://discord.com/api/webhooks/1/abc';
async function world(kv) {
  const w = await import('../worker/push-alerts.mjs'), env = kv ? {KV: memKV()} : {KV: memKV(), DB: memD1()}, X = {w, env, got: [], dc: 0, st: {}, price: 90}, real = globalThis.fetch;
  globalThis.fetch = FB.withJwks(async u => { u = String(u); if (u.includes('fcm.googleapis.com')) { const n = u.split('/').pop(), s = X.st[n] || 201; if (s === 201) X.got.push(n); return new Response('', {status: s}); } if (u.includes('discord.com')) { X.dc++; return new Response(null, {status: 204}); } if (u.includes('/ticker/price')) return new Response(JSON.stringify([{symbol: 'BTCUSDT', price: String(X.price)}])); return new Response('{}', {status: 404}); });
  const kp = await subtle.generateKey({name: 'ECDH', namedCurve: 'P-256'}, true, ['deriveBits']), keys = {p256dh: Buffer.from(await subtle.exportKey('raw', kp.publicKey)).toString('base64url'), auth: Buffer.alloc(16, 7).toString('base64url')};
  X.sub = n => ({endpoint: 'https://fcm.googleapis.com/fcm/send/' + n, keys});
  X.call = async (path, b) => { const r = await w.default.fetch(new Request('https://x.workers.dev' + path, {method: 'POST', headers: {origin: 'https://vortex-nexus.pages.dev', 'cf-connecting-ip': '1.1.1.1'}, body: JSON.stringify(b)}), env); return {status: r.status, ...(await r.json())}; };
  X.sync = async (n, uid, o) => X.call('/sync', {id: id(n), sub: X.sub('e' + n), move: {on: false}, uid, idToken: await FB.mint(uid), ...o}); X.dev = async n => (await import('../worker/devstore.mjs')).storeOf(env).get(id(n));
  X.tick = () => w.tick(env, Date.now()); X.end = () => { globalThis.fetch = real; }; return X;
}
for (const kv of [false, true]) test(`una alerta nueva llega a los demás dispositivos de la cuenta, no a otras cuentas, y Discord sale una vez (${kv ? 'KV' : 'D1'})`, async () => {
  const X = await world(kv); try {
    const dc = {dc: {on: true, price: true, ind: true}, dcUrl: HOOK};
    for (const n of [1, 2, 3]) assert.strictEqual((await X.sync(n, A, {arev: 10, alerts: [], ...dc})).status, 200); await X.sync(9, Z, {arev: 99, alerts: []});
    const r = await X.sync(1, A, {arev: 11, alerts: [al('a1', 100)], ...dc}); assert.strictEqual(r.n, 3);
    for (const n of [2, 3]) assert.deepStrictEqual((await X.dev(n)).alerts.map(a => a.id), ['a1']); assert.deepStrictEqual((await X.dev(9)).alerts, [], 'otra cuenta no la ve');
    X.price = 101; await X.tick(); await X.tick(); assert.deepStrictEqual(X.got.sort(), ['e1', 'e2', 'e3']); assert.strictEqual(X.dc, 1, 'Discord es de la cuenta: un solo mensaje');
    const b = await X.sync(2, A, {arev: 11, since: 1, alerts: [al('a1', 100)]}); assert.deepStrictEqual(b.back.map(a => a.id), ['a1'], 'al abrir se entera de que ya se disparó'); assert.strictEqual((await X.dev(1)).alerts[0].on, false, 'y no la vuelve a encender en los demás');
  } finally { X.end(); }
});
test('un dispositivo que despierta con datos viejos, o que aún no lee la cuenta, no pisa las alertas', async () => {
  const X = await world(); try {
    await X.sync(1, A, {arev: 10, alerts: []}); await X.sync(2, A, {arev: 10, alerts: []}); await X.sync(1, A, {arev: 20, alerts: [al('n', 100)]});
    for (const arev of [10, 0]) { const r = await X.sync(2, A, {arev, alerts: []}); assert.strictEqual(r.hold, true); for (const n of [1, 2]) assert.deepStrictEqual((await X.dev(n)).alerts.map(a => a.id), ['n']); }
    await X.sync(2, A, {arev: 21, alerts: []}); for (const n of [1, 2]) assert.deepStrictEqual((await X.dev(n)).alerts, [], 'con la última versión, borrarla sí vale en todos');
    await X.sync(1, A, {alerts: [al('v', 5)]}); assert.deepStrictEqual((await X.dev(1)).alerts.map(a => a.id), ['v'], 'una app anterior (sin arev) sigue como siempre'); assert.deepStrictEqual((await X.dev(2)).alerts, []);
  } finally { X.end(); }
});
test('/acct: comparte sin registrar, solo con sesión verificada; el disparo se avisa una vez', async () => {
  const X = await world(); try {
    await X.sync(1, A, {arev: 10, alerts: []}); await X.sync(9, Z, {arev: 10, alerts: []});
    assert.strictEqual((await X.call('/acct', {arev: 50, uid: A, alerts: [al('x', 100)]})).status, 401); assert.deepStrictEqual((await X.dev(1)).alerts, []);
    const idToken = await FB.mint(A), r = await X.call('/acct', {arev: 11, idToken, alerts: [al('x', 100)], move: {on: false}}); assert.strictEqual(r.n, 1); assert.deepStrictEqual((await X.dev(1)).alerts.map(a => a.id), ['x']); assert.deepStrictEqual((await X.dev(9)).alerts, []);
    const f = al('x', 100, {on: false, firedAt: Date.now(), firedPrice: 101}); await X.call('/acct', {arev: 12, since: r.now, idToken, alerts: [f], move: {on: false}}); await X.call('/acct', {arev: 13, since: r.now, idToken, alerts: [f], move: {on: false}}); X.price = 105; await X.tick(); assert.deepStrictEqual(X.got, ['e1']);
    const old = al('y', 100, {on: false, firedAt: Date.now() - 36e5, firedPrice: 101}); await X.call('/acct', {arev: 14, since: r.now, idToken, alerts: [f, old], move: {on: false}}); assert.strictEqual(X.got.length, 1, 'un disparo viejo no se avisa tarde');
    await X.call('/acct', {arev: 15, since: r.now, idToken, priceOn: false, alerts: [al('w', 100)], move: {on: false}}); assert.strictEqual((await X.dev(1)).priceOn, false, 'apagar un tipo de aviso vale en toda la cuenta');
  } finally { X.end(); }
});
test('alertas con indicador: no se repite la vela que el servidor ya revisó', async () => {
  const X = await world(); try {
    const I = o => ({id: 'i1', symbol: 'BTCUSDT', interval: '1h', src: 'std', spec: {c: 'rsi_up'}, label: 'RSI', repeat: 'every', on: true, lastBar: 100, firedAt: 0, notify: 'app', ...o});
    await X.sync(1, A, {arev: 10, ind: [I()]}); const r = await X.sync(2, A, {arev: 10, ind: [I()]});
    await X.sync(1, A, {arev: 11, since: r.now, ind: [I({lastBar: 200, firedAt: Date.now(), firedInfo: '99'})]}); assert.deepStrictEqual(X.got, ['e2']);
    await X.sync(1, A, {arev: 12, since: r.now, ind: [I({lastBar: 200, firedAt: Date.now() + 18e4, firedInfo: '99'})]}); assert.strictEqual(X.got.length, 1);
  } finally { X.end(); }
});
test('trades abiertos: pasan a los demás solo con el exchange leído; mientras carga no se borran', async () => {
  const X = await world(); try {
    const t = {id: 'BTC-l', k: 'BTCUSDT@binancef', b: 'BTC', side: 1, entry: 100, lev: 5, tp: 0, sl: 0, liq: 0, lv: []}; await X.sync(1, A, {arev: 10}); await X.sync(2, A, {arev: 10});
    await X.sync(1, A, {arev: 11, trOk: 1, trades: [t]}); assert.strictEqual((await X.dev(2)).trades.length, 1); await X.sync(2, A, {arev: 11, trOk: 0, trades: []}); assert.strictEqual((await X.dev(2)).trades.length, 1); assert.strictEqual((await X.dev(1)).trades.length, 1);
    await X.sync(1, A, {arev: 11, trOk: 1, trades: []}); assert.strictEqual((await X.dev(2)).trades.length, 0, 'cerrado en uno, cerrado en todos');
  } finally { X.end(); }
});
test('una suscripción caducada o rechazada pide una nueva; la prueba llega a toda la cuenta', async () => {
  const X = await world(); try {
    await X.sync(1, A, {arev: 10, alerts: []}); await X.sync(2, A, {arev: 10, alerts: []}); const r0 = await X.call('/test', {id: id(1), all: true}); assert.strictEqual(r0.n, 2); assert.deepStrictEqual(X.got.sort(), ['e1', 'e2']);
    X.st.e2 = 410; await X.sync(1, A, {arev: 11, alerts: [al('q', 100)]}); X.price = 101; await X.tick(); assert.strictEqual(await X.dev(2), null);
    assert.strictEqual((await X.sync(2, A, {arev: 11, had: true})).renew, true); assert.strictEqual(await X.dev(2), null); await X.sync(2, A, {arev: 11, had: false, sub: X.sub('e2b')}); assert.strictEqual((await X.dev(2)).sub.endpoint.split('/').pop(), 'e2b');
    X.st.e1 = 403; X.price = 90; await X.sync(1, A, {arev: 12, alerts: [al('r', 100)]}); X.price = 101; await X.tick(); assert.ok(await X.dev(1), 'un 403 no borra el registro'); assert.strictEqual((await X.sync(1, A, {arev: 12, had: true})).renew, true); const n = await X.sync(1, A, {arev: 12, had: false, sub: X.sub('e1b')}); assert.ok(!n.renew); assert.ok(!(await X.sync(1, A, {arev: 12, had: true, sub: X.sub('e1b')})).renew, 'renovada: no lo vuelve a pedir');
  } finally { X.end(); }
});
