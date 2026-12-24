// Nova Nexus · Órbita, Quásar y Atlas: datos de futuros para request.security, tarjeta PRO sin código y código solo cifrado
const {test} = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path'), P = require('../pine.js');
const root = path.join(__dirname, '..'), H = 36e5, T0 = Date.UTC(2026, 0, 1), cs = Array.from({length: 60}, (_, i) => ({t: T0 + i * H, o: 100 + i, h: 101 + i, l: 99 + i, c: 100 + i, v: 5}));
const code = '//@version=5\nindicator("x")\ns = "BINANCE:" + syminfo.basecurrency + "USDT.P"\noi = request.security(s + "_OI", timeframe.period, close)\nfr = request.security(s + "_FR", timeframe.period, close)\nplot(oi, "oi")\nplot(fr, "fr")';
const run = sec => P.run(code, cs, {interval: '1h', symbol: 'ETHUSDT', sec});
test('interés abierto y funding: se piden con su clave y llegan a cada vela', () => {
  assert.deepEqual(run().needs.map(n => n.symbol), ['ETHUSDT_OI@dv', 'ETHUSDT_FR@dv']);
  const mk = k => cs.map((c, i) => ({t: c.t, o: i * k, h: i * k, l: i * k, c: i * k, v: 0})), r = run({'ETHUSDT_OI@dv|1h': mk(10), 'ETHUSDT_FR@dv|1h': mk(.001)});
  assert.ok(r.ok); assert.equal(r.plots[0].values[59], 590); assert.equal(r.plots[0].values[30], 300); assert.ok(Math.abs(r.plots[1].values[59] - .059) < 1e-9);
});
test('moneda sin futuros: na y sin aviso', () => { const r = run({'ETHUSDT_OI@dv|1h': [], 'ETHUSDT_FR@dv|1h': []}); assert.ok(r.ok); assert.equal(r.plots[0].values[59], null); assert.equal(r.warnings.length, 0); });
for (const id of ['nova-orbita', 'nova-quasar', 'nova-atlas', 'nova-osc2']) test(id + ': tarjeta PRO, sin código en la página, y el código solo está cifrado', () => {
  const w = {}; require('vm').runInNewContext(fs.readFileSync(path.join(root, 'catalog.js'), 'utf8'), w); const c = w.CCTCatalog.find(x => x.id === id);
  assert.equal(c.tier, 'pro'); assert.equal(c.code, ''); assert.ok(!fs.existsSync(path.join(root, 'catalog', id + '.pine')));
  const e = JSON.parse(fs.readFileSync(path.join(root, 'catalog', id + '.pine.enc'), 'utf8')); for (const k of ['k', 'iv', 'tag', 'ct']) assert.ok(e[k]);
});
test('orbita.js se carga y está en la copia sin conexión', () => { assert.match(fs.readFileSync(path.join(root, 'index.html'), 'utf8'), /src="orbita\.js"/); assert.match(fs.readFileSync(path.join(root, 'sw.js'), 'utf8'), /'orbita\.js'/); });

test('Atlas: el plan sale de las reglas y en rango siempre dice esperar', () => {
  assert.match(fs.readFileSync(path.join(root, 'index.html'), 'utf8'), /src="atlas\.js"/); assert.match(fs.readFileSync(path.join(root, 'sw.js'), 'utf8'), /'atlas\.js'/);
  const w = {}; require('vm').runInNewContext('var window=this;' + fs.readFileSync(path.join(root, 'atlas-core.js'), 'utf8') + fs.readFileSync(path.join(root, 'atlas.js'), 'utf8'), w); const {plan, parse} = w.CCTAtlas._;
  const d = o => Object.assign({reg: 0, pU: .2, pR: .7, pD: .1, est: 0, R1: 110, S1: 90, mayor: .5, btc: .4, conf: .5, minCtx: .4, atr: 2, cierre: 102, velas: 9, motivo: 'x'}, o);
  assert.equal(plan(d({})).k, 'esperar'); assert.equal(plan(d({reg: 1, pU: .7})).t, 'Preparar long'); assert.equal(plan(d({reg: 1, pU: .7, mayor: -.5})).k, 'esperar'); assert.equal(plan(d({reg: -1, pD: .4})).k, 'esperar');
  assert.equal(plan(d({est: -1, ent: 102, stp: 110, velas: 0})).t, 'Entrar short'); assert.equal(plan(d({est: 1, ent: 90, stp: 95, velas: 30})).t, 'Long en curso');
  assert.equal(parse('```json\n{"lectura":"a","opinion":"duda"}\n```').ok, -1); assert.equal(parse('texto suelto').l, 'texto suelto'); assert.equal(parse(''), null);
});

test('relleno entre dos líneas: una sola pieza por color, y se corta donde falta el dato o cambia el color', () => {
  const D = require('../pine-draw.js'), n = 8, fills = []; let pts = 0;
  const g = new Proxy({}, {get: (t, k) => k in t ? t[k] : k === 'fill' ? () => { fills.push([t.fillStyle, pts]); } : k === 'beginPath' ? () => { pts = 0; } : k === 'moveTo' || k === 'lineTo' ? () => { pts++; } : () => ({width: 0}), set: (t, k, v) => { t[k] = v; return true; }});
  const pl = (id, f) => ({id, title: 'x', style: 'line', lw: 1, offset: 0, hidden: true, values: Array.from({length: n}, (_, i) => f(i)), ci: new Array(n).fill(0)});
  const res = {palette: ['#0f0', '#f00'], bgcolors: [], barcolors: [], hlines: [], shapes: [], labels: [], lines: [], boxes: [], tables: [], plots: [pl(0, i => i), pl(1, i => i === 6 ? null : i + 2)], fills: [{a: {kind: 'plot', id: 0}, b: {kind: 'plot', id: 1}, ci: [0, 0, 0, 1, 1, 1, 1, 1], hidden: false}]};
  const cs = Array.from({length: n}, (_, i) => ({t: i, o: 1, h: 1, l: 1, c: 1, v: 1}));
  (D.draw || D.CCTPineDraw.draw)(g, res, {X: i => i * 5, Y: v => v, lo: 0, hi: n, left: 0, right: 50, top: 0, bottom: 50, step: 5, candles: cs, fg: '#fff', text: '#fff'});
  assert.deepEqual(fills, [['#0f0', 6], ['#f00', 8]]);
});
