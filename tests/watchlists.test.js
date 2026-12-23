const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const app = fs.readFileSync(__dirname + '/../app.js', 'utf8');

test('varias listas de seguimiento: saneado, sincronización y botón «Listas»', () => {
  assert.match(app, /wlists: \[\], wlCur: ''/);                       // valores por defecto
  assert.match(app, /o\.wlists = wl; o\.wlCur = /);                     // saneado
  assert.match(app, /K_SKIP = new Set\(\[[^\]]*'wlists', 'wlCur'/);    // viajan con la lista (listRev), no por partes
  assert.match(app, /function wlSwitch\(id\)/);
  assert.match(app, /id = 'wlListsBtn'/);
  assert.match(app, /!o\.symbols\.length && !o\.wlists\.length/);       // una lista nueva puede quedar vacía
});

test('dos aparatos en listas distintas: las monedas de una lista no pasan a la otra', () => {
  const S = require('../sync-core.js'), l = (id, ...symbols) => ({id, name: id, symbols, groups: [], symGroup: {}, symColor: {}}), st = (cur, a, b, rev) => ({wlists: [l('a', ...a), l('b', ...b)], wlCur: cur, ...l('', ...(cur === 'a' ? a : b)), listRev: rev, tabs: []});
  const base = st('a', ['BTC'], ['EUR'], 1), uno = st('a', ['BTC', 'SOL'], ['EUR'], 2), dos = st('b', ['BTC'], ['EUR', 'GBP'], 3);
  for (const m of [S.merge(S.base(base), uno, dos), S.merge(S.base(base), dos, uno)]) { const of = id => m.wlists.find(x => x.id === id).symbols; assert.deepEqual(of('a'), ['BTC', 'SOL']); assert.deepEqual(of('b'), ['EUR', 'GBP']); assert.deepEqual(m.symbols, of(m.wlCur)); }
});

test('niveles exactos en los ajustes de cada herramienta', () => {
  assert.match(app, /function dLevelKeys\(d\)/);
  assert.match(app, /\['a', 'Entrada', d\.a\.p\], \['sp', 'Stop loss', st\], \['b', 'Take profit \(objetivo\)', d\.b\.p\]/);
  assert.match(app, /if \(k === 'lvok'\) \{ dApplyLevels\(\); return; \}/);
});

test('hasta 10 gráficos con asistente (moneda y plantilla de cada uno)', () => {
  assert.match(app, /const LAY_PANES = \{[^}]*'10': 9\}/);
  assert.match(app, /const BIG_GRID = \{'6': \[3, false\], '7': \[4, true\], '8': \[4, false\], '9': \[5, true\], '10': \[5, false\]\}/);
  assert.match(app, /function paneWizard\(ly\)/);
  assert.match(app, /e\.data\.cct !== 'paneSetup'/);
  assert.match(app, /Math\.min\(10, Math\.max\(2/);
});
