/* VORTEX · Ecos, el motor (sin DOM; lo usan la app, su proceso aparte y las pruebas).
   Toma un tramo del gráfico (por ejemplo «expansión alcista + rango»), busca en años de velas del mismo activo los tramos con la misma forma
   y mide qué pasó después de cada uno, comparado con lo normal de esa moneda.
   Reglas: solo velas cerradas; un eco cuenta solo si lo que pasó después ya había terminado ANTES del tramo elegido; dos ecos nunca comparten velas;
   si hay pocos casos o el reparto es parecido a lo normal, se dice así. */
(function (root) {
  'use strict';
  const M = 48, M0 = 24, SCALES = [.7, .85, 1, 1.2, 1.4], MIN = 16, MAX = 240, KEEP = 24;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), med = a => { if (!a.length) return NaN; const s = [...a].sort((x, y) => x - y), k = s.length >> 1; return s.length % 2 ? s[k] : (s[k - 1] + s[k]) / 2; };
  const quant = (a, q) => { if (!a.length) return NaN; const s = [...a].sort((x, y) => x - y), p = (s.length - 1) * q, i = Math.floor(p); return s[i] + ((s[i + 1] ?? s[i]) - s[i]) * (p - i); };

  /* Series listas para comparar: precio en logaritmos, recorrido medio de una vela y nube de 100 */
  function prep(C) {
    const n = C.length, c = new Float64Array(n), h = new Float64Array(n), l = new Float64Array(n), tr = new Float64Array(n + 1), at = new Float64Array(n), em = new Float64Array(n); let e = 0;
    for (let i = 0; i < n; i++) { const q = C[i]; c[i] = Math.log(q.c); h[i] = Math.log(q.h); l[i] = Math.log(q.l); const p = i ? c[i - 1] : Math.log(q.o); tr[i + 1] = tr[i] + Math.max(h[i], p) - Math.min(l[i], p); const a = Math.max(0, i - 99); at[i] = (tr[i + 1] - tr[a]) / (i + 1 - a); e = i ? e + (q.c - e) * 2 / 101 : q.c; em[i] = Math.log(e); }
    return {n, c, h, l, tr, at, em};
  }

  /* ── Las partes del tramo: expansión o rango ──
     Reparte las velas en tramos rectos (los que mejor explican el precio) y a cada uno le pone nombre por lo que avanzó contra lo que normalmente se mueve. */
  function fitLegs(S, a, b, maxK) {
    const n = b - a + 1, at = S.at[b] || 1e-9, mn = Math.max(5, Math.round(n / 12)), y = new Float64Array(n); for (let i = 0; i < n; i++) y[i] = (S.c[a + i] - S.c[a]) / at;
    const s1 = new Float64Array(n + 1), sx = new Float64Array(n + 1), sy = new Float64Array(n + 1), sxx = new Float64Array(n + 1), sxy = new Float64Array(n + 1), syy = new Float64Array(n + 1);
    for (let i = 0; i < n; i++) { s1[i + 1] = i + 1; sx[i + 1] = sx[i] + i; sy[i + 1] = sy[i] + y[i]; sxx[i + 1] = sxx[i] + i * i; sxy[i + 1] = sxy[i] + i * y[i]; syy[i + 1] = syy[i] + y[i] * y[i]; }
    const cost = (i, j) => { const m = j - i, X = sx[j] - sx[i], Y = sy[j] - sy[i], XX = sxx[j] - sxx[i] - X * X / m, XY = sxy[j] - sxy[i] - X * Y / m, YY = syy[j] - syy[i] - Y * Y / m; return Math.max(0, XX > 0 ? YY - XY * XY / XX : YY); };
    const K = Math.min(maxK || 6, Math.floor(n / mn)), D = [], P = []; for (let k = 0; k <= K; k++) { D.push(new Float64Array(n + 1).fill(Infinity)); P.push(new Int32Array(n + 1)); } D[0][0] = 0;
    for (let k = 1; k <= K; k++) for (let j = k * mn; j <= n; j++) for (let i = (k - 1) * mn; i <= j - mn; i++) { const v = D[k - 1][i] + cost(i, j); if (v < D[k][j]) { D[k][j] = v; P[k][j] = i; } }
    let best = 1, bv = Infinity; const pen = 3 * Math.log(n) * Math.max(.6, D[K][n] / n); for (let k = 1; k <= K; k++) { const v = D[k][n] + pen * k; if (v < bv) { bv = v; best = k; } }
    const cut = [n]; for (let k = best, j = n; k > 0; k--) { j = P[k][j]; cut.unshift(j); }
    const L = []; for (let i = 0; i < cut.length - 1; i++) { const A = a + cut[i], B = a + cut[i + 1] - 1; L.push(name(S, A, B, at)); }
    { const big = Math.max(...L.map(x => Math.abs(x.net))); for (const x of L) if (Math.abs(x.net) < big * .25) x.k = 'rg'; } // un vaivén chico dentro del rango no es otra expansión
    for (let i = 1; i < L.length;) { if (L[i].k === L[i - 1].k) { const q = name(S, L[i - 1].a, L[i].b, at); q.k = L[i].k; L.splice(i - 1, 2, q); } else i++; }
    return L;
  }
  function name(S, a, b, at) { const m = b - a + 1, c0 = S.c[Math.max(0, a - 1)], net = (S.c[b] - c0) / at; let path = 0; for (let i = a; i <= b; i++) path += Math.abs(S.c[i] - S.c[Math.max(0, i - 1)]); const eff = path > 0 ? Math.abs(S.c[b] - c0) / path : 0, k = Math.abs(net) >= 2.6 && Math.abs(net) / Math.sqrt(m) >= .75 && eff >= .2 ? (net > 0 ? 'up' : 'dn') : 'rg'; return {a, b, k, net}; }
  const WORD = {up: 'Expansión alcista', dn: 'Expansión bajista', rg: 'Rango'};
  const title = L => { const w = L.map((x, i) => i ? (x.k === 'rg' ? 'rango' : x.k === 'up' ? 'expansión alcista' : 'expansión bajista') : WORD[x.k]); return w.join(' + '); };
  const legsOf = (S, a, b) => { const L = fitLegs(S, a, b, 4); while (L.length > 3) { let k = 0; for (let i = 1; i < L.length; i++) if (L[i].b - L[i].a < L[k].b - L[k].a) k = i; const j = k ? k - 1 : 1, p = Math.min(k, j), big = L[k].b - L[k].a > L[j].b - L[j].a ? L[k] : L[j], q = {a: L[p].a, b: L[p + 1].b, k: big.k, net: big.net}; L.splice(p, 2, q); for (let i = 1; i < L.length;) { if (L[i].k === L[i - 1].k) L.splice(i - 1, 2, {a: L[i - 1].a, b: L[i].b, k: L[i].k, net: L[i - 1].net + L[i].net}); else i++; } } return L; };

  /* Tramo que propone al abrir: lo último que hizo el precio y lo que hizo justo antes (la expansión y su rango, o el rango y su salida) */
  function auto(S, end) {
    const b = Math.min(end == null ? S.n - 1 : end, S.n - 1), a0 = Math.max(0, b - 149); if (b - a0 < 40) return null; const L = fitLegs(S, a0, b, 7); let i = L.length - 1, a = L[i].a;
    if (i > 0) { i--; a = L[i].a; } while (i > 0 && b - a + 1 < 28) { i--; a = L[i].a; }
    a = clamp(a, b - 149, b - 23); return {a, b};
  }

  /* ── Comparar formas ── */
  function shape(S, a, b, m, out) { // cierre del tramo en m puntos, centrado y a una misma escala; regresa [media, desviación]
    const k = (b - a) / (m - 1); let s = 0, q = 0; for (let i = 0; i < m; i++) { const x = a + i * k, j = Math.floor(x), f = x - j, v = f > 1e-9 ? S.c[j] + (S.c[j + 1] - S.c[j]) * f : S.c[j]; out[i] = v; s += v; q += v * v; }
    s /= m; q = Math.sqrt(Math.max(0, q / m - s * s)); if (q > 0) for (let i = 0; i < m; i++) out[i] = (out[i] - s) / q; return [s, q];
  }
  function width(S, a, b, out) { let s = 0; for (let i = 0; i < 6; i++) { const x = a + Math.round((b + 1 - a) * i / 6), y = a + Math.round((b + 1 - a) * (i + 1) / 6), v = (S.tr[y] - S.tr[x]) / Math.max(1, y - x); out[i] = v; s += v; } s /= 6; for (let i = 0; i < 6; i++) out[i] = s > 0 ? out[i] / s : 1; } // dónde se abrió y dónde se apretó
  function warp(p, q, m) { // distancia que perdona pequeños desfases (una parte un poco más larga o más corta)
    const r = Math.max(2, Math.round(m * .08)); let A = new Float64Array(m + 1).fill(Infinity), B = new Float64Array(m + 1); A[0] = 0;
    for (let i = 1; i <= m; i++) { B.fill(Infinity); for (let j = Math.max(1, i - r); j <= Math.min(m, i + r); j++) { const d = p[i - 1] - q[j - 1]; B[j] = d * d + Math.min(A[j - 1], A[j] + .02, B[j - 1] + .02); } const t = A; A = B; B = t; }
    return Math.sqrt(A[m] / m);
  }

  const horizon = len => clamp(Math.round(len * .6 / 2) * 2, 8, 90);

  /* Busca los ecos del tramo [a, b]. o: {H, same: misma tendencia, zone: misma zona de precio, from: índice más viejo permitido} */
  function find(C, a, b, o) {
    o = o || {}; const S = o.S || prep(C), len = b - a + 1; if (!(len >= MIN && len <= MAX) || b >= S.n) return null; const H = o.H || horizon(len), lo = Math.max(100, o.from || 0);
    const p0 = new Float64Array(M0), q0 = new Float64Array(M0), p = new Float64Array(M), q = new Float64Array(M), w = new Float64Array(6), w1 = new Float64Array(6);
    shape(S, a, b, M0, p0); const [, sd] = shape(S, a, b, M, p); if (!(sd > 0)) return null; width(S, a, b, w); const amp = sd / (S.at[b] * Math.sqrt(len)), side = S.c[b] >= S.em[b] ? 1 : -1;
    const top = [], CAP = 900; let bar = Infinity, seen = 0; const trim = () => { top.sort((x, y) => x.d - y.d); if (top.length > CAP) top.length = CAP; bar = top.length >= CAP ? top[top.length - 1].d : Infinity; };
    for (const s of SCALES) { const L = Math.round(len * s), Hs = Math.max(4, Math.round(H * s)); if (L < 12) continue; const st = Math.max(1, Math.floor(L / 30));
      for (let e = lo + L - 1; e + Hs < a; e += st) { // lo que pasó después terminó antes de que empezara el tramo de hoy
        if (o.same && (S.c[e] >= S.em[e] ? 1 : -1) !== side) continue; if (o.zone && Math.abs(S.c[e] - S.c[b]) > .1) continue; seen++;
        const [, z] = shape(S, e - L + 1, e, M0, q0); if (!(z > 0)) continue; const r = Math.abs(Math.log(z / (S.at[e] * Math.sqrt(L)) / amp)); if (r > .75) continue; // el tamaño del movimiento también cuenta: un rango quieto no es eco de una expansión
        let d = 0; for (let i = 0; i < M0; i++) { const x = p0[i] - q0[i]; d += x * x; } d = d / M0 + r * r * .15; if (d < bar) { top.push({e, L, Hs, d}); if (top.length >= CAP * 2) trim(); } } }
    trim(); const cand = [];
    for (const t of top) for (let k = -1; k <= 1; k++) { const e = t.e + k * Math.max(1, Math.floor(t.L / 60)), x = e - t.L + 1; if (k && t.L < 60) continue; if (x < lo || e + t.Hs >= a) continue; const [, z] = shape(S, x, e, M, q); if (!(z > 0)) continue; width(S, x, e, w1);
      const r = Math.abs(Math.log(z / (S.at[e] * Math.sqrt(t.L)) / amp)); let v = 0; for (let i = 0; i < 6; i++) v += Math.abs(Math.log((w1[i] + .05) / (w[i] + .05))); v /= 6; const dw = warp(p, q, M), endD = Math.abs(p[M - 1] - q[M - 1]);
      const form = clamp(1 - dw * dw * 1.1 - endD * .08, 0, 1), size = clamp(1 - r / 1.2, 0, 1), vol = clamp(1 - v / 1.1, 0, 1); cand.push({a: x, b: e, s: t.L / len, Hs: t.Hs, z, form, size, vol, sim: form * .72 + size * .14 + vol * .14}); }
    cand.sort((x, y) => y.sim - x.sim); const out = [], min = o.min || .8;
    for (const m of cand) { if (m.sim < min || out.length >= (o.keep || KEEP)) break; if (out.some(x => m.a <= x.b && m.b >= x.a)) continue; out.push(m); }
    for (const m of out) tail(S, m, H, sd);
    return {a, b, len, H, sd, amp, legs: legsOf(S, a, b), side, list: out, seen};
  }

  /* Lo que pasó después de un eco, llevado al tamaño del tramo de hoy: path[k] = cambio (en logaritmos) k velas después */
  function tail(S, m, H, sd) {
    const f = sd / m.z, P = new Float64Array(H + 1), e = m.b, last = e + m.Hs; for (let k = 1; k <= H; k++) { const x = Math.min(last, e + k * m.Hs / H), j = Math.floor(x), g = x - j, v = g > 1e-9 ? S.c[j] + (S.c[j + 1] - S.c[j]) * g : S.c[j]; P[k] = (v - S.c[e]) * f; }
    let hi = -Infinity, lo = Infinity; for (let j = e + 1; j <= last; j++) { if (S.h[j] > hi) hi = S.h[j]; if (S.l[j] < lo) lo = S.l[j]; }
    m.f = f; m.path = P; m.end = P[H]; m.up = P[H] > 0; m.real = Math.exp(S.c[last] - S.c[e]) - 1; m.hi = (hi - S.c[e]) * f; m.lo = (lo - S.c[e]) * f; m.t = m.b;
  }

  /* Por dónde salió del rango final: el primer cierre fuera, dentro de lo que se mide */
  function breakout(S, r) {
    const L = r.legs[r.legs.length - 1]; if (!L || L.k !== 'rg') return null; const part = (L.b - L.a + 1) / r.len, o = {up: 0, dn: 0, no: 0};
    for (const m of r.list) { const n = Math.max(4, Math.round((m.b - m.a + 1) * part)); let hi = -Infinity, lo = Infinity; for (let i = m.b - n + 1; i <= m.b; i++) { if (S.h[i] > hi) hi = S.h[i]; if (S.l[i] < lo) lo = S.l[i]; } let k = 'no'; for (let i = m.b + 1; i <= m.b + m.Hs; i++) { if (S.c[i] > hi) { k = 'up'; break; } if (S.c[i] < lo) { k = 'dn'; break; } } m.brk = k; o[k]++; }
    return o;
  }

  function soft(P, w) { const n = P.length, o = Float64Array.from(P); for (let i = 1; i < n - 1; i++) { const r = Math.min(w, i, n - 1 - i); let s = 0; for (let j = i - r; j <= i + r; j++) s += o[j]; P[i] = s / (2 * r + 1); } } // solo para dibujar: el final (lo que se cuenta) queda igual
  /* Resumen: cuántos subieron, lo normal de la moneda y si la diferencia dice algo */
  function sum(S, r, from) {
    const L = r.list, n = L.length, H = r.H, up = L.filter(m => m.up).length; let bu = 0, bn = 0; for (let i = Math.max(100, from || 0); i + H < r.a; i += Math.max(1, Math.floor(H / 4))) { bn++; if (S.c[i + H] > S.c[i]) bu++; }
    const base = bn ? bu / bn : .5, z = n ? (up - n * base) / Math.sqrt(Math.max(1e-9, n * base * (1 - base))) : 0, mid = new Float64Array(H + 1), q1 = new Float64Array(H + 1), q3 = new Float64Array(H + 1);
    for (let k = 1; k <= H; k++) { const a = L.map(m => m.path[k]); mid[k] = med(a); q1[k] = quant(a, .25); q3[k] = quant(a, .75); }
    for (const P of [mid, q1, q3]) soft(P, Math.max(1, Math.round(H / 14)));
    const read = n < 8 ? 'few' : Math.abs(z) < 1.96 ? 'even' : z > 0 ? 'up' : 'dn';
    return {n, up, dn: n - up, base, z, read, mid, q1, q3, med: n ? Math.exp(mid[H]) - 1 : 0, best: n ? Math.exp(med(L.map(m => m.hi))) - 1 : 0, worst: n ? Math.exp(med(L.map(m => m.lo))) - 1 : 0, brk: breakout(S, r)};
  }
  function run(C, a, b, o) { o = o || {}; const S = o.S || prep(C), r = find(C, a, b, Object.assign({}, o, {S})); if (!r) return null; r.sum = sum(S, r, o.from); r.title = title(r.legs); return r; }

  const api = {prep, auto, find, run, legsOf, title, horizon, MIN, MAX, med, quant};
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.CCTEcoCore = api;

  /* Proceso aparte: guarda las velas de una moneda y contesta búsquedas sin congelar el gráfico */
  if (typeof WorkerGlobalScope !== 'undefined' && root instanceof WorkerGlobalScope) {
    let C = [], S = null, key = '';
    root.onmessage = e => { const m = e.data; try {
      if (m.op === 'set') { const f = m.buf, n = f.length / 5; C = new Array(n); for (let i = 0; i < n; i++) { const k = i * 5; C[i] = {t: f[k], o: f[k + 1], h: f[k + 2], l: f[k + 3], c: f[k + 4]}; } S = prep(C); key = m.key; return root.postMessage({id: m.id, ok: true}); }
      if (m.key !== key) throw new Error('velas');
      if (m.op === 'auto') return root.postMessage({id: m.id, ok: true, res: auto(S, m.end)});
      root.postMessage({id: m.id, ok: true, res: run(C, m.a, m.b, Object.assign({S}, m.o))});
    } catch (x) { root.postMessage({id: m.id, ok: false, error: String(x && x.message || x)}); } };
  }
})(typeof self !== 'undefined' ? self : globalThis);
