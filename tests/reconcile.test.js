// Dos aparatos con la misma cuenta: la mezcla se hace pieza por pieza contra la última copia en común (sync-core.js).
const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const S = require('../sync-core.js'), src = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
const paneSizes = src.slice(src.indexOf('const DEVS = ['), src.indexOf('/* Preferencias de interfaz')), wrap = src.slice(src.indexOf('function mergePaneProfiles('), src.indexOf('const CLOUD_MAX'));
const rec3 = vm.runInNewContext('const window = {};' + paneSizes + wrap + 'reconcile', {CCTSync: S});
const J = x => JSON.parse(JSON.stringify(x)), reconcile = (l, r, b) => J(rec3(b ? S.base(b) : null, J(l), J(r)));
const g = (...ids) => ids.map(id => ({id, name: id}));
const local = {rev: 200, listRev: 200, symbols: ['BTC', 'ETH', 'SOL'], groups: g('c', 'a', 'b'), symGroup: {ETH: 'c', SOL: 'a'}, symColor: {BTC: '#ff9800'}, alerts: []};
const remote = {rev: 300, listRev: 100, symbols: ['BTC', 'ETH', 'SOL', 'XRP'], groups: g('a', 'b', 'c'), symGroup: {ETH: 'a', SOL: 'a', XRP: 'b'}, symColor: {XRP: '#f23645'}, alerts: []};
test('gana la lista cambiada más recientemente en este dispositivo', () => {
  const m = reconcile(local, remote);
  assert.deepEqual(m.groups.map(x => x.id), ['c', 'a', 'b']);
  assert.deepEqual(m.symGroup, {ETH: 'c', SOL: 'a', XRP: 'b'});
  assert.deepEqual(m.symColor, {BTC: '#ff9800', XRP: '#f23645'});
  assert.deepEqual(m.symbols, ['BTC', 'ETH', 'SOL', 'XRP']);
});
test('si la nube tiene la lista más nueva, manda la nube y se conserva lo local nuevo', () => {
  const m = reconcile({...local, listRev: 50, symbols: [...local.symbols, 'ADA']}, remote);
  assert.deepEqual(m.groups.map(x => x.id), ['a', 'b', 'c']);
  assert.deepEqual(m.symGroup.ETH, 'a');
  assert.ok(m.symbols.includes('ADA') && m.symbols.includes('XRP'));
});
test('dos dispositivos que guardan a la vez conservan sus alturas, también en la misma pestaña', () => {
  const data = (pc, movil, at, icon) => {
    const panes = {pc, movil};
    return {ui: {panes, icon}, kAt: {ui: at}, tabs: [{id: 'tab1', cfg: {pn: {byMode: panes}}}]};
  };
  const size = (rsi, at) => ({paneH: {rsi}, paneScale: 1.25, sizeAt: at});
  const pc = data(size(.34, 200), size(.12, 50), 200, 'i02');
  const phone = data(size(.18, 80), size(.09, 220), 220, 'i03');
  for (const [a, b] of [[pc, phone], [phone, pc]]) {
    const m = reconcile(a, b);
    assert.equal(m.ui.icon, 'i03');
    for (const panes of [m.ui.panes, m.tabs[0].cfg.pn.byMode]) {
      assert.equal(panes.pc.paneH.rsi, .34);
      assert.equal(panes.movil.paneH.rsi, .09);
    }
  }
});
test('restablecer la altura automática en PC conserva el tamaño del móvil', () => {
  const pc = {ui: {panes: {pc: {paneH: {}, sizeAt: 30}}}};
  const phone = {ui: {panes: {pc: {paneH: {rsi: .3}, sizeAt: 10}, movil: {paneH: {rsi: 100}}}}};
  const m = reconcile(pc, phone);
  assert.deepEqual(m.ui.panes.pc.paneH, {});
  assert.equal(m.ui.panes.movil.paneH.rsi, 100);
});

const cfg = (...on) => ({indicators: Object.fromEntries(['ema', 'rsi', 'macd'].map(k => [k, on.includes(k)])), stdParams: {}, stdHide: {}, pine: []});
const st = o => ({rev: 1, symbol: 'BTC', interval: '1h', ctype: 'candles', tab: 'aaa', symbols: ['BTC'], groups: [], symGroup: {}, symColor: {}, wlists: [], wlCur: '', drawings: {BTC: [{id: 'd1', p: 1}, {id: 'd2', p: 2}]}, alerts: [], designs: [], ui: {}, ...cfg('ema'),
  tabs: [{id: 'aaa', s: 'BTC', i: '1h', c: 'candles', dk: '', cfg: cfg('ema')}, {id: 'bbb', s: 'ETH', i: '4h', c: 'candles', dk: 'bbb', cfg: cfg('macd')}], ...o});
