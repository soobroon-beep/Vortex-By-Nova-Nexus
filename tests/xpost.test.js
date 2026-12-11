const test = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const W = () => import('../worker/xpost.mjs');
const TC = require('../trade-cast.js');

const keys = {key: 'xvz1evFS4wEEPTGEFPHBog', secret: 'kAcSOqF21Fu85e7zjz7ZN2U4ZRhfV3WpwPAoE3Z7kBw', token: '370773112-GmHxMAgYyLbNEtIKZeRNFsMKPR9EyMZeS9weJAEb', tokenSecret: 'LswwdoUaIvS8ltyTt5jkRh4J50vUPVVHtR2YPi5kE'};
const env = {FB_SA: JSON.stringify({private_key: 'k', client_email: 'a@b'}), X_API_KEY: 'a', X_API_SECRET: 'b', X_ACCESS_TOKEN: 'c', X_ACCESS_SECRET: 'd'};
const json = (o, status = 200) => ({o, status});
const req = img => { const f = new FormData(); f.append('idToken', 't'); f.append('text', 'LONG BTC mira ejemplo.com https://x.y/z'); if (img) f.append('image', new Blob([new Uint8Array([1, 2, 3])], {type: 'image/png'}), 'trade.png'); return new Request('https://s/x/post', {method: 'POST', body: f}); };
const verify = async () => ({uid: 'u1'}), owner = async () => ({by: 'creador'});

test('firma OAuth 1.0a: coincide con un HMAC-SHA1 calculado aparte', async () => {
  const {oauthHeader, pct} = await W();
  const h = await oauthHeader('POST', 'https://api.x.com/2/tweets', keys, 'abc', 1318622958);
  const p = [['oauth_consumer_key', keys.key], ['oauth_nonce', 'abc'], ['oauth_signature_method', 'HMAC-SHA1'], ['oauth_timestamp', '1318622958'], ['oauth_token', keys.token], ['oauth_version', '1.0']];
  const base = ['POST', pct('https://api.x.com/2/tweets'), pct(p.map(([k, v]) => k + '=' + pct(v)).join('&'))].join('&');
  const sig = crypto.createHmac('sha1', pct(keys.secret) + '&' + pct(keys.tokenSecret)).update(base).digest('base64');
  assert.ok(h.includes(`oauth_signature="${pct(sig)}"`));
});

test('sube la captura y publica sin enlaces', async () => {
  const {xRoute} = await W(), calls = [];
  const fetchFn = async (u, i) => { calls.push([u, i]); return new Response(JSON.stringify({data: {id: u.endsWith('upload') ? '99' : '100'}}), {status: 200}); };
  const r = await xRoute(req(true), env, json, fetchFn, verify, owner);
  assert.deepStrictEqual([r.status, r.o.id], [200, '100']);
  assert.deepStrictEqual(calls.map(c => c[0]), ['https://api.x.com/2/media/upload', 'https://api.x.com/2/tweets']);
  assert.deepStrictEqual(JSON.parse(calls[1][1].body), {text: 'LONG BTC mira', media: {media_ids: ['99']}});
});

test('nadie más que el creador publica; sin claves lo dice', async () => {
  const {xRoute} = await W(), never = async () => { throw Error('no debe llamar a X'); };
  assert.strictEqual((await xRoute(req(), env, json, never, verify, async () => ({by: 'bingx'}))).status, 403);
  assert.strictEqual((await xRoute(req(), env, json, never, async () => null, owner)).status, 401);
  assert.strictEqual((await xRoute(req(), {FB_SA: env.FB_SA}, json, never, verify, owner)).o.setup, true);
});

test('texto para X: niveles, máximo 280 y sin enlaces', () => {
  const t = TC.xText({side: 1, entry: 100, sl: 98, tp: 106, lev: 10}, {pair: 'BTC/USDT', tf: '1h', why: Array(8).fill('Precio **por encima de la nube de 100 periodos**: sesgo alcista.')});
  assert.ok(TC.xLen(t) <= 280); assert.match(t, /Entrada 100\nSL 98\nTP 106\nR:R 3\.00/); assert.doesNotMatch(t, /\*\*/); assert.match(t, /No es asesoría financiera$/);
  assert.strictEqual(TC.noLinks('Únete discord.gg/abc'), 'Únete');
});
