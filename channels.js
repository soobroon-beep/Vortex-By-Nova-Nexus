/* Figuras dinámicas de VORTEX (antes «Canales dinámicos») — funciones puras, sin DOM (se prueban con Node: tests/channels.test.js).
   Para cada escala (pivotes de len, 2·len, 4·len velas) une los últimos máximos confirmados (línea de arriba) y los últimos mínimos
   (línea de abajo) y, según la pendiente de cada línea y si se juntan, se separan o van paralelas, dice qué figura se está formando:
     · paralelas ............ canal alcista / canal bajista / rango (canal lateral)
     · se juntan ............ triángulo ascendente / descendente / simétrico, cuña ascendente / descendente
     · se separan ........... triángulo expansivo (megáfono)
     · con un mástil antes .. (un impulso fuerte justo antes de la figura) bandera alcista/bajista (canal en contra del impulso)
                              y banderín alcista/bajista (triángulo pequeño después del impulso)
   Se recalcula con cada vela: si el precio rompe la figura por más de `brk` × ATR, o las líneas ya se cruzaron, se descarta y aparece la siguiente.
   Cada figura: {type, name, bias (+1 alcista, -1 bajista, 0 neutral), dir (igual que bias, por compatibilidad), k (escala), i1, i2,
   up{p1,p2}, lo{p1,p2}, mid{p1,p2}, width, apex (índice donde se cruzan las líneas o null), pole {i0,p0,i1,p1} | null, anchors}.
   Los precios p1/p2 son los de cada línea en i1 e i2. Suposiciones (no es un estándar oficial): «plano» = la línea recorre menos de
   `flat` × ATR en toda la figura; «se juntan» = el ancho final es al menos un 25 % menor que el inicial; mástil = impulso ≥ `pole` × ATR
   en las 5-30 velas previas, al menos 2 veces más alto que la figura, y la figura no dura más de 3 veces lo que duró el impulso. */
