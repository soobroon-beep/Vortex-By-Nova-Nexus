'use strict';
// Bóveda de secretos (vault.js): cifrado AES-256-GCM por cuenta, atado al uid, y nunca se pierde un secreto si el servidor no responde.
const test = require('node:test'), assert = require('node:assert/strict');
function setup({down = false} = {}) {
  const docs = {}, srvKey = crypto.getRandomValues(new Uint8Array(32)); let calls = 0;
  const b64 = u => Buffer.from(u).toString('base64url'), ub = s => new Uint8Array(Buffer.from(s, 'base64url'));
  const g = {CCTCloudPriv: {uid: () => g.__uid, ready: () => !!g.__uid, token: async () => 'tok:' + g.__uid, get: async n => docs[g.__uid + '/' + n] || null, set: async (n, o) => { docs[g.__uid + '/' + n] = o; }, create: async (n, o) => docs[g.__uid + '/' + n] || (docs[g.__uid + '/' + n] = o)}, __uid: 'userA'};
  g.fetch = async (url, init) => { calls++; if (down) throw new Error('sin red'); const b = JSON.parse(init.body), uid = b.idToken.slice(4), k = await crypto.subtle.importKey('raw', srvKey, 'AES-GCM', false, ['encrypt', 'decrypt']), aad = new TextEncoder().encode('srv:' + uid);
    if (url.endsWith('/vault/seal')) { const iv = crypto.getRandomValues(new Uint8Array(12)), ct = new Uint8Array(await crypto.subtle.encrypt({name: 'AES-GCM', iv, additionalData: aad}, k, new TextEncoder().encode(b.data))); return {ok: true, json: async () => ({ok: true, box: 'v1.' + b64(iv) + '.' + b64(ct)})}; }
    const [, iv, ct] = b.box.split('.'); try { const pt = await crypto.subtle.decrypt({name: 'AES-GCM', iv: ub(iv), additionalData: aad}, k, ub(ct)); return {ok: true, json: async () => ({ok: true, data: new TextDecoder().decode(pt)})}; } catch { return {ok: false, status: 403, json: async () => ({ok: false})}; } };
  const prev = {CCTCloudPriv: globalThis.CCTCloudPriv, fetch: globalThis.fetch, CCTVault: globalThis.CCTVault};
  Object.assign(globalThis, {CCTCloudPriv: g.CCTCloudPriv, fetch: g.fetch}); delete require.cache[require.resolve('../vault.js')]; require('../vault.js');
  const V = globalThis.CCTVault; return {V, g, docs, calls: () => calls, restore: () => Object.assign(globalThis, prev)};
}
const ST = JSON.stringify({symbols: ['BTCUSDT'], discord: {url: 'https://discord.com/api/webhooks/123456/abcdefghijklmnopqrstuvwxyz', on: {}}, conn: {tg: {on: true, token: '123456:ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghij', chat: '-1001234'}, wh: {on: false, url: ''}}, tcast: {url: ''}});
test('los secretos del estado se guardan cifrados y se recuperan iguales', async () => {
  const {V, docs, restore} = setup();
  try {
    const sealed = await V.sealState(ST); assert.ok(!sealed.includes('discord.com/api/webhooks') && !sealed.includes('ABCDEFGHIJ'), 'nada legible');
    assert.ok(/"url":"vx1:/.test(sealed) && /"token":"vx1:/.test(sealed)); assert.ok(docs['userA/vault'] && /^v1\./.test(docs['userA/vault'].box), 'llave sellada por el servidor');
    assert.equal(await V.openState(sealed), ST); assert.equal(await V.sealState(ST), sealed, 'mismo secreto → misma caja (la nube no cambia sin motivo)');
  } finally { restore(); }
});
test('una caja de una cuenta no abre en otra', async () => {
  const {V, g, restore} = setup();
  try { const box = await V.seal('secreto-de-A'); g.__uid = 'userB'; assert.equal(await V.open(box), null); g.__uid = 'userA'; assert.equal(await V.open(box), 'secreto-de-A'); } finally { restore(); }
});
test('sin servidor: un secreto cifrado que no se pudo abrir vuelve tal cual a la nube (nunca se borra)', async () => {
  const a = setup(); let sealed; try { sealed = await a.V.sealState(ST); } finally { a.restore(); }
  const b = setup({down: true}); Object.assign(b.docs, a.docs);
  try {
    const opened = JSON.parse(await b.V.openState(sealed)); assert.equal(opened.discord.url, ''); // no se pudo abrir: no se muestra
    const back = JSON.parse(await b.V.sealState(JSON.stringify(opened))), orig = JSON.parse(sealed);
    assert.equal(back.discord.url, orig.discord.url); assert.equal(back.conn.tg.token, orig.conn.tg.token);
  } finally { b.restore(); }
});
