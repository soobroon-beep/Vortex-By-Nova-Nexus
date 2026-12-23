'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const C = require('../scr-core.js'), SM = require('../scripts/scr-mine.js'), Pine = require('../pine.js'); require('../nova-nexus.js');
const H1 = 36e5, bars = (closes, t0 = 0) => closes.map((c, i) => { const o = i ? closes[i - 1] : c; return {t: t0 + i * H1, o, h: Math.max(o, c) + .1, l: Math.min(o, c) - .1, c, v: 100}; });
const num = v => ({k: 'num', v}), R = (k, op, b, p) => ({a: Object.assign({k}, p), op, b}), px = (n, v = 100) => Array.from({length: n}, () => v);
const cross = {name: 'Cruce', long: [R('close', 'crossUp', num(110))], short: [R('close', 'crossDown', num(90))]};

test('screener propio: solo acepta reglas válidas y las deja limpias', () => {
  assert.equal(C.norm({long: [{a: {k: 'inventado'}, op: 'gt', b: num(1)}]}), null);
  assert.equal(C.norm({long: [{a: {k: '__proto__'}, op: 'is'}]}), null);
  assert.equal(C.norm({long: [R('rsi', 'lt', num(NaN))]}), null);
  const d = C.norm({name: '<b>Hola</b>', long: [R('rsi', 'lte', num('30'), {n: 14})], av: {on: true}});
  assert.equal(d.name, 'bHola/b'); assert.deepEqual(d.long, [{a: {k: 'rsi', n: 14}, op: 'lt', b: {k: 'num', v: 30}}]); assert.deepEqual(d.av, {on: true, h1: true, h4: true});
  assert.equal(C.norm({long: Array(20).fill(R('close', 'gt', num(1)))}).long.length, C.MAX_COND);
});
test('screener propio: la señal nace donde se empieza a cumplir y dura 5 velas si fue un instante', () => {
  const d = C.norm(cross); for (let ago = 0; ago < 7; ago++) { const cs = bars([...px(100), ...px(ago + 1, 115)]), s = C.signal(cs, d, {}); if (ago < 5) { assert.equal(s.side, 'buy'); assert.equal(s.ago, ago); assert.equal(s.on, ago === 0); } else assert.equal(s, null, 'ago ' + ago); }
});
test('screener propio: una condición que se mantiene sigue saliendo y dice desde cuándo', () => {
  const s = C.signal(bars([...px(100), ...px(12, 115)]), C.norm({long: [R('close', 'gt', num(110))]}), {}); assert.equal(s.ago, 11); assert.equal(s.on, true);
});
test('screener propio: se cumplen TODAS, gana el lado más nuevo y si salen los dos a la vez no dice nada', () => {
  const cs = bars([...px(100), 115, 115, 85]); assert.equal(C.signal(cs, C.norm(cross), {}).side, 'sell');
  assert.equal(C.signal(cs, C.norm({long: [R('close', 'lt', num(90)), R('close', 'gt', num(200))]}), {}), null);
  assert.equal(C.signal(cs, C.norm({long: [R('close', 'lt', num(90))], short: [R('close', 'lt', num(90))]}), {}), null);
});
test('screener propio: con un indicador Pine marca justo sus señales', async () => {
  const code = '//@version=5\nindicator("Mis señales", overlay=true)\nplotshape(ta.crossover(close, 110), "Compra", location=location.belowbar)\nalertcondition(ta.crossunder(close, 90), "Vende ya", "x")';
  const cs = bars([...px(100), 115, 100, 85, 85]), run = async () => Pine.run(code, cs, {interval: '1h', symbol: 'BTCUSDT', alertCap: 30000, logLabels: true}), r = await run(); assert.ok(r.ok, JSON.stringify(r.error));
  const src = require('../botlab-optimizer.js').extractSources(r, cs.length).filter(x => x.kind === 'señal'); assert.ok(src.length >= 2);
  const op = re => { const x = src.find(q => re.test(q.label)); return {a: {k: 'user', sid: 's1', src: x.src, sname: 'Mis señales', sl: x.label}, op: 'is'}; };
  const d = C.norm({long: [op(/compra/i)], short: [op(/vende/i)], inputs: {s1: {a: 1}, otro: {b: 2}}}); assert.deepEqual(Object.keys(d.inputs), ['s1']);
  const user = await C.userSeries(d, cs.length, run), s = C.signal(cs, d, {user}); assert.equal(s.side, 'sell'); assert.equal(s.ago, 1);
  await assert.rejects(C.userSeries(d, cs.length, async () => ({ok: false, error: {msg: 'roto'}})), /roto/);
});
test('screener propio: las señales de Nova Nexus son las mismas del Screener de siempre', () => {
  const D = require('../scripts/discord-screener.js'), d = C.norm({long: [{a: {k: 'novaBuy'}, op: 'is'}], short: [{a: {k: 'novaSell'}, op: 'is'}]}); assert.equal(C.needs(d), 'plus'); let hits = 0;
  for (let s0 = 1; s0 < 60; s0++) { let q = s0 * 7919, x = 100; const rnd = () => (q = (q * 1103515245 + 12345) % 2147483648) / 2147483648, cs = bars(Array.from({length: 400}, () => x *= 1 + (rnd() - .5) * .03)).map(c => Object.assign(c, {v: 50 + rnd() * 200}));
    const a = D.signalOf(cs), b = C.signal(cs, d, {nova: globalThis.NovaNexus}); assert.equal(!!a, !!b, 'semilla ' + s0); if (a) { hits++; assert.equal(a.side, b.side); assert.equal(a.ago, b.ago); } }
  assert.ok(hits > 3, 'señales comparadas: ' + hits);
});
test('screener propio: plan, texto y reglas al revés', () => {
  const u = sid => C.norm({long: [{a: {k: 'user', sid, src: 'al:x'}, op: 'is'}]}); assert.equal(C.needs(u('cat:nova-atlas')), 'infinity'); assert.equal(C.needs(u('cat:nova-lite')), 'plus'); assert.equal(C.needs(u('free:x')), 'plus'); assert.equal(C.needs(C.norm({long: [R('novaOsc', 'gt', num(0))]})), 'infinity');
  const d = C.norm({long: [R('rsi', 'lt', num(30)), R('close', 'crossUp', {k: 'hh', n: 20}), R('volRatio', 'gt', num(1.5))]}), m = C.mirror(d.long);
  assert.deepEqual(m.map(C.condTxt), ['RSI 14 mayor que 70', 'Precio de cierre cruza hacia abajo de Mínimo de las velas anteriores 20', 'Volumen contra su media 20 mayor que 1.5']); assert.equal(C.norm({short: m}).short.length, 3);
});
test('screener propio: dos dispositivos se juntan sin perder nada y lo borrado no revive', () => {
  const s = (id, name, at) => Object.assign(C.norm(cross), {id, name, at}), m = C.merge([s('aaaa', 'viejo', 1), s('bbbb', 'solo aquí', 1), s('cccc', 'borrado', 1)], [s('aaaa', 'nuevo', 2), {id: 'cccc', del: 1, at: 5}, s('dddd', 'solo allá', 1)]);
  assert.deepEqual(m.map(x => x.del ? 'x' : x.name), ['nuevo', 'solo aquí', 'x', 'solo allá']);
});
test('screener propio: la IA devuelve reglas, pregunta o nada; nunca reglas a medias', () => {
  assert.equal(C.fromAI('Claro: ```json\n{"name":"RSI bajo","long":[{"a":{"k":"rsi","n":14},"op":"lt","b":{"k":"num","v":30}}],"short":[]}\n```').d.name, 'RSI bajo');
  assert.equal(C.fromAI('{"ask":"¿Qué valor?"}').ask, '¿Qué valor?'); assert.equal(C.fromAI('no sé'), null);
  assert.equal(C.fromAI('{"long":[{"a":{"k":"rsi"},"op":"lt","b":{"k":"num","v":30}},{"a":{"k":"funding"},"op":"lt","b":{"k":"num","v":0}}]}'), null); assert.match(C.SYS(), /volRatio/);
});
const T = 200 * H1 + 2 * 6e4, mk = (id, av, x) => Object.assign(C.norm(Object.assign({}, cross, {av}, x)), {id, at: 1});
test('avisos con la app cerrada: solo señales recién nacidas, cada quien las suyas y según su plan', async () => {
  const K = {AUSDT: bars([...px(199), 115]), BUSDT: bars([...px(198), 115, 115]), CUSDT: bars([...px(199), 85]), VIEJA: bars([...px(198), 115])}, sent = []; let calls = 0;
  const r = await SM.round({users: [{uid: 'u1', plan: 'plus', items: [mk('aaaa', {on: true}), mk('bbbb', {on: false})]}, {uid: 'u2', plan: 'infinity', items: [mk('cccc', {on: true, h1: false})]}, {uid: 'u3', plan: 'plus', items: [mk('dddd', {on: true}, {long: [R('novaOsc', 'gt', num(0))]})]}, {uid: 'u4', plan: 'free', items: [mk('eeee', {on: true})]}],
    tfs: ['1h'], syms: Object.keys(K), now: T, getK: async s => { calls++; return K[s]; }, run: async () => { throw new Error('no'); }, nova: globalThis.NovaNexus, send: async (uid, m) => { sent.push([uid, m]); return {sent: 1}; }});
  assert.equal(sent.length, 1); assert.equal(sent[0][0], 'u1'); assert.deepEqual(sent[0][1], [{title: 'Cruce · 1h', body: 'Long: A\nShort: C', tag: 'scr-aaaa-1h'}]); assert.equal(r.sent, 1); assert.equal(calls, 4);
});
test('avisos con la app cerrada: un indicador roto se detiene pronto y no manda nada', async () => {
  let n = 0; const syms = Array.from({length: 20}, (_, i) => 'S' + i), r = await SM.round({users: [{uid: 'u1', plan: 'plus', items: [mk('aaaa', {on: true}, {long: [{a: {k: 'user', sid: 'x', src: 'al:x'}, op: 'is'}], short: []})]}], tfs: ['1h'], syms, now: T, getK: async () => bars(px(200)), run: async () => { n++; throw new Error('roto'); }, send: async () => { throw new Error('no debía avisar'); }});
  assert.equal(n, 4); assert.equal(r.failed, 1); assert.equal(r.sent, 0);
});
test('avisos con la app cerrada: cada vela se revisa una vez y no se avisa de velas viejas', () => {
  const t = 1000 * 144e5; assert.deepEqual(SM.dueTfs({}, t + 12e4), ['1h', '4h']); assert.deepEqual(SM.dueTfs({'1h': t / 36e5, '4h': 1000}, t + 12e4), []); assert.deepEqual(SM.dueTfs({}, t + 50 * 6e4), ['4h']);
});
