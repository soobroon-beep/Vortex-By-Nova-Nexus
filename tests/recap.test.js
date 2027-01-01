'use strict';
// Recuento del año: mezcla entre aparatos (siempre el mismo texto), sumas, topes y resumen
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path');
const R = require('../recap.js'), A = 'aparatoPC01', B = 'aparatoCel2';
const mk = y => R.san({y});

test('cada aparato suma en su parte y la mezcla no duplica', () => {
  let a = R.addTo(mk({}), A, {2027: {d: {'0101': 600}, s: {BTCUSDT: 600}, c: {al: 1}}}); const old = a;
  a = R.addTo(a, A, {2027: {d: {'0101': 300}, s: {ETHUSDT: 300}, c: {al: 2}}});
  const b = R.addTo(mk({}), B, {2027: {d: {'0101': 120, '0102': 60}, s: {BTCUSDT: 180}}});
  const m = R.merge(R.merge(a, b), old); // llega tarde una copia vieja: no resta ni suma
  const S = R.summary(2027, m); assert.equal(S.seconds, 1080); assert.equal(S.days, 2); assert.deepEqual(S.symbols, [['BTCUSDT', 780], ['ETHUSDT', 300]]); assert.equal(S.counts.al, 3);
  assert.equal(R.summary(2026, m), null);
});

test('al azar: los dos lados llegan al mismo texto y volver a mezclar no cambia nada', () => {
  let seed = 7; const rnd = n => (seed = (seed * 16807) % 2147483647) % n, maps = ['d', 'h', 's', 'n', 'c', 'af', 'gn', 'rt'];
  const some = () => { let o = mk({}); for (let i = 0; i < 40; i++) o = R.addTo(o, [A, B, 'tableta003'][rnd(3)], {[2026 + rnd(2)]: {[maps[rnd(8)]]: {[['0101', '1012', 'BTCUSDT', 'a@bybit', '0131BTC:L', '9'][rnd(6)]]: 1 + rnd(900)}}}); return JSON.stringify(o); };
  for (let i = 0; i < 300; i++) { const x = some(), y = some(), m = R.mergeStr(x, y); assert.equal(m, R.mergeStr(y, x)); assert.equal(R.mergeStr(m, x), m); assert.equal(R.mergeStr(y, m), m); assert.equal(R.mergeStr(m, m), m); }
});

test('también con más monedas y aparatos de los que caben', () => {
  const many = (off, n) => Object.fromEntries(Array.from({length: n}, (_, i) => ['M' + (i + off), 5 + ((i * 37 + off) % 400)]));
  const x = JSON.stringify(R.addTo(mk({}), A, {2027: {s: many(0, 220)}})), y = JSON.stringify(R.addTo(mk({}), A, {2027: {s: many(90, 220)}})), m = R.mergeStr(x, y);
  assert.equal(Object.keys(R.parse(m).y[2027][A].s).length, 150); assert.equal(m, R.mergeStr(y, x)); assert.equal(R.mergeStr(m, y), m); assert.equal(R.mergeStr(x, m), m);
  let o = mk({}); for (let i = 0; i < 30; i++) o = R.addTo(o, 'aparato' + String(i).padStart(3, '0'), {2027: {d: {'0101': 10 + i}}}); assert.equal(Object.keys(o.y[2027]).length, 16); assert.ok(o.y[2027].aparato029);
});

test('un año completo de uso diario en 2 aparatos, por 3 años, cabe en los ajustes de la cuenta', () => {
  let o = mk({}); const full = y => { const D = {d: {}, h: {}, s: {}, t: {}, n: {}, w: {}, rt: {}, gn: {}, gw: {}, af: {}}; for (let t = new Date(y, 0, 1); t.getFullYear() === y; t = new Date(t.getTime() + 864e5)) { const k = R.mmdd(t); for (const m of ['d', 'gn', 'gw', 'af']) D[m][k] = m === 'd' ? 21600 : 12; D.rt[k + 'BTC:L'] = 2; } for (let i = 0; i < 24; i++) D.h[String(i).padStart(2, '0')] = 300000; for (let i = 0; i < 120; i++) D.s['MONEDA' + i + 'USDT@bybit'] = 90000 + i; for (let i = 0; i < 60; i++) D.n['free:indicador-de-prueba-' + i] = 90000; return D; };
  for (const y of [2027, 2028, 2029]) for (const d of [A, B]) o = R.addTo(o, d, {[y]: full(y)});
  const n = JSON.stringify(o).length; assert.ok(n < 220000, String(n)); assert.equal(Object.keys(o.y).length, 3); assert.equal(R.summary(2028, o).days, 366); assert.equal(R.summary(2028, o).streak.days, 366);
});

test('lo que ven varios aparatos a la vez no se cuenta doble', () => {
  const d = {2027: {af: {'0301': 2}, rt: {'0301BTC:L': 1, '0302ETH:S': 1}, d: {'0301': 5}}}, o = R.addTo(R.addTo(mk({}), A, d), B, d), S = R.summary(2027, o);
  assert.equal(S.alertsFired, 2); assert.deepEqual([S.real.total, S.real.long, S.real.short], [2, 1, 1]); assert.equal(S.seconds, 10);
});

test('Gravedad Cero: una foto repetida no suma, y lo que sale del historial se conserva', () => {
  const t = new Date(2027, 4, 6, 12).getTime(), H = n => ({acc: [{hist: Array.from({length: n}, (_, i) => ({t1: t, net: i % 2 ? 5 : -5}))}]});
  let o = R.addTo(mk({}), A, {}, R.simDays(H(4))); o = R.addTo(o, A, {}, R.simDays(H(4))); o = R.addTo(o, B, {}, R.simDays(H(3))); assert.deepEqual(R.summary(2027, o).sim, {closed: 4, won: 2});
});

test('resumen: racha, mejor día, mes, día de la semana y hora', () => {
  const S = R.summary(2027, R.addTo(mk({}), A, {2027: {d: {'0130': 60, '0131': 60, '0201': 7200, '0203': 60}, h: {'09': 100, '21': 900}}}));
  assert.deepEqual(S.streak, {days: 3, end: '0201'}); assert.deepEqual(S.topDay, ['0201', 7200]); assert.equal(S.topMonth[0], '02'); assert.equal(S.weekday[0], '1'); assert.equal(S.hour[0], '21'); assert.equal(S.since, '0130');
});

test('datos raros no rompen nada', () => {
  for (const x of ['', 'null', '[]', '{"y":5}', '{"y":{"2027":{"aparatoPC01":{"d":{"0101":"x","<b>":9,"0102":-4},"zz":{"a":1}}}}}', '{"y":{"abc":{}}}']) assert.equal(R.mergeStr(x, x), '{"v":1,"y":{}}');
});

test('la app lo carga antes que prefs-sync.js, lo guarda en la cuenta y lo explica en Privacidad', () => {
  const f = n => fs.readFileSync(path.join(__dirname, '..', n), 'utf8'), h = f('index.html'); assert.ok(h.indexOf('src="recap.js"') > 0 && h.indexOf('src="recap.js"') < h.indexOf('src="prefs-sync.js"'));
  assert.match(f('sw.js'), /'recap\.js'/); assert.match(f('prefs-sync.js'), /KEYS = \[[^\]]*'vx_recap'/); assert.match(f('security.js'), /Tu resumen del año/);
});
