// Idioma: el motor de i18n.js y el diccionario i18n-en.js
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');
global.window = {}; require('../i18n-en.js'); const D = window.VX_EN, {make} = require('../i18n.js'), T = make(D);
test('el diccionario conserva cada parte que cambia', () => {
  const ids = s => new Set((s.match(/\{\d+/g) || [])); let n = 0;
  for (const [es, en] of Object.entries(D)) { n++; assert.ok(typeof en === 'string' && en.length, es); for (const i of ids(en)) assert.ok(ids(es).has(i), 'sobra ' + i + '} en: ' + en); }
  assert.ok(n > 6000, 'textos: ' + n);
});
test('traduce textos fijos, con partes, con adornos y en mayúsculas', () => {
  const t = make({'Mi seguimiento': 'My watchlist', '{0} velas': '{0} candles', 'Faltan {0} de {1}': '{1}: {0} left', '{0} bot{1} en vivo': '{0} bot{1||s} live', 'Abierto': 'Open', 'Sol': 'Sun'});
  assert.equal(t('Mi seguimiento'), 'My watchlist'); assert.equal(t('  Mi seguimiento '), ' My watchlist '); assert.equal(t('MI SEGUIMIENTO'), 'MY WATCHLIST');
  assert.equal(t('120 velas'), '120 candles'); assert.equal(t('Faltan 3 de 10'), '10: 3 left'); assert.equal(t('¡Abierto!'), 'Open!');
  assert.equal(t('1 bot en vivo'), '1 bot live'); assert.equal(t('4 bots en vivo'), '4 bots live'); assert.equal(t('Abierto · 5 velas'), 'Open · 5 candles');
});
test('no toca monedas, números ni lo que no conoce', () => {
  for (const s of ['SOL', 'BTC / USDT', '86,420.10', 'LUNA', 'Mi texto raro que nadie tradujo', '', 'x']) assert.equal(T(s), s);
  assert.equal(T(null), null); assert.equal(T(5), 5);
});
test('no deja frases mitad y mitad', () => { const t = make({'{0} líneas{1}': '{0} lines{1}'}); assert.equal(t('Retícula con las líneas de precio'), 'Retícula con las líneas de precio'); });
test('lo ya traducido no vuelve a cambiar', () => { const bad = []; for (const en of Object.values(D)) if (!/\{/.test(en)) { const a = T(en); if (a !== en && T(a) !== a) bad.push(en); } assert.ok(bad.length < 5, bad.slice(0, 9).join(' | ')); });
test('es rápido aun con textos que no conoce', () => { const t0 = Date.now(); for (let i = 0; i < 3000; i++) T('precio ' + i + ' de la operación de prueba con stop y objetivo en velas'); assert.ok(Date.now() - t0 < 2500, (Date.now() - t0) + ' ms'); });
test('los archivos de idioma están conectados', () => {
  const h = fs.readFileSync(path.join(root, 'index.html'), 'utf8'), sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
  assert.ok(h.indexOf('src="i18n.js"') > 0 && h.indexOf('src="i18n.js"') < h.indexOf('src="app.js"')); assert.ok(sw.includes("'i18n.js'") && sw.includes("'i18n-en.js'")); assert.ok(!h.includes('i18n-en.js'), 'el diccionario solo lo pide quien usa la app en inglés');
});
