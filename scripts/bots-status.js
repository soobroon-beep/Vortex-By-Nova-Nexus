'use strict';
/* Prueba temporal con velas públicas (no lee ni escribe ninguna cuenta): ¿qué forma de aprender por moneda funciona hacia adelante? */
require('../nova-nexus.js'); const NN = globalThis.NovaNexus, DS = require('./discord-screener.js');
const IV = {'15m': 9e5, '1h': 36e5, '4h': 144e5}, DAY = 864e5;
async function hist(sym, iv, want) { const out = []; let end = Date.now(); while (out.length < want) { let raw = null; for (let k = 0; k < 4 && !raw; k++) { try { const r = await fetch(`https://data-api.binance.vision/api/v3/klines?symbol=${sym}&interval=${iv}&limit=1000&endTime=${end}`); if (r.ok) raw = await r.json(); } catch {} } if (!raw || !raw.length) break; out.unshift(...raw.filter(d => d[6] < Date.now()).map(d => ({t: d[0], o: +d[1], h: +d[2], l: +d[3], c: +d[4], v: +d[5]}))); end = raw[0][0] - 1; if (raw.length < 1000) break; } return out; }
const SL = [1, 1.5, 2, 3, 4], TP = [[1, 1.75, 2.75], [1.5, 2.5, 4], [2, 3.5, 5.5], [3, 5, 8]], CF = SL.flatMap(s => TP.map(t => ({s, t}))), BASE = CF.findIndex(c => c.s === 1 && c.t[0] === 1.5);
function sim(C, sg, cf, iv) { // mismas reglas del bot en vivo
  const cost = .0008, R = [], by = new Map(sg.map(s => [s.i, s])); let p = null;
  const end = (px, i, w) => { const d = p.d, g = (px * (1 - d * cost) - p.e) * d; R.push({a: p.t, b: C[i].t + iv, r: g / p.risk * Math.min(1, p.risk / p.e / .002)}); p = null; };
  for (let i = 300; i < C.length; i++) { const c = C[i];
    if (p) { const d = p.d, bad = d > 0 ? c.l : c.h, good = d > 0 ? c.h : c.l; if ((bad - p.sl) * d <= 0) end(d > 0 ? Math.min(p.sl, c.o) : Math.max(p.sl, c.o), i); else if ((good - p.tp[2]) * d >= 0) end(p.tp[2], i); else if ((good - p.tp[1]) * d >= 0) p.sl = p.tp[0]; else if ((good - p.tp[0]) * d >= 0 && (p.sl - p.e0) * d < 0) p.sl = p.e0; }
    const s = by.get(i); if (!s) continue; const d = s.side === 'buy' ? 1 : -1; if (p && p.d !== d) end(c.c, i); if (!p) { const a = Math.abs(c.c - s.sl); if (!(a > 0)) continue; p = {d, t: c.t + iv, e0: c.c, e: c.c * (1 + d * cost), sl: c.c - d * a * cf.s, risk: a * cf.s, tp: cf.t.map(x => c.c + d * a * x)}; } }
  return R; }
