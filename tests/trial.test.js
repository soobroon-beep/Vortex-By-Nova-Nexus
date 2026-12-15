// Prueba de Infinity de 7 días (worker/trial.mjs): a quién se ofrece, a quién no, y que crear cuentas repetidas no sirva
const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'); const FB = require('./fb-token-helper.js'); const {subtle} = globalThis.crypto;
const DAY = 864e5, NOW = Date.UTC(2027, 4, 20, 18), T = () => import('../worker/trial.mjs');
function mem() { const m = new Map(); return {m, mget: async k => { const v = m.get(k); return v ? JSON.parse(v.v) : null; }, mset: async (k, v, ttl) => { m.set(k, {v: JSON.stringify(v), ttl}); }}; }
let SA = null; const sa = async () => { if (SA) return SA; const kp = await subtle.generateKey({name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256'}, true, ['sign', 'verify']); return (SA = {project_id: 'criptochart-bd774', client_email: 'sa@x.iam', private_key: '-----BEGIN PRIVATE KEY-----\n' + Buffer.from(await subtle.exportKey('pkcs8', kp.privateKey)).toString('base64') + '\n-----END PRIVATE KEY-----\n'}); };
const enc = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === 'number' ? {integerValue: String(v)} : {stringValue: v}]));
function cloud({created = {}, plans = {}, presence = {}, failWrite = false} = {}) { const w = {plans: {...plans}, scopes: [], fetchFn: async (url, init = {}) => { url = String(url);
  if (url.includes('oauth2.googleapis.com')) { const cl = JSON.parse(Buffer.from(new URLSearchParams(init.body).get('assertion').split('.')[1], 'base64url')); w.scopes.push(cl.scope); return new Response(JSON.stringify({access_token: 't', expires_in: 3600})); }
  if (url.includes('accounts:lookup')) { const id = JSON.parse(init.body).localId[0]; return created[id] ? new Response(JSON.stringify({users: [{createdAt: String(created[id])}]})) : new Response('{}', {status: 403}); }
  if (url.endsWith(':runQuery')) { const id = JSON.parse(init.body).structuredQuery.where.fieldFilter.value.stringValue, p = presence[id]; return new Response(JSON.stringify(p ? [{document: {fields: {n: {integerValue: String(p.n)}, at: {timestampValue: new Date(p.at).toISOString()}, first: {timestampValue: new Date(p.first).toISOString()}}}}] : [{}])); }
  const id = /plans\/([^?]+)/.exec(url)[1]; if ((init.method || 'GET') === 'GET') return w.plans[id] ? new Response(JSON.stringify({fields: enc(w.plans[id])})) : new Response('{}', {status: 404});
  if (failWrite) return new Response('{}', {status: 500}); const f = JSON.parse(init.body).fields; w.plans[id] = Object.assign({}, w.plans[id], Object.fromEntries(Object.entries(f).map(([k, v]) => [k, 'integerValue' in v ? +v.integerValue : v.stringValue]))); return new Response('{}'); }}; return w; }
const ctx = (n = 1) => ({dev: 'dev' + n, net: 'net' + n}), json = (j, status = 200) => ({j, status});
const route = async (t, S, c, uid, o = {}) => t.trialRoute({headers: new Headers({'cf-connecting-ip': o.ip || '1.1.1.1'})}, {}, {op: o.op, dev: o.dev || 'A'.repeat(17)}, {who: {uid}, sa: await sa(), S, json, fetchFn: c.fetchFn, now: o.now || NOW, roll: o.roll || (() => false)});