const abrir = (s, id) => { const t = s.tabs.find(x => x.id === id); return {...s, tab: id, symbol: t.s, interval: t.i, ctype: t.c, ...J(t.cfg)}; };
const on = s => Object.keys(s.indicators).filter(k => s.indicators[k]).join();
test('cada aparato conserva su pestaña abierta y los indicadores no se mezclan', () => {
  const b = st(), pc = abrir(b, 'bbb'), cel = J(b); pc.indicators.rsi = true; cel.indicators.macd = true;
  const m = reconcile(cel, pc, b); assert.equal(m.tab, 'aaa'); assert.equal(m.symbol, 'BTC'); assert.equal(on(m), 'ema,macd'); assert.equal(on(abrir(m, 'bbb')), 'rsi,macd');
  const n = reconcile(pc, m, b); assert.equal(n.tab, 'bbb'); assert.equal(on(n), 'rsi,macd'); assert.equal(on(abrir(n, 'aaa')), 'ema,macd');
});
test('dibujos: agregar, borrar y editar a la vez', () => {
  const b = st(), l = J(b), r = J(b); l.drawings.BTC = [{id: 'd2', p: 9}, {id: 'l', p: 3}]; r.drawings.BTC = [{id: 'd1', p: 1}, {id: 'd2', p: 2}, {id: 'r', p: 4}];
  assert.deepEqual(reconcile(l, r, b).drawings.BTC.map(d => d.id + d.p).sort(), ['d29', 'l3', 'r4']);
  const e = J(b); e.drawings.BTC[0].p = 7; assert.ok(reconcile(l, e, b).drawings.BTC.some(d => d.p === 7)); // editar gana sobre borrar
  const all = J(b); delete all.drawings.BTC; assert.equal(reconcile(all, b, b).drawings.BTC, undefined); // borrar todos se respeta
});
test('sin copia en común no se pierde ningún dibujo', () => {
  const l = st({drawings: {BTC: [{id: 'x'}]}}), m = reconcile(l, st()); assert.deepEqual(m.drawings.BTC.map(d => d.id).sort(), ['d1', 'd2', 'x']);
});
test('cerrar una pestaña: el otro aparato pasa a la de junto solo si era la suya', () => {
  const b = st(), r = J(b); r.tabs = r.tabs.filter(t => t.id !== 'bbb'); assert.equal(reconcile(b, r, b).tab, 'aaa'); const m = reconcile(abrir(b, 'bbb'), r, b); assert.equal(m.tab, 'aaa'); assert.equal(on(m), 'ema');
});
test('dibujos repetidos o sin id no se pierden', () => { const b = st(), r = J(b); r.drawings.BTC.push({id: 'd1', p: 5}, {p: 6}); assert.equal(reconcile(b, r, b).drawings.BTC.length, 4); });
test('deshacer revierte solo ese paso', () => {
  const a = {BTC: [{id: '1'}]}, z = {BTC: [{id: '1'}, {id: '2'}]}, now = {BTC: [{id: '1'}, {id: '2'}, {id: 'otro'}]}; assert.deepEqual(S.key3('drawings', z, a, now).BTC.map(d => d.id), ['1', 'otro']);
});
test('miles de cambios al azar entre 3 aparatos: todos terminan igual y no se pierde nada', () => {
  let seed = 5; const rnd = n => (seed = seed * 16807 % 2147483647) % n;
  for (let run = 0; run < 60; run++) {
    let cloud = st(), id = 0; const vivos = new Set(['d1', 'd2']), dev = [0, 1, 2].map(() => ({s: J(cloud), b: S.base(cloud)}));
    const sync = d => { let m = J(rec3(d.b, J(d.s), J(cloud))); if (!S.eq(S.base(m), S.base(cloud))) cloud = J(m); d.s = J(m); d.b = S.base(cloud); };
    for (let k = 0; k < 40; k++) { const d = dev[rnd(3)], L = d.s.drawings.BTC || (d.s.drawings.BTC = []);
      switch (rnd(6)) { case 0: case 1: { const n = 'n' + ++id; L.push({id: n, p: rnd(99)}); vivos.add(n); break; } case 2: if (L.length) { const i = rnd(L.length); vivos.delete(L[i].id); const x = L[i].id; for (const q of dev) if (q !== d) sync(q); sync(d); d.s.drawings.BTC = (d.s.drawings.BTC || []).filter(y => y.id !== x); sync(d); for (const q of dev) sync(q); } break;
        case 3: d.s = abrir({...d.s, tabs: d.s.tabs.map(t => t.id === d.s.tab ? {...t, cfg: {indicators: d.s.indicators, stdParams: {}, stdHide: {}, pine: []}} : t)}, rnd(2) ? 'aaa' : 'bbb'); break; case 4: d.s.indicators = {...d.s.indicators, rsi: !!rnd(2)}; break; default: sync(d); } }
    for (let i = 0; i < 3; i++) dev.forEach(sync);
    assert.ok(S.eq(S.base(dev[0].s), S.base(dev[1].s)) && S.eq(S.base(dev[1].s), S.base(dev[2].s))); assert.deepEqual(cloud.drawings.BTC.map(d => d.id).sort(), [...vivos].sort());
  }
});
test('un aparato nuevo no mete sus valores de fábrica en la cuenta, y crear listas en otro no revive monedas borradas', () => {
  const l1 = {id: 'l1', name: 'Cripto', symbols: ['BTC'], groups: [], symGroup: {}, symColor: {}}, R = st({wlists: [l1], wlCur: 'l1'}), L = st({symbols: ['BTC', 'BNB', 'XRP'], tab: 'zzz', tabs: [{id: 'zzz', s: 'BTC', i: '1h', c: 'candles', dk: ''}]});
  const m = J(S.merge('igual', J(L), J(R))); assert.deepEqual(m.symbols, ['BTC']); assert.equal(m.tab, 'aaa'); assert.ok(S.eq(S.base(m), S.base(R)));
  const b = st({symbols: ['BTC', 'BNB']}), q = J(b); q.symbols.push('SOL'); assert.deepEqual(reconcile(q, R, b).symbols.sort(), ['BTC', 'SOL']);
});

