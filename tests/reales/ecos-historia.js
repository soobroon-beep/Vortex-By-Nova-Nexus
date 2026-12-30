/* Mide Ecos con velas REALES de Binance Spot, sin mirar el futuro: en miles de momentos del pasado arma el tramo solo, busca ecos anteriores y compara lo que «dijo» con lo que pasó.
   Uso: node tests/reales/ecos-historia.js [carpeta para guardar las velas]   (corre en GitHub Actions: necesita internet; no usa cuentas ni llaves) */
const E = require('../../eco-core.js'), fs = require('fs'), dir = process.argv[2];
const B = 'https://data-api.binance.vision/api/v3/klines', IV = {'1h': 36e5, '4h': 144e5, '1d': 864e5};
async function get(sym, tf, years) { const iv = IV[tf], now = Date.now(), parts = []; for (let t = now - years * 365 * 864e5; t < now; t += 1000 * iv) parts.push(t); const out = []; for (let i = 0; i < parts.length; i += 6) { const r = await Promise.all(parts.slice(i, i + 6).map(async t => { for (let k = 0; k < 4; k++) { try { const x = await fetch(`${B}?symbol=${sym}&interval=${tf}&limit=1000&startTime=${t}`); if (x.ok) return await x.json(); } catch {} await new Promise(z => setTimeout(z, 800 * (k + 1))); } throw new Error(sym + ' ' + tf); })); out.push(...r.flat()); }
  const m = new Map(); for (const d of out) if (d[0] + iv <= now) m.set(d[0], {t: d[0], o: +d[1], h: +d[2], l: +d[3], c: +d[4], v: +d[5]}); return [...m.values()].sort((a, b) => a.t - b.t); }
const pc = (a, b) => b ? (100 * a / b).toFixed(1) + ' %' : '—';
(async () => {
  const T = {}; const add = (k, ok, exp) => { const x = T[k] = T[k] || {n: 0, ok: 0, e: 0}; x.n++; x.ok += ok ? 1 : 0; x.e += exp; }; let ms = 0, runs = 0;
  for (const tf of ['1h', '4h', '1d']) for (const sym of ['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'BNBUSDT', 'XRPUSDT', 'DOGEUSDT']) {
    const C = await get(sym, tf, tf === '1d' ? 9 : 6), S = E.prep(C); if (dir && sym !== 'DOGEUSDT') { fs.mkdirSync(dir, {recursive: true}); fs.writeFileSync(`${dir}/${sym}-${tf}.json`, JSON.stringify(C.map(c => [c.t, c.o, c.h, c.l, c.c, c.v]))); }
    const from = Math.floor(C.length * .4), st = Math.max(tf === '1h' ? 30 : 8, Math.floor((C.length - from) / 700)), t0 = Date.now(); let k = 0;
    for (let e = from; e < C.length - 91; e += st) { const A = E.auto(S, e); if (!A) continue; const R = E.run(C, A.a, A.b, {S}); k++; if (!R || R.sum.n < 8) { add(tf + ' pocos casos', 0, 0); continue; }
      const up = S.c[e + R.H] > S.c[e], s = R.sum, b = s.base;
      add(tf + ' mayoría de los ecos', (s.up * 2 > s.n) === up, s.up * 2 > s.n ? b : 1 - b);
      if (s.read === 'up' || s.read === 'dn') add(tf + ' aviso de diferencia clara', (s.read === 'up') === up, s.read === 'up' ? b : 1 - b);
      if (s.brk && s.brk.up !== s.brk.dn) { const L = R.legs[R.legs.length - 1]; let hi = -1e9, lo = 1e9; for (let i = L.a; i <= L.b; i++) { hi = Math.max(hi, S.h[i]); lo = Math.min(lo, S.l[i]); } let d = 0; for (let i = e + 1; i <= e + R.H; i++) { if (S.c[i] > hi) { d = 1; break; } if (S.c[i] < lo) { d = -1; break; } } if (d) { add(tf + ' salida del rango', (s.brk.up > s.brk.dn) === (d > 0), .5); add(tf + ' salida: regla simple (lado más cercano)', (S.c[e] > (hi + lo) / 2) === (d > 0), .5); const f = (S.c[e] - lo) / (hi - lo); if (f > .35 && f < .65) add(tf + ' salida con precio al centro del rango', (s.brk.up > s.brk.dn) === (d > 0), .5); } }
      let inn = S.c[e + R.H] - S.c[e]; add(tf + ' dentro de la franja 25–75 %', inn >= s.q1[R.H] && inn <= s.q3[R.H], .5); }
    ms += Date.now() - t0; runs += k; console.log(sym, tf, C.length, 'velas ·', k, 'momentos ·', Math.round((Date.now() - t0) / Math.max(1, k)), 'ms cada uno');
  }
  console.log('\nLo que dijo contra lo que pasó (esperado = acertar solo por lo normal de la moneda)'); for (const [k, x] of Object.entries(T)) console.log(k.padEnd(38), String(x.n).padStart(6), 'veces · acertó', pc(x.ok, x.n), '· esperado', pc(x.e, x.n));
})().catch(e => { console.error(e); process.exit(1); });