test('a los 7 días y con 3 días distintos de uso, no antes', async () => {
  const t = await T(), S = mem(), c = cloud({created: {u: NOW}}), s = await sa(), d = k => t.decide(S, s, 'u', ctx(), {fetchFn: c.fetchFn, now: NOW + k * DAY, roll: () => false});
  assert.equal(await d(0), ''); assert.equal(await d(0.1), ''); assert.equal(await d(3), ''); assert.equal(await d(6.9), '', 'con 3 días de uso pero sin los 7 de antigüedad'); assert.equal(await d(7.1), 'uso'); assert.ok(c.scopes.includes('https://www.googleapis.com/auth/identitytoolkit'));
  const S2 = mem(), c2 = cloud({created: {v: NOW - 60 * DAY}}), e = k => t.decide(S2, s, 'v', ctx(), {fetchFn: c2.fetchFn, now: NOW + k * DAY}); assert.equal(await e(0), '', 'cuenta vieja que solo se abre una vez'); assert.equal(await e(0.2), ''); assert.equal(await e(1), ''); assert.equal(await e(2), 'uso');
});
test('quien ya usaba VORTEX de antes recibe la oferta de una vez', async () => {
  const t = await T(), s = await sa(), c = cloud({created: {u: NOW - 30 * DAY, w: NOW - 30 * DAY}, presence: {u: {n: 9, first: NOW - 20 * DAY, at: NOW - DAY}, w: {n: 1, first: NOW - 20 * DAY, at: NOW - 20 * DAY}}});
  assert.equal(await t.decide(mem(), s, 'u', ctx(), {fetchFn: c.fetchFn, now: NOW}), 'uso'); assert.equal(await t.decide(mem(), s, 'w', ctx(), {fetchFn: c.fetchFn, now: NOW}), '');
});
test('si Firebase no dice la fecha, cuenta desde que el servidor la vio y no hay sorteo', async () => {
  const t = await T(), S = mem(), s = await sa(), c = cloud(); let rolls = 0; const d = k => t.decide(S, s, 'u', ctx(), {fetchFn: c.fetchFn, now: NOW + k * DAY, roll: () => { rolls++; return true; }});
  for (const k of [0, 1, 2]) assert.equal(await d(k), ''); assert.equal(rolls, 0); assert.equal(await d(7.1), 'uso');
});
test('sorteo: un boleto por aparato y por red; crear cuentas en fila no da más', async () => {
  const t = await T(), S = mem(), s = await sa(), created = {}; for (let i = 0; i < 60; i++) created['n' + i] = NOW; const c = cloud({created}); let rolls = 0; const go = (i, x) => t.decide(S, s, 'n' + i, x, {fetchFn: c.fetchFn, now: NOW, roll: () => { rolls++; return false; }});
  for (let i = 0; i < 20; i++) await go(i, ctx(1)); assert.equal(rolls, 1, 'mismo aparato y red'); for (let i = 20; i < 30; i++) await go(i, {dev: 'otro' + i, net: 'net1'}); assert.equal(rolls, 1, 'aparatos «nuevos» en la misma red'); for (let i = 30; i < 40; i++) await go(i, {dev: 'dev1', net: 'vpn' + i}); assert.equal(rolls, 1, 'mismo aparato cambiando de red'); for (let i = 0; i < 5; i++) await go(0, ctx(9)); assert.equal(rolls, 1, 'una cuenta se sortea una sola vez');
});
test('sorteo: tope de 5 al día y solo cuentas de menos de 3 días', async () => {
  const t = await T(), S = mem(), s = await sa(), created = {viejo: NOW - 4 * DAY}; for (let i = 0; i < 9; i++) created['n' + i] = NOW; const c = cloud({created}); let win = 0; for (let i = 0; i < 9; i++) if (await t.decide(S, s, 'n' + i, ctx(i), {fetchFn: c.fetchFn, now: NOW, roll: () => true}) === 'suerte') win++; assert.equal(win, 5); assert.equal(await t.decide(mem(), s, 'viejo', ctx(50), {fetchFn: c.fetchFn, now: NOW, roll: () => true}), '');
  let n = 0; const S3 = mem(), cr = {}; for (let i = 0; i < 2000; i++) cr['r' + i] = NOW; const c3 = cloud({created: cr}); for (let i = 0; i < 2000; i++) { S3.m.delete('trl-day:2027-05-20'); if (await t.decide(S3, s, 'r' + i, ctx('r' + i), {fetchFn: c3.fetchFn, now: NOW}) === 'suerte') n++; } assert.ok(n > 55 && n < 155, 'alrededor de 1 de cada 20: ' + n + ' de 2000');
});
test('no se ofrece a quien ya tuvo plan; «free» escrito por el servidor de pagos no cuenta', async () => {
  const t = await T(), s = await sa(), old = NOW - 30 * DAY, P = {a: {payTier: 'plus', payEnd: NOW + DAY}, b: {payTier: 'free', payEnd: NOW - 90 * DAY}, c: {refTier: 'infinity', refEnd: NOW - DAY}, d: {trialTier: 'plus', trialEnd: NOW - DAY}, e: {by: 'creador'}, f: {tier: 'infinity'}, ok: {payTier: 'free', payEnd: 0, tier: 'free'}, ok2: {refTier: 'free', refEnd: 0}};
  const created = {}, presence = {}; for (const k of Object.keys(P)) { created[k] = old; presence[k] = {n: 9, first: old, at: NOW}; } const c = cloud({created, presence, plans: P});
  for (const k of Object.keys(P)) assert.equal(await t.decide(mem(), s, k, ctx(), {fetchFn: c.fetchFn, now: NOW}), k.startsWith('ok') ? 'uso' : '', k);
});
test('activar: una vez por cuenta y aparato, tope por red, y solo con oferta', async () => {
  const t = await T(), S = mem(), created = {}, presence = {}; for (let i = 0; i < 12; i++) { created['u' + i] = NOW - 30 * DAY; presence['u' + i] = {n: 9, first: NOW - 20 * DAY, at: NOW}; } created.nuevo = NOW; const c = cloud({created, presence}), D = i => String.fromCharCode(66 + i).repeat(17);
  assert.equal((await route(t, S, c, 'nuevo', {op: 'start', dev: 'Z'.repeat(17), ip: '9.9.9.9'})).status, 403); let r = await route(t, S, c, 'u0'); assert.deepEqual(r.j, {ok: true, offer: 'uso', days: 7}); assert.ok(!c.plans.u0, 'preguntar no activa nada');
  r = await route(t, S, c, 'u0', {op: 'start'}); assert.equal(r.j.tier, 'infinity'); assert.equal(r.j.trialEnd, NOW + 7 * DAY); assert.equal(c.plans.u0.trialTier, 'infinity'); assert.equal((await route(t, S, c, 'u0', {op: 'start'})).status, 403, 'segunda vez'); assert.equal((await route(t, S, c, 'u0', {now: NOW + 40 * DAY})).j.offer, '', 'ni después de terminar');
  assert.equal((await route(t, S, c, 'u1', {op: 'start'})).status, 409, 'otra cuenta en el mismo aparato'); for (let i = 1; i < 5; i++) assert.equal((await route(t, S, c, 'u' + i, {op: 'start', dev: D(i)})).j.ok, true); assert.equal((await route(t, S, c, 'u5', {op: 'start', dev: D(5)})).status, 429, 'sexta en la misma red'); assert.equal((await route(t, S, c, 'u5', {op: 'start', dev: D(5), ip: '2.2.2.2'})).j.ok, true);
});
test('si no se pudo guardar el plan, la prueba no se pierde', async () => {
  const t = await T(), S = mem(), o = {created: {u: NOW - 30 * DAY}, presence: {u: {n: 9, first: NOW - 20 * DAY, at: NOW}}}; assert.equal((await route(t, S, cloud({...o, failWrite: true}), 'u', {op: 'start'})).status, 502); assert.equal((await route(t, S, cloud(o), 'u', {op: 'start'})).j.ok, true);
});
test('las cuentas que ya existían el día del estreno reciben la oferta sin esperar (menos quien ya tuvo plan)', async () => {
  const t = await T(), s = await sa(), c = cloud({created: {a: t.SINCE - 60e3, b: t.SINCE + 60e3, c: t.SINCE - DAY}, plans: {c: {payTier: 'plus', payEnd: 5}}}), d = u => t.decide(mem(), s, u, ctx(), {fetchFn: c.fetchFn, now: t.SINCE + 2 * 36e5, roll: () => false});
  assert.equal(await d('a'), 'inicio'); assert.equal(await d('b'), '', 'creada después: espera sus 7 días'); assert.equal(await d('c'), '');
});
test('por el servidor de verdad: sin sesión no; con sesión responde', async () => {
  const w = await import('../worker/push-alerts.mjs'), kvm = new Map(), KV = {get: async (k, t) => { const v = kvm.get(k); return v == null ? null : t === 'json' ? JSON.parse(v) : v; }, put: async (k, v) => { kvm.set(k, v); }, delete: async k => { kvm.delete(k); }}, env = {KV, FB_SA: JSON.stringify(await sa())}, real = globalThis.fetch, c = cloud({created: {Ana111: Date.UTC(2026, 10, 1)}, presence: {Ana111: {n: 9, first: Date.now() - 20 * DAY, at: Date.now()}}});
  const call = b => w.default.fetch(new Request('https://x.workers.dev/plan/trial', {method: 'POST', headers: {origin: 'https://vortex-nexus.pages.dev', 'cf-connecting-ip': '3.3.3.3'}, body: JSON.stringify(b)}), env).then(async r => ({status: r.status, j: await r.json()})); globalThis.fetch = FB.withJwks(c.fetchFn);
  try { assert.equal((await call({})).status, 401); const tok = await FB.mint('Ana111'); assert.equal((await call({idToken: tok, dev: 'Q'.repeat(17)})).j.offer, 'inicio'); assert.equal((await call({idToken: tok, op: 'start', dev: 'Q'.repeat(17)})).j.ok, true); assert.equal((await call({idToken: tok})).j.offer, ''); } finally { globalThis.fetch = real; }
});
test('reglas de la base: Nova Nexus PRO se abre con la prueba solo hasta su fecha', () => { const r = fs.readFileSync(__dirname + '/../firestore.rules', 'utf8'); assert.match(r, /trialTier', ''\) == 'infinity' && p\.get\('trialEnd', 0\) > request\.time\.toMillis\(\)/); assert.match(r, /!\('refTier' in p\) && !\('trialTier' in p\)\)/); });