test('Oscilador único: el «Oscilador 2» se convierte con sus ajustes, sin duplicados y sin tocar lo demás', () => {
  const p1 = {sid: 'cat:nova-osc', on: true, inputs: {3: '#111111'}}, p2 = {sid: 'cat:nova-osc2', on: true, inputs: {3: '#12a38c', 22: 30, 23: 5, 24: 14, 50: 20}, style: {fills: {0: {on: false}}}}, atlas = {sid: 'cat:nova-atlas', on: true, inputs: {22: 1}};
  const s = {pine: [p1, atlas, p2], tabs: [{id: 'a', snap: {pine: [p2]}}, {id: 'b', snap: {pine: [p1]}}], designs: [{snap: {pine: [p2, p1]}}], alerts: [{id: 'x', src: 'pine', sid: 'cat:nova-osc'}, {id: 'y', src: 'pine', sid: 'cat:nova-osc2'}], ui: {paneH: {'cat:nova-osc': 90, 'cat:nova-osc2': 160}, order: ['cat:nova-osc', 'vol', 'cat:nova-osc2']}};
  const copia = J(s), r = S.oneOsc(s), nuevo = {sid: 'cat:nova-osc', on: true, inputs: {3: '#12a38c', 49: 30, 50: 5, 22: 14, 48: 20}, style: p2.style};
  assert.deepEqual(s, copia); assert.ok(!JSON.stringify(r).includes('nova-osc2'));
  assert.deepEqual(r.pine, [atlas, nuevo]); assert.deepEqual(r.tabs.map(t => t.snap.pine), [[nuevo], [p1]]); assert.deepEqual(r.designs[0].snap.pine, [nuevo]);
  assert.deepEqual(r.alerts.map(a => [a.id, a.sid]), [['x', 'cat:nova-osc'], ['y', 'cat:nova-osc']]); assert.deepEqual(r.ui, {paneH: {'cat:nova-osc': 160}, order: ['cat:nova-osc', 'vol']});
  assert.equal(S.oneOsc(r), r); const viejo = {pine: [p1]}; assert.equal(S.oneOsc(viejo), viejo);
});
