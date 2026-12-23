// Pruebas del Worker de notificaciones push (worker/push-alerts.mjs): cifrado Web Push, firma VAPID, lógica de alertas y ronda programada.
const test = require('node:test'), assert = require('node:assert');
const {subtle} = globalThis.crypto;
const W = () => import('../worker/push-alerts.mjs');

async function fakeBrowserSub(b64u) { // lo que genera el navegador al suscribirse: par ECDH P-256 + secreto de 16 bytes
  const kp = await subtle.generateKey({name: 'ECDH', namedCurve: 'P-256'}, true, ['deriveBits']);
  const auth = globalThis.crypto.getRandomValues(new Uint8Array(16));
  return {kp, auth, sub: {endpoint: 'https://fcm.googleapis.com/fcm/send/abc', keys: {p256dh: b64u(await subtle.exportKey('raw', kp.publicKey)), auth: b64u(auth)}}};
}
async function hk(salt, ikm, info, len) { const k = await subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']); return new Uint8Array(await subtle.deriveBits({name: 'HKDF', hash: 'SHA-256', salt, info}, k, len * 8)); }
async function decrypt(body, kp, auth) { // descifrado del lado del navegador (RFC 8291), escrito aparte para comprobar el cifrado
  const e = new TextEncoder(), salt = body.slice(0, 16), rs = new DataView(body.buffer, body.byteOffset + 16, 4).getUint32(0), idlen = body[20], asPub = body.slice(21, 21 + idlen), ct = body.slice(21 + idlen);
  assert.strictEqual(rs, 4096); assert.strictEqual(idlen, 65);
  const uaPub = new Uint8Array(await subtle.exportKey('raw', kp.publicKey));
  const asKey = await subtle.importKey('raw', asPub, {name: 'ECDH', namedCurve: 'P-256'}, false, []);
  const shared = new Uint8Array(await subtle.deriveBits({name: 'ECDH', public: asKey}, kp.privateKey, 256));
  const info = new Uint8Array([...e.encode('WebPush: info\0'), ...uaPub, ...asPub]);
  const ikm = await hk(auth, shared, info, 32), cek = await hk(salt, ikm, e.encode('Content-Encoding: aes128gcm\0'), 16), nonce = await hk(salt, ikm, e.encode('Content-Encoding: nonce\0'), 12);
  const pt = new Uint8Array(await subtle.decrypt({name: 'AES-GCM', iv: nonce}, await subtle.importKey('raw', cek, 'AES-GCM', false, ['decrypt']), ct));
  assert.strictEqual(pt[pt.length - 1], 2, 'delimitador del último registro');
  return new TextDecoder().decode(pt.slice(0, -1));
}
function memKV() { const m = new Map(); return {m, get: async (k, t) => { const v = m.get(k); return v == null ? null : t === 'json' ? JSON.parse(v) : v; }, put: async (k, v) => { m.set(k, v); }, delete: async k => { m.delete(k); }}; }

test('cifra el aviso de forma que el navegador lo puede descifrar (aes128gcm)', async () => {
  const w = await W(), f = await fakeBrowserSub(w.b64u), msg = JSON.stringify({title: 'VORTEX · Alerta', body: 'BTC subió a $100,000.00 ñ ✅'});
  const body = await w.encryptPayload(f.sub, msg);
  assert.strictEqual(await decrypt(body, f.kp, f.auth), msg);
});

test('la cabecera VAPID es un JWT ES256 válido para el servicio push', async () => {
  const w = await W(), kp = await subtle.generateKey({name: 'ECDSA', namedCurve: 'P-256'}, true, ['sign', 'verify']);
  const v = {pub: w.b64u(await subtle.exportKey('raw', kp.publicKey)), jwk: await subtle.exportKey('jwk', kp.privateKey)};
  const h = await w.vapidHeader('https://fcm.googleapis.com/fcm/send/abc', v, 1700000000000);
  const m = /^vapid t=([\w-]+)\.([\w-]+)\.([\w-]+), k=([\w-]+)$/.exec(h); assert.ok(m, h); assert.strictEqual(m[4], v.pub);
  const claims = JSON.parse(new TextDecoder().decode(w.unb64u(m[2])));
  assert.strictEqual(claims.aud, 'https://fcm.googleapis.com'); assert.strictEqual(claims.exp, 1700000000 + 43200); assert.match(claims.sub, /^https:\/\//);
  const ok = await subtle.verify({name: 'ECDSA', hash: 'SHA-256'}, kp.publicKey, w.unb64u(m[3]), new TextEncoder().encode(m[1] + '.' + m[2]));
  assert.ok(ok, 'firma verificable con la clave pública');
});

test('alertas: misma lógica que la app (una vez, cada vez, cruce ascendente, vencimiento y Discord)', async () => {
  const w = await W(), now = 1e12;
  const A = [
    {id: 'a1', symbol: 'BTCUSDT', on: true, price: 100, dir: 'up'},
    {id: 'a2', symbol: 'ETHUSDT', on: true, price: 50, dir: 'down', repeat: 'every'},
    {id: 'a3', symbol: 'SOLUSDT', on: true, price: 10, dir: 'up', cond: 'up', repeat: 'every'},
    {id: 'a4', symbol: 'XRPUSDT', on: true, price: 1, dir: 'up', exp: now - 1},
    {id: 'a5', symbol: 'BNBUSDT', on: true, price: 5, dir: 'up', notify: 'discord'},
    {id: 'a6', symbol: 'ADAUSDT', on: true, price: 5, dir: 'up'}
  ].map(w.sanAlert);
  const r = w.evalAlerts(A, {BTCUSDT: 101, ETHUSDT: 49, SOLUSDT: 11, XRPUSDT: 2, BNBUSDT: 6, ADAUSDT: 4}, now);
  assert.deepStrictEqual(r.fired.map(x => x.tag), ['al-a1', 'al-a2', 'al-a3']);
  assert.match(r.fired[0].body, /^BTC subió a \$100\.00 \(ahora \$101\.00\)/);
  assert.strictEqual(A[0].on, false); assert.strictEqual(A[0].firedAt, now); assert.strictEqual(A[0].firedPrice, 101);
  assert.strictEqual(A[1].on, true); assert.strictEqual(A[1].dir, 'up'); // cruce normal «cada vez»: ahora vigila el sentido contrario
  assert.strictEqual(A[2].wait, true); // ascendente «cada vez»: espera a que el precio regrese
  assert.strictEqual(A[3].on, false); assert.strictEqual(A[3].expired, true);
  assert.strictEqual(A[4].on, false); // se cumple pero el aviso va solo a Discord
  assert.strictEqual(A[5].on, true);
  const r2 = w.evalAlerts(A, {SOLUSDT: 11}, now + 1); assert.strictEqual(r2.fired.length, 0); // sigue arriba: no repite
  w.evalAlerts(A, {SOLUSDT: 9}, now + 2); assert.ok(!A[2].wait);
  assert.strictEqual(w.evalAlerts(A, {SOLUSDT: 12}, now + 3).fired.length, 1);
  assert.strictEqual(w.evalAlerts([w.sanAlert({id: 'z', symbol: 'BTCUSDT', price: 1, dir: 'up'})], {BTCUSDT: 2}, now, false).fired.length, 0); // avisos de precio apagados
});

test('rechaza alertas de indicador y datos inválidos', async () => {
  const w = await W();
  assert.strictEqual(w.sanAlert({id: 'x', symbol: 'BTCUSDT', kind: 'ind', price: 1, dir: 'up'}), null);
  assert.strictEqual(w.sanAlert({id: 'x', symbol: 'btc', price: 1, dir: 'up'}), null);
  assert.strictEqual(w.sanAlert({id: 'x', symbol: 'BTCUSDT', price: -1, dir: 'up'}), null);
});

test('movimientos bruscos: 5 min y 1 h, con enfriamiento de 15 min', async () => {
  const w = await W(), last = {}, now = 1e12;
  const flat = Array(61).fill(100);
  assert.strictEqual(w.moveCheck('BTCUSDT', flat, 2, last, now).length, 0);
  const pump = [...Array(56).fill(100), 100, 100, 101, 102, 103]; // +3 % en 5 min
  const m = w.moveCheck('BTCUSDT', pump, 2, last, now); assert.strictEqual(m.length, 1); assert.match(m[0].body, /^BTC sube 3\.0% en 5 min/); assert.strictEqual(m[0].tag, 'mv-BTCUSDT-up');
  assert.strictEqual(w.moveCheck('BTCUSDT', pump, 2, last, now + 60000).length, 0, 'enfriamiento');
  assert.strictEqual(w.moveCheck('BTCUSDT', pump, 2, last, now + 16 * 60000).length, 1);
  const slow = Array.from({length: 61}, (_, i) => 100 - i * 0.1); // −6 % en 1 h, poco en 5 min
  const s = w.moveCheck('ETHUSDT', slow, 2, {}, now); assert.strictEqual(s.length, 1); assert.match(s[0].body, /cae 6\.0% en 1 h/);
});

test('sincronizar: la app gana salvo que el servidor haya disparado después de la última sincronización', async () => {
  const w = await W();
  const server = [{id: 'a', firedAt: 500, on: false}, {id: 'b', firedAt: 100, on: false}];
  const r = w.mergeAlerts([{id: 'a', firedAt: 0, on: true}, {id: 'b', firedAt: 0, on: true}], server, 200);
  assert.deepStrictEqual(r.alerts.map(a => a.on), [false, true]); // «a» la disparó el servidor después; «b» la reactivaste tú
  assert.deepStrictEqual(r.back.map(a => a.id), ['a']);
});

test('ronda programada: avisa una vez, guarda el estado y borra suscripciones vencidas', async () => {
  const w = await W(), KV = memKV(), env = {KV}, f = await fakeBrowserSub(w.b64u), g = await fakeBrowserSub(w.b64u);
  const ID = 'dev_aaaaaaaaaaaaaaaaaaaa', ID2 = 'dev_bbbbbbbbbbbbbbbbbbbb';
  const call = (path, body, origin = 'https://soobroon-beep.github.io') => w.default.fetch(new Request('https://x.workers.dev' + path, {method: 'POST', headers: {origin}, body: JSON.stringify(body)}), env).then(r => r.json().then(j => ({status: r.status, j})));
  assert.strictEqual((await call('/sync', {id: ID, sub: f.sub}, 'https://evil.example')).status, 403);
  assert.strictEqual((await call('/sync', {id: ID, sub: f.sub, alerts: [{id: 'a1', symbol: 'BTCUSDT', on: true, price: 100, dir: 'up'}], move: {on: false}})).status, 200);
  await call('/sync', {id: ID2, sub: {...g.sub, endpoint: 'https://fcm.googleapis.com/fcm/send/gone'}, alerts: [{id: 'b1', symbol: 'BTCUSDT', on: true, price: 100, dir: 'up'}], move: {on: false}});
  const pushes = [], realFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    url = String(url);
    if (url.includes('/api/v3/ticker/price')) return new Response(JSON.stringify([{symbol: 'BTCUSDT', price: '105'}]));
    if (url.includes('fcm.googleapis.com')) { pushes.push({url, init}); return new Response('', {status: url.endsWith('gone') ? 410 : 201}); }
    throw new Error('fetch inesperado ' + url);
  };
  try {
    const r = await w.tick(env, 1e12);
    assert.deepStrictEqual({devices: r.devices, sent: r.sent, gone: r.gone, errors: r.errors}, {devices: 2, sent: 1, gone: 1, errors: 0}); // sent = avisos aceptados por el servicio push
    const p = pushes.find(x => x.url.endsWith('/abc'));
    assert.strictEqual(p.init.headers['content-encoding'], 'aes128gcm'); assert.match(p.init.headers.authorization, /^vapid t=/);
    const msg = JSON.parse(await decrypt(new Uint8Array(p.init.body), f.kp, f.auth));
    assert.strictEqual(msg.tag, 'al-a1'); assert.match(msg.body, /BTC subió a \$100\.00/);
    assert.strictEqual(JSON.parse(KV.m.get('dev:' + ID)).alerts[0].on, false);
    assert.ok(!KV.m.has('dev:' + ID2)); assert.deepStrictEqual(JSON.parse(KV.m.get('devs')), [ID]);
    pushes.length = 0; assert.strictEqual((await w.tick(env, 1e12 + 60000)).sent, 0); // ya no repite
    const pull = await call('/sync', {id: ID, alerts: [{id: 'a1', symbol: 'BTCUSDT', on: true, price: 100, dir: 'up'}], since: 0});
    assert.strictEqual(pull.j.back[0].on, false); assert.ok(pull.j.now > 0); // la app se entera de que ya se disparó
  } finally { globalThis.fetch = realFetch; }
});

test('/mkt: reenvía datos públicos solo de exchanges permitidos y solo a VORTEX', async () => {
  const w = await W(), env = {KV: memKV()}, realFetch = globalThis.fetch, seen = [];
  globalThis.fetch = async url => { seen.push(String(url)); return new Response(JSON.stringify({code: 0, data: [{symbol: 'BTC-USDT', lastPrice: '1'}]}), {headers: {'content-type': 'application/json'}}); };
  const get = (u, origin = 'https://soobroon-beep.github.io') => w.default.fetch(new Request('https://x.workers.dev/mkt?u=' + encodeURIComponent(u), {headers: {origin}}), env);
  try {
    const ok = await get('https://open-api.bingx.com/openApi/swap/v2/quote/ticker');
    assert.strictEqual(ok.status, 200); assert.strictEqual(ok.headers.get('access-control-allow-origin'), 'https://soobroon-beep.github.io'); assert.strictEqual((await ok.json()).data[0].symbol, 'BTC-USDT');
    assert.strictEqual((await get('https://evil.example/x')).status, 403);
    assert.strictEqual((await get('http://api.kucoin.com/api/v1/market/allTickers')).status, 403);
    assert.strictEqual((await get('https://api.kucoin.com/api/v1/market/allTickers', 'https://evil.example')).status, 403);
    assert.deepStrictEqual(seen, ['https://open-api.bingx.com/openApi/swap/v2/quote/ticker']);
  } finally { globalThis.fetch = realFetch; }
});

test('/sync subOnly: renueva la suscripción sin borrar alertas ni ajustes', async () => {
  const w = await W(), KV = memKV(), env = {KV}, f = await fakeBrowserSub(w.b64u), ID = 'dev_cccccccccccccccccccc';
  const call = body => w.default.fetch(new Request('https://x.workers.dev/sync', {method: 'POST', headers: {origin: 'https://soobroon-beep.github.io'}, body: JSON.stringify(body)}), env).then(r => r.status);
  assert.strictEqual(await call({id: ID, sub: f.sub, subOnly: true}), 404);
  await call({id: ID, sub: f.sub, alerts: [{id: 'a1', symbol: 'BTCUSDT', on: true, price: 100, dir: 'up'}], move: {on: true, pct: 3}});
  assert.strictEqual(await call({id: ID, sub: {...f.sub, endpoint: 'https://fcm.googleapis.com/fcm/send/nuevo'}, subOnly: true}), 200);
  const d = JSON.parse(KV.m.get('dev:' + ID)); assert.strictEqual(d.sub.endpoint, 'https://fcm.googleapis.com/fcm/send/nuevo'); assert.strictEqual(d.alerts[0].id, 'a1'); assert.strictEqual(d.move.on, true);
});

test('/ai: reenvía a Pollinations con la clave de la app, sin que el usuario ponga nada', async () => {
  const w = await W(), env = {KV: memKV(), POLLEN_KEY: 'sk_prueba_secreto_123'} /* la clave ya no va en el código: es un secreto del Worker */, realFetch = globalThis.fetch, seen = [];
  globalThis.fetch = async (url, init) => { seen.push({url: String(url), auth: init && init.headers && init.headers.authorization, body: init && init.body}); return new Response(JSON.stringify({choices: [{message: {content: 'hola'}}]}), {headers: {'content-type': 'application/json'}}); };
  const call = (path, body, origin = 'https://soobroon-beep.github.io') => w.default.fetch(new Request('https://x.workers.dev' + path, {method: body ? 'POST' : 'GET', headers: {origin, 'cf-connecting-ip': '1.2.3.4'}, body: body ? JSON.stringify(body) : undefined}), env);
  try {
    assert.strictEqual((await (await call('/ai/status')).json()).ready, true);
    const r = await call('/ai', {model: 'openai', messages: [{role: 'user', content: 'hola'}], max_tokens: 99999});
    assert.strictEqual(r.status, 200); assert.strictEqual((await r.json()).choices[0].message.content, 'hola');
    const s = seen.find(x => /gen\.pollinations\.ai\/v1\/chat/.test(x.url)); assert.match(s.auth, /^Bearer sk_/); assert.strictEqual(JSON.parse(s.body).max_tokens, 4000); // tope del servidor (subido para que el Laboratorio no corte el código)
    assert.strictEqual((await call('/ai', {messages: []}, 'https://evil.example')).status, 403);
  } finally { globalThis.fetch = realFetch; }
});

test('/ai: un modelo que no es de chat (qwen3guard) se cambia por openai', async () => {
  const w = await W(), env = {KV: memKV(), POLLEN_KEY: 'sk_prueba_secreto_123'} /* la clave ya no va en el código: es un secreto del Worker */, realFetch = globalThis.fetch, seen = [];
  globalThis.fetch = async (url, init) => { seen.push(JSON.parse(init.body).model); return new Response('{}', {headers: {'content-type': 'application/json'}}); };
  try { await w.default.fetch(new Request('https://x.workers.dev/ai', {method: 'POST', headers: {origin: 'https://soobroon-beep.github.io', 'cf-connecting-ip': '9.9.9.9'}, body: JSON.stringify({model: 'qwen/qwen3guard-gen-8b', messages: []})}), env); assert.deepStrictEqual(seen, ['openai']); }
  finally { globalThis.fetch = realFetch; }
});

test('plan Infinity: comprueba el referido de BingX con la API de afiliado (firma HMAC, sin exponer la llave)', async () => {
  const W = await import('../worker/push-alerts.mjs');
  assert.deepEqual(await W.bingxInvite({}, '12345678'), {ok: false, setup: true});
  assert.equal((await W.bingxInvite({BINGX_AGENT_KEY: 'k', BINGX_AGENT_SECRET: 's'}, 'abc')).error, 'UID inválido');
  let url = '', hdr = null;
  const f = async (u, o) => { url = u; hdr = o.headers; return {json: async () => ({code: 0, data: {uid: 12345678, inviteResult: true, deposit: true, trade: false}})}; };
  const r = await W.bingxInvite({BINGX_AGENT_KEY: 'k', BINGX_AGENT_SECRET: 's'}, '12345678', f);
  assert.equal(r.invited, true); assert.equal(hdr['X-BX-APIKEY'], 'k');
  assert.match(url, /inviteRelationCheck\?uid=12345678&timestamp=\d+&signature=[0-9a-f]{64}$/);
  const no = await W.bingxInvite({BINGX_AGENT_KEY: 'k', BINGX_AGENT_SECRET: 's'}, '12345678', async () => ({json: async () => ({code: 0, data: {inviteResult: false}})}));
  assert.equal(no.invited, false);
});

test('IA open source: cada uso con su modelo, Groq primero si hay clave, Cloudflare de respaldo y captura → datos si no hay visión', async () => {
  const W = await import('../worker/push-alerts.mjs'), runs = [];
  const AI = {run: async (m, i) => { runs.push(m); if (/llama-4-scout|mistral-small|gemma-4/.test(m)) throw new Error('sin visión hoy'); return {response: 'respuesta de ' + m}; }};
  const chat = await W.openChain({AI}, 'chat', [{role: 'user', content: 'hola'}]);
  assert.match(chat.text, /gpt-oss-120b/); assert.match(chat.model, /Cloudflare/);
  const code = await W.openChain({AI}, 'code', [{role: 'user', content: 'pine'}]); assert.match(code.text, /qwen2.5-coder/);
  const img = [{role: 'user', content: [{type: 'text', text: 'analiza'}, {type: 'image_url', image_url: {url: 'data:image/png;base64,AAA'}}]}];
  const v = await W.openChain({AI}, 'vision', img); assert.equal(v.image, false); assert.match(v.text, /gpt-oss/);
  let gUrl = ''; const g = await W.openChain({AI, GROQ_KEY: 'gk'}, 'chat', [{role: 'user', content: 'hola'}], {}, async (u) => { gUrl = u; return {ok: true, json: async () => ({choices: [{message: {content: 'desde groq'}}]})}; });
  assert.equal(g.text, 'desde groq'); assert.match(g.model, /Groq/); assert.match(gUrl, /api\.groq\.com/);
  assert.equal(W.aiText({result: {choices: [{message: {content: 'x'}}]}}), 'x');
  // Nexus Pixel: su propia cadena (la que razona), modo JSON en Groq y, si Groq rechaza un parámetro (400), se repite sin él
  W.resetGroqList();
  const bodies = []; const px = await W.openChain({AI, GROQ_KEY: 'gk'}, 'pixel', [{role: 'user', content: '¿cierro mi long?'}], {json: true}, async (u, init) => { if (/\/models$/.test(u)) return {ok: true, json: async () => ({data: [{id: 'qwen/qwen3.8-27b'}, {id: 'openai/gpt-oss-120b'}]})}; const b = JSON.parse(init.body); bodies.push(b); return b.response_format ? {ok: false, status: 400, json: async () => ({})} : {ok: true, json: async () => ({choices: [{message: {content: '<think>mmm</think>{"reply":"ok"}'}}]})}; });
  assert.equal(px.text, '{"reply":"ok"}'); assert.match(px.model, /qwen3\.8-27b · Groq/); assert.equal(bodies[0].reasoning_format, 'hidden'); assert.ok(bodies[0].response_format); assert.ok(!bodies[1].response_format);
  // cupo de Groq agotado (429 en todos) → Gemini gratis con su clave; un aviso de «sin créditos» nunca cuenta como respuesta
  W.resetGroqList(); const seen = [];
  const pg = await W.openChain({GROQ_KEY: 'gk', GEMINI_KEY: 'gm', OPENROUTER_KEY: 'or'}, 'pixel', [{role: 'user', content: 'pon el canal en morado'}], {json: true}, async (u, init) => { seen.push(u); if (/\/models$/.test(u)) return {ok: true, json: async () => ({data: [{id: 'qwen/qwen3.8-27b'}]})}; if (/groq/.test(u)) return {ok: false, status: 429, json: async () => ({})}; if (/googleapis/.test(u)) return {ok: true, json: async () => ({choices: [{message: {content: "You don't have enough credits. Please top up"}}]})}; return {ok: true, json: async () => ({choices: [{message: {content: '{"reply":"listo"}'}}]})}; });
  assert.equal(pg.text, '{"reply":"listo"}'); assert.match(pg.model, /OpenRouter/); assert.ok(seen.some(u => /googleapis/.test(u)));
  assert.deepEqual(W.resolveModels(W.OPEN_AI.pixel.groq, ['qwen/qwen3.6-27b', 'qwen/qwen3.8-27b', 'openai/gpt-oss-120b', 'openai/gpt-oss-safeguard-20b']), ['qwen/qwen3.8-27b', 'openai/gpt-oss-120b']);
  const pxw = await W.openChain({AI}, 'pixel', [{role: 'user', content: 'hola'}]); assert.match(pxw.text, /gpt-oss-120b/);
  assert.deepEqual(W.groqExtra('openai/gpt-oss-120b', 'pixel'), {reasoning_effort: 'medium', include_reasoning: false});
  const AI2 = {run: async m => { if (/llama-4-scout/.test(m)) throw new Error('x'); return {response: 'veo ' + m}; }};
  const see = await W.openChain({AI: AI2}, 'see', img); assert.match(see.text, /gemma-4/);
  assert.ok(W.AI_TASKS.includes('pixel') && W.AI_TASKS.includes('see')); assert.equal(W.aiText({output: [{type: 'message', content: [{text: 'y'}]}]}), 'y');
});

test('Nexus Pixel tiene IA EXCLUSIVA: su Groq y Cerebras van primero; los bots (chat) nunca las usan; sin clave al final', async () => {
  const W = await import('../worker/push-alerts.mjs'); W.resetGroqList();
  const auths = [], urls = [];
  const fx = async (u, init) => { urls.push(u); auths.push((init && init.headers && init.headers.authorization) || '');
    if (/\/models$/.test(u)) return {ok: true, json: async () => ({data: /cerebras/.test(u) ? [{id: 'gpt-oss-120b'}, {id: 'llama-3.3-70b'}] : [{id: 'qwen/qwen3.8-27b'}, {id: 'openai/gpt-oss-120b'}]})};
    return {ok: true, json: async () => ({choices: [{message: {content: '{"reply":"desde ' + u + '"}'}}]})}; };
  const env = {PIXEL_GROQ_KEY: 'pxg', CEREBRAS_KEY: 'cb', GROQ_KEY: 'shared'};
  const px = await W.openChain(env, 'pixel', [{role: 'user', content: 'hola'}], {json: true}, fx);
  assert.match(px.model, /PixelGroq/); assert.equal(auths[auths.length - 1], 'Bearer pxg');
  urls.length = 0; auths.length = 0;
  const bot = await W.openChain(env, 'chat', [{role: 'user', content: 'hola'}], {}, fx);
  assert.match(bot.model, /Groq/); assert.ok(!auths.includes('Bearer pxg') && !auths.includes('Bearer cb'), 'los bots nunca usan la IA de Pixel');
  W.resetGroqList();
  const cb = await W.openChain({CEREBRAS_KEY: 'cb'}, 'pixel', [{role: 'user', content: 'hola'}], {json: true}, async (u, init) => /\/models$/.test(u) ? {ok: true, json: async () => ({data: [{id: 'gpt-oss-120b'}]})} : /cerebras/.test(u) ? {ok: true, json: async () => ({choices: [{message: {content: '{"reply":"cerebras"}'}}]})} : {ok: false, status: 500, json: async () => ({})});
  assert.match(cb.model, /gpt-oss-120b · Cerebras/);
  const anon = await W.openChain({}, 'pixel', [{role: 'user', content: 'hola'}], {}, async (u, init) => { assert.match(u, /text\.pollinations\.ai\/openai/); assert.ok(!init.headers.authorization); return {ok: true, text: async () => JSON.stringify({choices: [{message: {content: 'hola sin clave'}}]})}; });
  assert.equal(anon.text, 'hola sin clave'); assert.match(anon.model, /sin clave/);
  const lim = await W.openChain({}, 'pixel', [{role: 'user', content: 'hola'}], {}, async () => ({ok: true, text: async () => 'Free limit reached. Retry after 9s'}));
  assert.equal(lim, null);
});

test('ronda programada: sigue tus trades abiertos con la app cerrada', async () => {
  const w = await W(), KV = memKV(), env = {KV}, f = await fakeBrowserSub(w.b64u), ID = 'dev_tttttttttttttttttttt';
  const call = body => w.default.fetch(new Request('https://x.workers.dev/sync', {method: 'POST', headers: {origin: 'https://soobroon-beep.github.io'}, body: JSON.stringify(body)}), env);
  await call({id: ID, sub: f.sub, move: {on: false}, trades: [{k: 'BTCUSDT', b: 'BTC', side: 1, entry: 100, lev: 5, sl: 95}], tradeStep: 10});
  assert.strictEqual(JSON.parse(KV.m.get('dev:' + ID)).trades.length, 1);
  let price = '100'; const pushes = [], realFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    url = String(url);
    if (url.includes('/api/v3/ticker/price')) return new Response(JSON.stringify([{symbol: 'BTCUSDT', price}]));
    if (url.includes('fcm.googleapis.com')) { pushes.push(JSON.parse(await decrypt(new Uint8Array(init.body), f.kp, f.auth))); return new Response('', {status: 201}); }
    throw new Error('fetch inesperado ' + url);
  };
  try {
    const t0 = Date.now();
    await w.tick(env, t0); assert.strictEqual(pushes.length, 0); // primera vez: solo toma nota
    price = '102.2'; await w.tick(env, t0 + 60000);
    assert.strictEqual(pushes.length, 1); assert.strictEqual(pushes[0].title, 'VORTEX · Tu trade va ganando'); assert.match(pushes[0].body, /BTC LONG 5x: \+11\.0 %/);
    price = '102.3'; await w.tick(env, t0 + 120000); assert.strictEqual(pushes.length, 1); // mismo escalón: no repite
    price = '95'; await w.tick(env, t0 + 180000); assert.strictEqual(pushes[pushes.length - 1].title, 'VORTEX · Tocó tu stop loss');
    const n = pushes.length; price = '90'; await w.tick(env, t0 + 240000); assert.strictEqual(pushes.length, n); // ya no lo sigue
    // la app ya no ve el trade (se cerró): el servidor lo quita
    await call({id: ID, sub: f.sub, move: {on: false}, trades: []}); assert.strictEqual(JSON.parse(KV.m.get('dev:' + ID)).trades.length, 0);
  } finally { globalThis.fetch = realFetch; }
});

