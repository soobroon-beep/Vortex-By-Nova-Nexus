const test = require('node:test'), assert = require('node:assert'), {DatabaseSync} = (() => { try { return require('node:sqlite'); } catch { return {}; } })();
function d1() { // D1 de mentira sobre SQLite real: prueba el SQL de verdad
  const db = new DatabaseSync(':memory:'), wrap = (q, a = []) => ({bind: (...b) => wrap(q, b), all: async () => ({results: db.prepare(q).all(...a)}), first: async () => db.prepare(q).get(...a) || null, run: async () => db.prepare(q).run(...a), _: () => db.prepare(q).run(...a)});
  return {prepare: q => wrap(q), batch: async l => l.map(x => x._())};
}
const req = (ip, body, path = '/ai') => new Request('https://x.workers.dev' + path, {method: 'POST', headers: {origin: 'https://vortex-nexus.pages.dev', 'cf-connecting-ip': ip}, body: JSON.stringify(body)});
const kv = {get: async () => null, put: async () => {}};
for (const [n, mk] of [['base D1', () => DatabaseSync ? d1() : undefined], ['memoria (sin base)', () => undefined]]) test('tope diario de IA por persona · ' + n, async () => {
  const W = await import('../worker/push-alerts.mjs'), U = await import('../worker/ai-use.mjs'); U.resetUse(); W.resetRest();
  let calls = 0; const env = {KV: kv, DB: mk(), ALLOWED_ORIGIN: 'https://vortex-nexus.pages.dev', AI: {run: async m => { calls++; return {response: 'respuesta de ' + m}; }}};
  const img = [{role: 'user', content: [{type: 'text', text: 'x'}, {type: 'image_url', image_url: {url: 'data:image/png;base64,AA'}}]}], who = await U.whoIs(req('1.1.1.1', {}), '');
  for (let i = 0; i < U.LIMITS.img; i++) await U.count(env, who.id, 'vision');
  assert.equal((await U.over(env, who, 'vision')).what, 'img'); assert.equal(await U.over(env, who, 'chat'), null, 'sin captura puede seguir');
  for (let i = U.LIMITS.img; i < U.LIMITS.ia; i++) await U.count(env, who.id, 'chat');
  const no = await U.over(env, who, 'code'); assert.equal(no.kind, 'daily'); assert.ok(no.reset > Date.now() && no.reset - Date.now() <= 864e5);
  assert.equal(await U.over(env, who, 'pixel'), null, 'Pixel tiene su propio tope'); assert.equal(await U.over(env, who, 'chat', Date.now() + 864e5), null, 'al día siguiente vuelve');
  const other = await U.whoIs(req('2.2.2.2', {}), 'token.falso.x'); assert.equal(other.uid, ''); assert.equal(await U.over(env, other, 'chat'), null, 'otra persona no se afecta');
  // por la ruta: contesta, cuenta 1, y al llegar al tope avisa sin gastar IA
  const ok = await W.default.fetch(req('3.3.3.3', {messages: [{role: 'user', content: 'hola'}], pick: 'gemma'}), env), j = await ok.json(); assert.equal(ok.status, 200); assert.equal(j.used, 'gemma');
  const st = await (await W.default.fetch(req('3.3.3.3', {}, '/ai/list'), env)).json(); assert.equal(st.use.used.ia, 1); assert.equal(st.use.max.ia, U.LIMITS.ia); assert.ok(st.models.some(m => m.id === 'gemma' && m.state === 'ok'));
  const c0 = calls, r = await W.default.fetch(req('1.1.1.1', {messages: img}), env); assert.equal(r.status, 429); assert.equal((await r.json()).kind, 'daily'); assert.equal(calls, c0);
});
test('IA elegida primero; si falla sigue otra; con captura usa una que ve; sin cupo no insiste', async () => {
  const W = await import('../worker/push-alerts.mjs'); W.resetRest(); let runs = [], bad = '#'; const env = {AI: {run: async m => { runs.push(m); if (m.includes(bad)) throw new Error('caída'); return {response: 'soy ' + m}; }}}, t = [{role: 'user', content: 'x'}], img = [{role: 'user', content: [{type: 'image_url', image_url: {url: 'data:x'}}]}];
  assert.equal((await W.openChain(env, 'chat', t, {pick: 'llama'})).used, 'llama'); bad = 'llama-3.3'; assert.equal((await W.openChain(env, 'chat', t, {pick: 'llama'})).used, 'gpt-oss');
  bad = '#'; assert.equal((await W.openChain(env, 'vision', img, {pick: 'llama'})).used, 'gemma'); assert.equal((await W.openChain(env, 'vision', img, {pick: 'mistral'})).used, 'mistral'); assert.ok(await W.openChain(env, 'chat', t, {pick: '__proto__'}));
  runs = []; const none = {AI: {run: async m => { runs.push(m); throw new Error('4006: you have used up your daily free allocation of 10,000 neurons'); }}}; assert.equal(await W.openChain(none, 'chat', t), null); assert.equal(runs.length, 1); assert.ok(W.pickStates(none).every(m => m.state === 'rest')); W.resetRest();
  // Groq lee la captura aunque Cloudflare no tenga cupo, y su 429 lo deja descansando
  const seen = []; const g = await W.openChain({GROQ_KEY: 'k', AI: none.AI}, 'vision', img, {}, async (u, o) => { const b = JSON.parse(o.body); seen.push(b); return {ok: true, json: async () => ({choices: [{message: {content: 'veo el gráfico'}}]})}; }); assert.equal(g.used, 'qwen'); assert.equal(seen[0].reasoning_effort, 'none');
  const ids = require('../ai-pick.js').LIST.map(x => x[0]).filter(Boolean).sort(); assert.deepEqual(ids, Object.keys(W.AI_PICK).sort()); for (const x of require('../ai-pick.js').LIST) if (x[0]) assert.equal(!!x[3], !!W.AI_PICK[x[0]].vis, x[0]); W.resetRest();
});
test('mensajes grandes: a Groq van recortados (conserva reglas, pregunta y captura) y espera si el límite se libera en segundos', async () => {
  const W = await import('../worker/push-alerts.mjs'); W.resetRest(); const url = 'data:image/jpeg;base64,' + 'A'.repeat(90000);
  const msgs = [{role: 'system', content: 'REGLA: no inventes niveles. ' + 'r'.repeat(3000)}, {role: 'user', content: [{type: 'text', text: 'DATOS ' + 'd'.repeat(40000) + ' PREGUNTA DEL USUARIO: ¿entro?'}, {type: 'image_url', image_url: {url}}]}];
  const sent = []; let n = 0; const f = async (u, o) => { const b = JSON.parse(o.body); sent.push(b); return n++ ? {ok: true, json: async () => ({choices: [{message: {content: 'espera'}}]})} : {ok: false, status: 429, headers: {get: () => '3'}}; };
  const r = await W.openChain({GROQ_KEY: 'k'}, 'vision', msgs, {max_tokens: 1300, noWait: true}, f); assert.equal(r.text, 'espera'); assert.equal(r.used, 'qwen'); assert.equal(sent.length, 2);
  const m = sent[0].messages, t = m[1].content[0].text; assert.ok(W.tokensOf(m) + sent[0].max_tokens <= 7410, 'cabe en 8,000'); assert.equal(m[0].content, msgs[0].content); assert.match(t, /PREGUNTA DEL USUARIO: ¿entro\?$/); assert.equal(m[1].content[1].image_url.url, url); assert.equal(msgs[1].content[0].text.length > 40000, true, 'no toca el original');
  W.resetRest(); const runs = []; await W.openChain({GROQ_KEY: 'k', AI: {run: async x => { runs.push(x); return {response: 'completo'}; }}}, 'vision', msgs, {}, f); assert.match(runs[0], /gemma-4/, 'si hay una libre donde cabe completo, va primero'); W.resetRest();
});
