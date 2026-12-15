// Los indicadores comunes en Pine dan los mismos números que los que dibuja VORTEX
const test = require('node:test'), assert = require('node:assert'), fs = require('fs');
const P = require('../pine.js'), I = require('../indicators.js'), S = require('../pine-std.js');
const src = fs.readFileSync(__dirname + '/../app.js', 'utf8'), a = src.indexOf('const STD_SCHEMA_BASE = {'), SC = eval('(' + src.slice(src.indexOf('{', a), src.indexOf('\n};', a) + 2) + ')');
const def = k => Object.fromEntries((SC[k] || []).map(x => [x[0], x[3]]));
let s = 5; const r = () => (s = s * 16807 % 2147483647) / 2147483647, cs = []; { let p = 60000; const t0 = Date.UTC(2026, 10, 1); for (let i = 0; i < 700; i++) { const o = p, c = o + Math.sin(i / 17) * 130 + (r() - .5) * 300; cs.push({t: t0 + i * 36e5, o, h: Math.max(o, c) + r() * 90, l: Math.min(o, c) - r() * 90, c, v: 100 + r() * 60}); p = c; } }
const cl = cs.map(c => c.c), run = k => { const code = S.code(k, def(k)), x = P.run(code, cs, {interval: '1h', symbol: 'BTCUSDT'}); assert.ok(x.ok, k + ': ' + (x.error && x.error.msg + ' línea ' + x.error.line) + '\n' + code); assert.equal(x.warnings.filter(w => w.level === 'unsupported').length, 0, k + JSON.stringify(x.warnings)); assert.ok(!/undefined|NaN/.test(code), k + code); return x; };
const pl = (x, t) => { const q = x.plots.find(p => p.title === t); assert.ok(q, 'plot ' + t + ' en ' + x.plots.map(p => p.title)); return q.values; };
const same = (k, got, want, from = 450, tol = 1e-3) => { let n = 0; for (let i = from; i < cs.length; i++) { if (want[i] == null || (k === 'mfi' && want[i] === 100)) continue; n++; /* sin flujo de salida Pine deja vacío y VORTEX pone 100 */ assert.ok(Math.abs(got[i] - want[i]) <= Math.max(1e-6, Math.abs(want[i]) * tol), `${k} vela ${i}: ${got[i]} ≠ ${want[i]}`); } assert.ok(n > 60, k + ' sin datos'); };
test('todos corren en el motor de VORTEX sin partes sin soporte', () => { for (const k of S.keys) run(k); });
test('mismos números', () => {
  const v = def; same('ema', pl(run('ema20'), 'EMA'), I.ema(cl, v('ema20').len)); same('sma', pl(run('sma200'), 'SMA'), I.sma(cl, v('sma200').len)); same('wma', pl(run('wma20'), 'WMA'), I.wma(cl, v('wma20').len));
  same('rsi', pl(run('rsi'), 'RSI'), I.rsiOf(cl, v('rsi').len)); { const m = I.macd(cl, 12, 26, 9), x = run('macd'); same('macd', pl(x, 'MACD'), m.line || m.macd); }
  same('atr', pl(run('atr'), 'ATR'), I.atr(cs, v('atr').len)); same('obv', (w => w.map(q => q - w[0]))(pl(run('obv'), 'OBV')), (w => w.map(q => q - w[0]))(I.obv(cs)), 5); same('vwap', pl(run('vwap'), 'VWAP'), I.vwap(cs, 36e5));
  { const m = I.stoch(cs, 14, 3, 3), x = run('stoch'); same('%K', pl(x, '%K'), m.k); same('%D', pl(x, '%D'), m.d); } { const m = I.stochRsi(cs, 14, 14, 3, 3), x = run('stochrsi'); same('srsi', pl(x, '%K'), m.k, 450, 1e-2); }
  { const m = I.supertrend(cs, 10, 3), x = run('supertrend'); same('st+', pl(x, 'Alcista'), m.up, 450); same('st-', pl(x, 'Bajista'), m.dn, 450); }
  same('cci', pl(run('cci'), 'CCI'), I.cci(cs, 20)); same('willr', pl(run('willr'), 'Williams %R'), I.willr(cs, 14)); same('mfi', pl(run('mfi'), 'MFI'), I.mfi(cs, 14)); same('roc', pl(run('roc'), 'ROC'), I.roc(cs, 12));
  same('ao', pl(run('ao'), 'AO'), I.awesome(cs, 5, 34)); same('cmf', pl(run('cmf'), 'CMF'), I.cmf(cs, 20)); { const m = I.adx(cs, 14), x = run('adx'); same('adx', pl(x, 'ADX'), m.adx, 450, 1e-2); }
  { const m = I.donchian(cs, 20), x = run('donchian'); same('don', pl(x, 'Superior'), m.up || m.hi); } { const m = I.keltner(cs, 20, 2, 10), x = run('keltner'); same('kel', pl(x, 'Superior'), m.up || m.hi); } { const m = I.psar(cs, .02, .2), x = run('psar'); same('psar', pl(x, 'SAR'), Array.isArray(m) ? m : m.sar || m.v); } { const m = I.ichimoku(cs, 9, 26, 52), x = run('ichimoku'); same('ichi', pl(x, 'Tenkan'), m.t || m.tenkan); }
});