(function (root) {
  'use strict';
  const abs = Math.abs, max = Math.max, min = Math.min;

  const TYPES = {
    chUp: ['Canal alcista', 1], chDn: ['Canal bajista', -1], range: ['Rango', 0],
    triA: ['Triángulo ascendente', 1], triD: ['Triángulo descendente', -1], triS: ['Triángulo simétrico', 0],
    penU: ['Banderín alcista', 1], penD: ['Banderín bajista', -1], flagU: ['Bandera alcista', 1], flagD: ['Bandera bajista', -1],
    wedU: ['Cuña ascendente', -1], wedD: ['Cuña descendente', 1], exp: ['Triángulo expansivo', 0]
  };

  function atr(c, n = 14) {
    let prev = null;
    for (let i = 0; i < c.length; i++) { const tr = i ? max(c[i].h - c[i].l, abs(c[i].h - c[i - 1].c), abs(c[i].l - c[i - 1].c)) : c[i].h - c[i].l; prev = prev == null ? tr : (prev * (n - 1) + tr) / n; }
    return prev || 0;
  }
  function pivots(c, L) {
    const hi = [], lo = [];
    for (let i = L; i < c.length - L; i++) {
      let h = true, l = true;
      for (let j = 1; j <= L && (h || l); j++) {
        if (c[i - j].h > c[i].h || c[i + j].h >= c[i].h) h = false;
        if (c[i - j].l < c[i].l || c[i + j].l <= c[i].l) l = false;
      }
      if (h) hi.push({i, p: c[i].h}); if (l) lo.push({i, p: c[i].l});
    }
    return {hi, lo};
  }
  const lineOf = (a, b) => { const s = (b.p - a.p) / (b.i - a.i); return {s, at: i => a.p + s * (i - a.i)}; };

  /* El impulso (mástil) justo antes de la figura: sube (+1) o baja (-1) al menos `pole` × ATR. */
  function poleOf(c, i1, upAt, loAt, span, A, o) {
    const m = min(30, max(5, span)), from = max(0, i1 - m); if (i1 - from < 3) return null;
    let lowI = from, highI = from;
    for (let i = from; i <= i1; i++) { if (c[i].l < c[lowI].l) lowI = i; if (c[i].h > c[highI].h) highI = i; }
    const w1 = upAt(i1) - loAt(i1), bull = upAt(i1) - c[lowI].l, bear = c[highI].h - loAt(i1);
    const ok = (h, len) => h >= o.pole * A && h >= 2 * w1 && span <= max(12, 3 * len);
    if (lowI < i1 && bull >= bear && ok(bull, i1 - lowI)) return {dir: 1, i0: lowI, p0: c[lowI].l, i1, p1: upAt(i1)};
    if (highI < i1 && ok(bear, i1 - highI)) return {dir: -1, i0: highI, p0: c[highI].h, i1, p1: loAt(i1)};
    return null;
  }

  function classify(du, dl, conv, f, pole) {
    const up = d => d > f, dn = d => d < -f, fl = d => abs(d) <= f;
    let t = null;
    if (abs(conv) < .25) t = up(du) && up(dl) ? 'chUp' : dn(du) && dn(dl) ? 'chDn' : fl(du) && fl(dl) ? 'range' : (du + dl) / 2 > f ? 'chUp' : (du + dl) / 2 < -f ? 'chDn' : 'range';
    else if (conv >= .25) {
      if (fl(du) && up(dl)) t = 'triA'; else if (dn(du) && fl(dl)) t = 'triD'; else if (dn(du) && up(dl)) t = 'triS';
      else if (up(du) && up(dl)) t = 'wedU'; else if (dn(du) && dn(dl)) t = 'wedD'; else t = 'triS';
    } else if (up(du) && dn(dl) && conv <= -.4) t = 'exp'; // se abre claramente hacia los dos lados: megáfono
    else return null; // se abre hacia un solo lado: no es una figura limpia
    if (pole) { // después de un impulso fuerte: banderas y banderines
      if (pole.dir > 0 && (t === 'chDn' || t === 'range')) t = 'flagU';
      else if (pole.dir < 0 && (t === 'chUp' || t === 'range')) t = 'flagD';
      else if (t === 'triS' || t === 'triA' || t === 'triD') t = pole.dir > 0 ? 'penU' : 'penD';
    }
    return t;
  }

  function one(c, L, o, A) {
    const n = c.length, {hi, lo} = pivots(c, L); if (hi.length < 2 || lo.length < 2) return null;
    const pairs = arr => { const r = [[arr[arr.length - 2], arr[arr.length - 1]]]; if (arr.length >= 3) r.push([arr[arr.length - 3], arr[arr.length - 1]]); return r; };
    let best = null;
    for (const [H1, H2] of pairs(hi)) for (const [L1, L2] of pairs(lo)) {
      if (H2.i - H1.i < max(3, L) || L2.i - L1.i < max(3, L)) continue;
      const U = lineOf(H1, H2), D = lineOf(L1, L2), i1 = min(H1.i, L1.i), i2 = n - 1, span = i2 - i1;
      if (span < max(8, 2 * L)) continue;
      const w1 = U.at(i1) - D.at(i1), w2 = U.at(i2) - D.at(i2);
      if (!(w1 > A * .5) || !(max(w1, w2) > A * o.minW)) continue; // demasiado estrecha para ser una figura
      // ¿las líneas ya se cruzaron (pasó el vértice)? entonces la figura terminó
      const ds = U.s - D.s; let apex = null;
      if (ds < 0) { apex = i1 + w1 / -ds; if (apex <= i2 + 1) continue; }
      // las velas de la figura deben quedar dentro (las mechas pueden salirse un poco)
      let bad = 0, touchU = 0, touchD = 0;
      for (let i = i1; i < i2; i++) {
        const u = U.at(i), d = D.at(i);
        if (c[i].c > u + A * .35 || c[i].c < d - A * .35) bad++;
        if (c[i].h >= u - A * .25) touchU++; if (c[i].l <= d + A * .25) touchD++;
      }
      if (bad > max(1, span * .06) || !touchU || !touchD) continue;
      const last = c[i2].c; if (last > U.at(i2) + A * o.brk || last < D.at(i2) - A * o.brk) continue; // rota: ya no está vigente
      const du = U.s * span / A, dl = D.s * span / A, conv = (w1 - w2) / max(w1, w2);
      const pole = poleOf(c, i1, U.at, D.at, span, A, o), type = classify(du, dl, conv, o.flat, pole);
      if (!type || (o.types && !o.types[type])) continue;
      const score = touchU + touchD - bad * 3 + (pole ? 4 : 0);
      if (best && best.score >= score) continue;
      const seg = f => ({p1: f(i1), p2: f(i2)});
      best = {score, type, name: TYPES[type][0], bias: TYPES[type][1], dir: TYPES[type][1], k: 0, i1, i2, up: seg(U.at), lo: seg(D.at), mid: seg(i => (U.at(i) + D.at(i)) / 2),
        width: w2, apex, pole: pole && (type.startsWith('flag') || type.startsWith('pen')) ? {i0: pole.i0, p0: pole.p0, i1: pole.i1, p1: pole.p1} : null, anchors: [H1, H2, L1, L2]};
    }
    if (best) delete best.score;
    return best;
  }

  /* o: {len (5), count (1-3 escalas), brk (1.0 × ATR), minW (1.5 × ATR), flat (1.0 × ATR), pole (4 × ATR), types {chUp:true, …} (qué figuras buscar; por defecto todas)} */
  function detect(c, o = {}) {
    const opt = {len: max(2, Math.round(o.len || 5)), count: min(3, max(1, Math.round(o.count || 2))), brk: o.brk == null ? 1 : o.brk, minW: o.minW == null ? 1.5 : o.minW,
      flat: o.flat == null ? 1 : o.flat, pole: o.pole == null ? 4 : o.pole, types: o.types || null};
    if (!c || c.length < opt.len * 4 + 5) return {list: []};
    const A = atr(c), list = []; if (!(A > 0)) return {list};
    for (let k = 0; k < opt.count; k++) {
      const q = one(c, opt.len * (1 << k), opt, A); if (!q) continue;
      q.k = k; if (list.some(r => abs(r.i1 - q.i1) < 3 && abs(r.up.p2 - q.up.p2) < A * .2 && abs(r.lo.p2 - q.lo.p2) < A * .2)) continue; list.push(q); // evita repetir la misma figura
    }
    return {list};
  }

  const api = {detect, pivots, TYPES};
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.CCTChannels = api;
})(typeof self !== 'undefined' ? self : this);
