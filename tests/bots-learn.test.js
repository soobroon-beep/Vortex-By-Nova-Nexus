// El estudio diario de los bots Nova corre completo. El 22 dic 2026 un comentario «//» se tragó media línea y falló cada hora sin que nadie lo viera.
'use strict';
const test = require('node:test'), assert = require('node:assert'), path = require('path'), {spawnSync} = require('child_process');
const root = path.join(__dirname, '..');
function corre(falla) {
  const code = `
    const Module = require('module'), path = require('path'), root = ${JSON.stringify(root)}, saved = {};
    const spec = {interval: '1h', universe: 3}, bot = {id: 'b1', uni: true, status: 'on', mainV: 1, versions: [{v: 1, spec}]};
    const doc = id => ({get: async () => id === 'botlab' ? {id, exists: true, ref: B0, data: () => ({items: JSON.stringify({bots: [bot]})})} : {exists: false}, set: async o => { saved[id] = o; }});
    const col = {doc, parent: {}}, B0 = {parent: col};
    const fake = {initializeApp() {}, credential: {cert: x => x}, firestore: () => ({collectionGroup: () => ({where: () => ({get: async () => ({docs: [{id: 'botlab', ref: B0, data: () => ({items: JSON.stringify({bots: [bot]})})}]})})})})};
    const load = Module._load; Module._load = function (r, p, m) {
      if (r === 'firebase-admin') return fake;
      if (/botlab-engine/.test(r)) return {normalizeSpec: x => x};
      if (/nova-nexus\\.js$/.test(r)) return {};
      if (/botlab-universe/.test(r)) return {learn: async (s, syms) => { if (${falla}) throw new Error('sin velas'); return {by: Object.fromEntries(Array.from({length: 12}, (_, i) => ['M' + i, {h: 1}])), syms}; }};
      if (/botlab-retrain/.test(r)) return {history: async () => []};
      if (/discord-screener/.test(r)) return {topSymbols: async () => ['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'XRPUSDT'].map(symbol => ({symbol}))};
      return load.apply(this, arguments);
    };
    process.env.FIREBASE_SERVICE_ACCOUNT = '{}';
    process.on('exit', () => console.log('GUARDADO ' + JSON.stringify(saved)));
    require(path.join(root, 'scripts/bots-learn.js'));`;
  return spawnSync(process.execPath, ['-e', code], {encoding: 'utf8'});
}
test('cada bot estudia sus monedas y guarda lo que aprendió', () => {
  const r = corre(false), g = JSON.parse(/GUARDADO (.*)/.exec(r.stdout)[1]);
  assert.match(r.stdout, /Estudios hechos: 1\n/); assert.strictEqual(r.status, 0);
  assert.deepStrictEqual(JSON.parse(g.botlab_learn_b1.items).syms, ['BTCUSDT', 'ETHUSDT', 'SOLUSDT']);
});
test('si un estudio falla, la tarea sale con error y no con «ok»', () => {
  const r = corre(true); assert.match(r.stdout, /con falla: 1/); assert.strictEqual(r.status, 1);
});