test('/bot-push: avisos de tus bots solo a los celulares de tu cuenta y con la llave correcta', async () => {
  const w = await W(), KV = memKV(), env = {KV, BOT_PUSH_KEY: 'k'.repeat(64)}, f = await fakeBrowserSub(w.b64u), g = await fakeBrowserSub(w.b64u);
  const sync = body => w.default.fetch(new Request('https://x.workers.dev/sync', {method: 'POST', headers: {origin: 'https://soobroon-beep.github.io'}, body: JSON.stringify(body)}), env);
  const FB = require('./fb-token-helper.js'), realFetch0 = globalThis.fetch; globalThis.fetch = FB.withJwks(() => { throw new Error('sin red'); });
  try {
    await sync({id: 'dev_uuuuuuuuuuuuuuuuuuuu', sub: f.sub, move: {on: false}, uid: 'UserAbc1234567', idToken: await FB.mint('UserAbc1234567')});
    await sync({id: 'dev_vvvvvvvvvvvvvvvvvvvv', sub: {...g.sub, endpoint: 'https://fcm.googleapis.com/fcm/send/otro'}, move: {on: false}, uid: 'OtraCuenta98765', idToken: await FB.mint('OtraCuenta98765')});
    // alguien que solo DICE ser UserAbc1234567 (sin token verificado) no recibe sus avisos
    await sync({id: 'dev_wwwwwwwwwwwwwwwwwwww', sub: {...g.sub, endpoint: 'https://fcm.googleapis.com/fcm/send/intruso'}, move: {on: false}, uid: 'UserAbc1234567'});
    await sync({id: 'dev_xxxxxxxxxxxxxxxxxxxx', sub: {...g.sub, endpoint: 'https://fcm.googleapis.com/fcm/send/intruso2'}, move: {on: false}, uid: 'UserAbc1234567', idToken: await FB.mint('UserAbc1234567', {project: 'otro-proyecto'})});
  } finally { globalThis.fetch = realFetch0; }
  const pushes = [], realFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => { url = String(url); if (url.includes('fcm.googleapis.com')) { pushes.push({url, msg: JSON.parse(await decrypt(new Uint8Array(init.body), url.endsWith('/abc') ? f.kp : g.kp, url.endsWith('/abc') ? f.auth : g.auth))}); return new Response('', {status: 201}); } throw new Error('fetch inesperado ' + url); };
  const call = body => w.default.fetch(new Request('https://x.workers.dev/bot-push', {method: 'POST', body: JSON.stringify(body)}), env).then(async r => ({status: r.status, j: await r.json()}));
  try {
    assert.strictEqual((await call({key: 'mala', uid: 'UserAbc1234567', msgs: [{title: 't', body: 'b'}]})).status, 401);
    const r = await call({key: 'k'.repeat(64), uid: 'UserAbc1234567', msgs: [{title: 'VORTEX · Lucas: COMPRA BTCUSDT', body: 'Abrió un largo', tag: 'bot-x'}]});
    assert.deepStrictEqual(r.j, {ok: true, devices: 1, sent: 1}); assert.strictEqual(pushes.length, 1); assert.ok(pushes[0].url.endsWith('/abc')); assert.strictEqual(pushes[0].msg.title, 'VORTEX · Lucas: COMPRA BTCUSDT');
    // screener propio: solo llega si ese celular lo tiene encendido, aunque tenga apagados los avisos de bots
    const scr = {key: 'k'.repeat(64), uid: 'UserAbc1234567', kind: 'scr', msgs: [{title: 'Mi screener · 1h', body: 'Long: BTC', tag: 'scr-a-1h'}]}; assert.deepStrictEqual((await call(scr)).j, {ok: true, devices: 0, sent: 0});
    globalThis.fetch = FB.withJwks(() => { throw new Error('sin red'); }); await sync({id: 'dev_uuuuuuuuuuuuuuuuuuuu', sub: f.sub, move: {on: false}, uid: 'UserAbc1234567', bots: false, mine: true, idToken: await FB.mint('UserAbc1234567')});
    globalThis.fetch = async (url, init) => { pushes.push({url: String(url), msg: JSON.parse(await decrypt(new Uint8Array(init.body), f.kp, f.auth))}); return new Response('', {status: 201}); };
    assert.deepStrictEqual((await call(scr)).j, {ok: true, devices: 1, sent: 1}); assert.strictEqual(pushes[1].msg.title, 'Mi screener · 1h'); assert.ok(JSON.stringify(pushes[1].msg).includes('#screener'));
    assert.strictEqual((await call({key: 'k'.repeat(64), uid: 'UserAbc1234567', msgs: [{title: 't', body: 'b'}]})).j.devices, 0);
  } finally { globalThis.fetch = realFetch; }
  const {botPushKey} = require('../scripts/bot-push-key.js'); const sa = JSON.stringify({private_key_id: 'abc', client_email: 'x@y'});
  assert.strictEqual(botPushKey(sa), botPushKey(sa)); assert.strictEqual(botPushKey(sa).length, 64); assert.strictEqual(botPushKey(''), '');
});

test('Discord apagado en Ajustes: el servidor no manda nada a Discord (y encendido sí)', async () => {
  const {sanDc, dcAllow, evalAlerts} = await W();
  assert.deepEqual(sanDc({on: false, price: true, ind: true}), {on: false, price: false, ind: false});
  assert.deepEqual(sanDc({on: true, price: false}), {on: true, price: false, ind: true});
  assert.equal(dcAllow({dc: sanDc({on: false})}, 'price'), false);
  assert.equal(dcAllow({dc: sanDc({on: true})}, 'ind'), true);
  assert.equal(dcAllow({dc: sanDc({on: true})}, 'on'), true);
  assert.equal(dcAllow({dcUrl: ''}, 'price'), false); // app vieja con Discord apagado
  const r = evalAlerts([{id: 'a', on: true, symbol: 'BTCUSDT', price: 100, dir: 'up', notify: 'app', dc: true}], {BTCUSDT: 101});
  assert.equal(r.dc.length, 0); // «Solo en la app» ya no sale a Discord
});
