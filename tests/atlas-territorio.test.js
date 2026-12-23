// Atlas: el territorio tiene memoria (un rango no se reinicia por una vela) y solo termina con una salida confirmada
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path'), A = require('../atlas-core.js');
const mk = ps => ps.map((c, i) => { const o = i ? ps[i - 1] : c; return {t: i * 36e5, o, c, h: Math.max(o, c) + .4, l: Math.min(o, c) - .4, v: 1}; });
const baja = Array.from({length: 60}, (_, i) => 160 - i), rango = n => Array.from({length: n}, (_, i) => 100 + 5 * Math.sin(i / 5));
test('rango largo: empieza donde terminó la caída y mide sus bordes', () => { const T = A.territory(mk([...baja, ...rango(150)])); assert.equal(T.k, 'rango'); assert.ok(T.a >= 50 && T.a <= 75, 'empieza en ' + T.a); assert.ok(Math.abs(T.top - 105) < 1.2 && Math.abs(T.bot - 95) < 1.2); });
test('una falsa salida no lo reinicia; dos cierres afuera que se sostienen sí lo terminan', () => {
  const base = [...baja, ...rango(150)], a0 = A.territory(mk(base)).a; const f = A.territory(mk([...base, 104, 108, 109, 104, 101, 99])); assert.equal(f.k, 'rango'); assert.equal(f.a, a0); assert.ok(f.fake.length >= 1);
  const una = A.territory(mk([...base, 104, 108])); assert.equal(una.k, 'rango'); const s = A.territory(mk([...base, 104, 108, 111, 114, 117, 120, 123, 126])); assert.notEqual(s.k, 'rango'); assert.equal(s.dir, 1); assert.equal(s.prev.a, a0);
  assert.notEqual(A.territory(mk([...base, 104, 108]), {sale: '1 cierre'}).k, 'rango'); });
test('una tendencia no se marca como rango, y con pocas velas no inventa nada', () => { const T = A.territory(mk(Array.from({length: 260}, (_, i) => 100 + i * .6 + 2 * Math.sin(i / 4)))); assert.notEqual(T.k, 'rango'); assert.equal(T.dir, 1); assert.equal(A.territory(mk(rango(30))), null); });
test('cambiar el territorio no toca la acción ni las señales; los ajustes nuevos salen en la ventana', () => {
  const w = {}; require('vm').runInNewContext('var window=this,localStorage={getItem(){return null}};' + fs.readFileSync(path.join(__dirname, '../atlas-core.js'), 'utf8') + fs.readFileSync(path.join(__dirname, '../atlas.js'), 'utf8'), w); const {plan, view} = w.CCTAtlas._, cs = mk([...baja, ...rango(150)]);
  for (const o of [{reg: 0}, {reg: 1, pU: .7}, {reg: -1, pD: .4}, {est: 1, ent: 90, stp: 95, velas: 30}, {est: -1, ent: 102, stp: 110, velas: 0}]) { const d = Object.assign({reg: 0, pU: .2, pR: .7, pD: .1, est: 0, R1: 110, S1: 90, mayor: .5, btc: .4, conf: .5, minCtx: .4, atr: 2, cierre: 102, velas: 9, motivo: 'x', ter: 1}, o), a = plan(d), b = view(d, {tf: '15m', key: 'X', candles: cs}); assert.deepEqual([b.k, b.dir, b.t, b.risk], [a.k, a.dir, a.t, a.risk]); }
  assert.equal(w.CCTAtlas.extra().length, 5); });
