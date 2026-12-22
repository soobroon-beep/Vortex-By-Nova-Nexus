/* NOVA BOT LAB · prueba de laboratorio (puro, sin DOM; pruebas en tests/botlab-lab.test.js). Corre en botlab-worker.js para no congelar la app.
   Con años de velas reales responde: ¿gana en distintos tipos de mercado?, ¿aguanta si cambio un poco sus números?, ¿aguanta más costos?,
   ¿qué tan mal le puede ir por pura mala suerte (Monte Carlo)?, ¿cómo le fue cada mes?
   · Monte Carlo: vuelve a armar 1.000 historias con bloques de 5 días reales del bot (así se conservan las rachas). Siempre da lo mismo con los mismos datos.
   · Tipo de mercado: según lo que hizo la moneda en los 30 días anteriores (más de +10 % alcista, menos de −10 % bajista, lo demás lateral).
   Nada de esto predice el futuro: sirve para descartar bots frágiles antes de arriesgar dinero. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./botlab-engine.js'), require('./botlab-optimizer.js')); else root.CCTBotLabTest = factory(root.CCTBotLab, root.CCTBotOpt);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (B, O) {
  'use strict';
  const DAY = 864e5, clone = o => JSON.parse(JSON.stringify(o)), sum = a => a.reduce((x, y) => x + y, 0), q = (a, p) => a[Math.min(a.length - 1, Math.max(0, Math.floor(p * a.length)))], r2 = x => Math.round(x * 100) / 100;
  const rng = seed => { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  const symsOf = sp => Array.isArray(sp.basket) && sp.basket.length ? sp.basket : [sp.symbol];
  /* Corre la estrategia en su moneda o en su cesta. by: {sym: velas}, users: {sym: series}, fine: {sym: {t: velas 1m}} */
  function run(by, spec, o) {
    o = o || {}; const per = sym => ({nova: o.nova, user: (o.users || {})[sym] || null, fine: o.fine ? t => (o.fine[sym] || {})[t] : null});
    const sp = B.normalizeSpec(spec); if (Array.isArray(sp.basket) && sp.basket.length) return B.backtestBasket(by, sp, {per}); return B.backtest(by[sp.symbol], sp, per(sp.symbol));
  }
  const ambOf = (res, spec) => res.amb ? (Array.isArray(spec.basket) && spec.basket.length ? res.amb : {n: res.amb.n, ok: res.amb.ok, t: res.amb.t.map(t => [spec.symbol, t])}) : {n: 0, ok: 0, t: []};
  function daily(equity, cap) { const m = new Map(); for (const p of equity) m.set(Math.floor(p.t / DAY), p.e); let prev = cap; return [...m].map(([d, e]) => { const x = {d, r: prev > 0 ? (e - prev) / prev : 0, g: e - prev}; prev = e; return x; }); }
  function monteCarlo(equity, trades, cap, runs) {
    const D = daily(equity, cap), n = D.length; if (n < 30 || trades.length < 20) return null; const R = rng(11 + n), BL = 5, fin = [], dds = [], N = runs || 1000;
    for (let k = 0; k < N; k++) { let e = 1, pk = 1, dd = 0; for (let i = 0; i < n;) { let s = Math.floor(R() * n); for (let j = 0; j < BL && i < n; j++, i++, s++) { e *= 1 + D[s % n].r; if (e > pk) pk = e; const x = (pk - e) / pk; if (x > dd) dd = x; } } fin.push((e - 1) * 100); dds.push(dd * 100); }
    fin.sort((a, b) => a - b); dds.sort((a, b) => a - b); const st = []; for (let k = 0; k < N; k++) { let c = 0, m = 0; for (let i = 0; i < trades.length; i++) { if (trades[Math.floor(R() * trades.length)].net <= 0) { if (++c > m) m = c; } else c = 0; } st.push(m); } st.sort((a, b) => a - b);
    return {runs: N, p5: q(fin, .05), p50: q(fin, .5), p95: q(fin, .95), win: fin.filter(x => x > 0).length / N * 100, dd50: q(dds, .5), dd95: q(dds, .95), half: dds.filter(x => x >= 50).length / N * 100, streak: q(st, .95)};
  }
  /* Mercado de cada día según los 30 días ANTERIORES de la moneda */
  function regimeMap(C) { const m = new Map(); for (const c of C) m.set(Math.floor(c.t / DAY), c.c); const ds = [...m.keys()], out = new Map(); for (const d of ds) { const a = m.get(d - 1), b = m.get(d - 31); if (!(a > 0 && b > 0)) continue; const r = a / b - 1; out.set(d, r > .1 ? 'alcista' : r < -.1 ? 'bajista' : 'lateral'); } return out; }
  function regimes(by, spec, res, cap) { // con cesta se usa la primera moneda (normalmente BTC) como referencia del mercado
    const M = regimeMap(by[symsOf(spec)[0]]), o = {alcista: {days: 0, gain: 0, n: 0}, bajista: {days: 0, gain: 0, n: 0}, lateral: {days: 0, gain: 0, n: 0}}; for (const x of daily(res.equity, cap)) { const k = M.get(x.d); if (k) { o[k].days++; o[k].gain += x.g; } }
    for (const t of res.trades) { const k = M.get(Math.floor(t.entryT / DAY)); if (k) o[k].n++; } for (const k of Object.keys(o)) { o[k].gain = r2(o[k].gain); o[k].pct = r2(o[k].gain / cap * 100); o[k].perMonth = o[k].days ? r2(o[k].pct / o[k].days * 30) : null; } return o;
  }
  function months(equity, cap) { const m = new Map(); for (const p of equity) { const d = new Date(p.t); m.set(d.getUTCFullYear() * 100 + d.getUTCMonth() + 1, p.e); } let prev = cap; return [...m].map(([k, e]) => { const x = [k, r2(prev > 0 ? (e / prev - 1) * 100 : 0)]; prev = e; return x; }); }
  /* Mueve un poco todos sus números (±20 % como máximo) y vuelve a probar: un bot sólido no depende del número exacto */
  function jitter(by, spec, o, n) {
    const dims = O.space(spec); if (!dims.length) return null; const R = rng(23), rows = []; let tries = 0;
    while (rows.length < (n || 24) && tries++ < 200) { const s = clone(spec); for (const d of dims) { const f = 1 + (R() * 2 - 1) * .2, int = Number.isInteger(d.base) && d.base >= 5, v = int ? Math.max(2, Math.round(d.base * f)) : r2(d.base * f) || d.base; O.setP(s, d.path, v); } if (!B.validateSpec(s).ok) continue; try { rows.push(r2(run(by, s, o).metrics.retPct)); } catch { rows.push(null); } if (o.tick) o.tick(rows.length / (n || 24)); }
    const ok = rows.filter(x => x != null).sort((a, b) => a - b); return ok.length ? {n: ok.length, pos: ok.filter(x => x > 0).length, worst: ok[0], mid: q(ok, .5), best: ok[ok.length - 1]} : null;
  }
  function dear(by, spec, o, k) { const s = clone(spec); s.costs = Object.assign({}, s.costs, {feePct: s.costs.feePct * k, slipPct: s.costs.slipPct * k, fundPct: (s.costs.fundPct != null ? s.costs.fundPct : B.FUND_PCT) * k}, s.kind ? {makerPct: (s.costs.makerPct != null ? s.costs.makerPct : .02) * k} : {}); return r2(run(by, s, o).metrics.retPct); }
  /* Requisitos de la prueba de laboratorio. ok: true/false/null (no se puede saber todavía) */
  function checks(L) {
    const it = [], add = (k, t, ok, d) => it.push({k, t, ok, d}), p = x => (x > 0 ? '+' : '') + (Math.round(x * 10) / 10).toLocaleString('es') + ' %', m = L.m;
    add('span', 'Al menos 2 años de historia', L.days >= 700 ? true : null, `Probado en ${L.days >= 365 ? (Math.round(L.days / 36.5) / 10).toLocaleString('es') + ' años' : L.days + ' días'}.`);
    add('n', 'Al menos 100 operaciones', m.n >= 100 ? true : null, `Hizo ${m.n}.`);
    add('net', 'Gana después de todos los costos', m.n >= 20 ? m.retPct > 0 : null, `${p(m.retPct)} en total.`);
    add('last', 'También gana en el último 20 % del tiempo', L.test.n >= 5 ? L.test.net > 0 : null, `${p(L.test.retPct)} en ${L.test.n} operaciones.`);
    add('cost', 'Aguanta el doble de costos', L.cost2 == null ? null : L.cost2 > 0, L.cost2 == null ? 'Sin dato.' : `${p(L.cost2)} con costos al doble.`);
    const J = L.jit; add('jit', 'No depende de números exactos', J ? J.pos / J.n >= .7 : null, J ? `${J.pos} de ${J.n} versiones parecidas también ganan (peor: ${p(J.worst)}).` : 'No tiene números que mover.');
    const M = L.mc; add('mc', 'Gana aun con mala suerte', M ? M.p5 > 0 : null, M ? `En ${M.runs.toLocaleString('es')} historias al azar, las 5 de cada 100 peores terminan en ${p(M.p5)} o menos.` : 'Faltan días u operaciones.');
    add('dd', 'Caída soportable con mala suerte', M ? M.dd95 < 35 : null, M ? `Puede caer hasta ${p(-M.dd95)} (máximo aceptado −35 %).` : 'Faltan días u operaciones.');
    const G = Object.entries(L.reg || {}).filter(([, x]) => x.days >= 45), bad = G.filter(([, x]) => x.pct < -5); add('reg', 'No se hunde en ningún tipo de mercado', G.length < 3 ? null : !bad.length, G.length < 3 ? 'Todavía no vivió los tres tipos de mercado.' : bad.length ? `Pierde en mercado ${bad.map(([k, x]) => `${k} (${p(x.pct)})`).join(' y ')}.` : 'Se sostuvo en alcista, bajista y lateral.');
    add('liq', 'Nunca se liquidó', !L.liq, L.liq ? 'Perdió todo su margen durante la prueba.' : 'Sin liquidaciones.');
    const pass = it.filter(x => x.ok === true).length, no = it.filter(x => x.ok === false).length; return {items: it, pass, total: it.length, ok: pass === it.length, level: pass === it.length ? 'listo' : no ? 'no' : 'falta'};
  }
  /* Prueba completa. res0: el backtest ya corrido con precisión de 1 minuto (si se tiene) */
  function full(by, spec, o, res0) {
    o = o || {}; const sp = B.normalizeSpec(spec), cap = sp.risk.capital, tk = f => { if (o.tick) o.tick(f); }, res = res0 || run(by, sp, o), am = ambOf(res, sp); tk(.1);
    const L = {at: Date.now(), days: res.metrics.days, from: res.from, to: res.to, interval: sp.interval, syms: symsOf(sp), bars: sum(symsOf(sp).map(s => by[s].length)), m: {n: res.metrics.n, retPct: r2(res.metrics.retPct), dd: r2(res.metrics.maxDDPct), win: res.metrics.winRate == null ? null : r2(res.metrics.winRate), pf: res.metrics.pfInf ? 99 : res.metrics.profitFactor == null ? null : r2(res.metrics.profitFactor), exp: r2(res.metrics.exposurePct)},
      bh: r2(res.buyHold.retPct), bhDD: r2(res.buyHold.maxDDPct), test: {n: res.segments.test.n, net: r2(res.segments.test.net), retPct: r2(res.segments.test.retPct)}, amb: am.n, ambOk: am.ok, liq: res.trades.some(t => /LIQUIDACIÓN/.test(t.why)), openLoss: r2(sum(res.trades.filter(t => t.open).map(t => t.net)))};
    L.year = L.days >= 30 && L.m.retPct > -100 ? r2((Math.pow(1 + L.m.retPct / 100, 365 / L.days) - 1) * 100) : null; L.months = months(res.equity, cap); L.reg = regimes(by, sp, res, cap); L.mc = monteCarlo(res.equity, res.trades, cap); tk(.2);
    L.cost2 = dear(by, sp, o, 2); tk(.25); L.jit = jitter(by, sp, Object.assign({}, o, {tick: f => tk(.25 + .75 * f)})); L.exam = checks(L); return L;
  }
  return {run, ambOf, daily, monteCarlo, regimeMap, regimes, months, jitter, checks, full, symsOf};
});