const st = (L, mid) => { const f = L => { const w = L.filter(x => x.r > 0), g = w.reduce((a, x) => a + x.r, 0), l = -L.filter(x => x.r <= 0).reduce((a, x) => a + x.r, 0); return `n ${L.length} gana ${(w.length / L.length * 100).toFixed(0)}% prom ${((g - l) / L.length).toFixed(3)} pf ${(g / l).toFixed(2)} total ${(g - l).toFixed(0)}`; }; return f(L) + ` || 1a mitad pf/total: ${f(L.filter(x => x.a < mid)).replace(/.*pf/, '')} · 2a: ${f(L.filter(x => x.a >= mid)).replace(/.*pf/, '')}`; };
(async () => { const top = (await DS.topSymbols(50)).map(t => t.symbol);
  for (const [iv, want] of [['15m', 17000], ['1h', 16000], ['4h', 8000]]) {
    const D = {}, q = [...top]; await Promise.all(Array.from({length: 6}, async () => { while (q.length) { const s = q.shift(), C = await hist(s, iv, want); if (C.length < 900) continue; const sg = NN.compute(C, {}).signals.filter(x => x.i >= 300); D[s] = CF.map(c => sim(C, sg, c, IV[iv])); } }));
    const syms = Object.keys(D), all = syms.flatMap(s => D[s][BASE]), T1 = Math.max(...all.map(x => x.b)), span = {'15m': 170, '1h': 660, '4h': 1300}[iv] * DAY, T0 = T1 - span, warm = T0 + span * .25, mid = (warm + T1) / 2;
    console.log(`\n## ${iv} · ${syms.length} monedas · evaluado ${((T1 - warm) / DAY).toFixed(0)} días`);
    
    const step = {'15m': 1, '1h': 2, '4h': 7}[iv] * DAY;
    for (const lb of [1]) for (const K of [60, 150, 400, 1e9]) for (const gate of ['no', '3 seguidas, vuelve', '3 seguidas, vuelve + hist<0', '3 seguidas, vuelve + hist<.05', '2 seguidas, vuelve + hist<0', '3 seguidas, vuelve + propio<0']) {
      const got = []; let used = 0, tot = 0; const S0 = {}; syms.forEach(s => S0[s] = {free: 0, off: false, n: 0, sh: []});
      for (let t = warm; t < T1; t += step) { const from = t - span * lb, pool = CF.map((_, k) => { let n = 0, z = 0; for (const s of syms) for (const x of D[s][k]) if (x.b <= t && x.a >= from) { n++; z += x.r; } return n ? z / n : 0; });
        for (const s of syms) { let bk = 0, bv = -1e9; CF.forEach((_, k) => { let n = 0, z = 0; for (const x of D[s][k]) if (x.b <= t && x.a >= from) { n++; z += x.r; } const v = (z + K * pool[k]) / (n + K); if (v > bv) { bv = v; bk = k; } }); const o = S0[s]; tot++; let pn = 0, pz = 0; for (const x of D[s][bk]) if (x.b <= t && x.a >= from) { pn++; pz += x.r; } const kh = Math.min(K, 60), hv = gate.includes('propio') ? (pn >= 10 ? pz / pn : 0) : (pz + kh * pool[bk]) / (pn + kh), bad = gate.includes('hist<.05') ? hv < .05 : /hist|propio/.test(gate) ? hv < 0 : true; const G3 = /^[23]/.test(gate), lim = +gate[0]; if (G3 && !bad && o.off) { o.off = false; o.n = 0; }
          const off = gate === 'esperado<0' ? bv < 0 : gate === 'esperado<-.05' ? bv < -.05 : false; if (!off) used++;
          for (const x of D[s][bk]) { if (x.a < t || x.a >= t + step || x.a < o.free) continue; o.free = x.b;
            if (G3) { if (o.off) { o.sh.push(x.r); if (gate.includes('vuelve') && o.sh.length >= 3 && o.sh.slice(-3).reduce((a, b) => a + b, 0) > 0) { o.off = false; o.n = 0; } continue; } got.push(Object.assign({s}, x)); o.n = x.r < 0 ? o.n + 1 : 0; if (o.n >= lim && bad) { o.off = true; o.sh = []; } }
            else if (!off) got.push(x); } } }
      console.log(`mem ${lb} K ${K > 1e6 ? 'solo-grupo' : K} filtro «${gate}» activas ${/^[23]/.test(gate) ? Object.values(S0).filter(o => !o.off).length + ' al final' : (used / tot * 100).toFixed(0) + '%'}: ${got.length ? st(got, mid) : 'sin operaciones'}`); }
  } })().catch(e => { console.log('Error', e.stack); process.exit(1); });
