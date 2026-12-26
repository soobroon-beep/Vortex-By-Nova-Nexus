/* VORTEX · dibujo del resultado de un script de Pine sobre un canvas 2D.
   Puro (sin globales de la app): recibe el contexto g, el resultado de CCTPine.run y las funciones de escala. */
(function (root) {
  'use strict';
  /* Fluidez con muchos indicadores: solo se dibuja lo que cae dentro de la vista, los tramos seguidos del mismo color van en un solo trazo
     y el ancho de cada texto se mide una vez (medirlo en cada cuadro era de lo más caro). */
  const TXT = new Map(), TW = new Map(), memo = (M, k, f) => { let v = M.get(k); if (v === undefined) { if (M.size > 6000) M.clear(); M.set(k, v = f()); } return v; };
  const stripE = t => (typeof CCTI !== 'undefined' && CCTI.strip) ? memo(TXT, t, () => CCTI.strip(t)) : t; // texto del lienzo sin emojis
  const wid = (g, font, t) => memo(TW, font + '|' + t, () => g.measureText(t).width); // g ya trae esa letra puesta
  const SORTED = new WeakMap(), sorted = a => { let v = SORTED.get(a); if (v === undefined) { v = true; for (let i = 1; i < a.length; i++) if (!(a[i][0] >= a[i - 1][0])) { v = false; break; } SORTED.set(a, v); } return v; };
  /* Tramo [a, b) de una lista de puntos [vela, …] que cae entre dos velas; si no viene en orden, toda la lista */
  const span = (pts, i0, i1) => { if (pts.length < 24 || !sorted(pts)) return [0, pts.length]; const f = x => { let a = 0, b = pts.length; while (a < b) { const m = (a + b) >> 1; if (pts[m][0] < x) a = m + 1; else b = m; } return a; }; return [f(i0), f(i1 + 1)]; };
  const isn = v => v === null || v === undefined || v !== v;
  const fmtV = (v, prec) => v == null ? '—' : (typeof prec === 'number' && prec >= 0) ? v.toLocaleString('en-US', {minimumFractionDigits: prec, maximumFractionDigits: prec}) : Math.abs(v) >= 1000 ? v.toLocaleString('en-US', {maximumFractionDigits: 2}) : Math.abs(v) >= 1 ? v.toFixed(2) : Math.abs(v) === 0 ? '0' : v.toFixed(6);
  const SIZE = {tiny: 3.5, small: 5, auto: 7, normal: 7, large: 10, huge: 13};
  const FONT = {tiny: 8, small: 9, auto: 11, normal: 11, large: 14, huge: 18};
  const DASH = {solid: [], dotted: [1.5, 3], dashed: [5, 4]};

  /* Valores de un plot en el índice de barra (aplicando offset) */
  const at = (p, i) => { const j = i - (p.offset || 0); return j >= 0 && j < p.values.length ? p.values[j] : null; };
  const colOf = (res, p, j) => { if (p.cc !== undefined) return p.cc; const c = p.ci ? p.ci[j] : null; return c === undefined ? null : c; };

  /* Rango vertical de un panel propio (overlay=false) */
  function range(res, lo, hi) {
    let mn = Infinity, mx = -Infinity;
    const take = v => { if (!isn(v)) { if (v < mn) mn = v; if (v > mx) mx = v; } };
    for (const p of res.plots) { if (p.hidden) continue; for (let i = lo; i < hi; i++) take(at(p, i)); if (/histogram|columns|area/.test(p.style)) take(p.histbase || 0); }
    for (const h of res.hlines) if (!h.hidden) take(h.price);
    for (const k of res.candles || []) { if (k.hidden) continue; for (let i = lo; i < hi; i++) { take(k.h[i]); take(k.l[i]); } }
    return Number.isFinite(mn) ? {min: mn, max: mx} : null;
  }
  /* Aporte al rango del precio (overlay=true): solo plots cuya escala se parece a la del precio */
  function contrib(res, lo, hi, pLo, pHi) {
    const a = pLo / 3, b = pHi * 3; let mn = Infinity, mx = -Infinity; const off = [];
    for (const p of res.plots) {
      if (p.hidden || p.force === false) continue;
      let n = 0, lt = 0, le = 0, m0 = Infinity, m1 = -Infinity; for (let i = lo; i < hi; i++) { const v = at(p, i); if (isn(v)) continue; n++; if (v < a) lt++; if (v <= b) le++; if (v < m0) m0 = v; if (v > m1) m1 = v; }
      if (!n) continue; const h = n >> 1;
      if (lt > h || le <= h) { off.push(p.title); continue; } // la mediana queda fuera de la escala del precio (contando, sin ordenar en cada cuadro)
      if (m0 < mn) mn = m0; if (m1 > mx) mx = m1;
    }
    return {min: mn, max: mx, off};
  }
  function legend(res, idx) {
    const out = [];
    for (const p of res.plots) {
      if (p.hidden) continue; let v = null, j = Math.min(idx, p.values.length - 1);
      for (; j >= 0; j--) { v = at(p, j); if (!isn(v)) break; }
      const c = isn(v) ? null : colOf(res, p, j - (p.offset || 0)); out.push({text: res._noVals ? p.title : `${p.title} ${fmtV(v, res._prec)}`, color: c === null || c < 0 ? res.palette[0] : res.palette[c]});
    }
    return out;
  }

  /* Dibuja todo el resultado. o = {X, Y, lo, hi, left, right, top, bottom, step, candles, fg, text} */
  const isZone = b => Math.abs(b.r - b.l) > 12; // caja ancha (zona del POC de 200 velas, cajas de liquidez con texto…): va detrás de las velas para no tapar el precio
  function draw(g, res, o) {
    const {X, Y, lo, hi, left, right, top, bottom, step, candles} = o, out = (x1, x2, y1, y2, m) => (x1 > x2 ? x1 : x2) < left - m || (x1 < x2 ? x1 : x2) > right + m || (y1 > y2 ? y1 : y2) < top - 160 || (y1 < y2 ? y1 : y2) > bottom + 20, P = res.palette, col = i => (i === null || i === undefined || i < 0) ? null : P[i];
    g.save(); g.setLineDash([]); g.textAlign = 'left';
    // fondo por barra (bgcolor)
    for (const e of res.bgcolors) for (let of = e.offset || 0, [q, qe] = span(e.pts, lo - 1 - of, hi - of); q < qe; q++) { const [bar, ci] = e.pts[q], i = bar + of; if (i < lo - 1 || i > hi) continue; g.fillStyle = col(ci); g.fillRect(X(i) - step / 2, top, step + .5, bottom - top); }
    // rellenos entre plots / hlines
    for (const f of res.fills) {
      if (f.hidden) continue;
      const val = (r, i) => r.kind === 'hline' ? (res.hlines[r.id] ? res.hlines[r.id].price : null) : at(res.plots[r.id], i);
      let run = -1, rc = null, bx = [], by = []; // las velas seguidas del mismo color se rellenan juntas
      const flush = () => { if (run < 0) return; for (let k = bx.length - 1; k >= 0; k--) g.lineTo(bx[k], by[k]); g.closePath(); g.fill(); run = -1; bx = []; by = []; };
      let a0 = null, b0 = null; { const i = Math.max(lo, 1) - 1; a0 = val(f.a, i); b0 = val(f.b, i); }
      for (let i = Math.max(lo, 1); i < hi; i++) {
        const c = f.cc !== undefined ? f.cc : f.ci[i], a1 = val(f.a, i), b1 = val(f.b, i), pa = a0, pb = b0; a0 = a1; b0 = b1;
        if (c === null || c === undefined || isn(pa) || isn(a1) || isn(pb) || isn(b1)) { flush(); continue; }
        if (run >= 0 && rc !== c) flush();
        if (run < 0) { const cc = col(c); if (!cc) continue; g.fillStyle = cc; g.beginPath(); const x = X(i - 1); g.moveTo(x, Y(pa)); bx.push(x); by.push(Y(pb)); run = i; rc = c; }
        const x = X(i); g.lineTo(x, Y(a1)); bx.push(x); by.push(Y(b1));
      }
      flush();
    }
    // relleno entre dos líneas (linefill)
    for (const f of res.linefills || []) {
      if ([...f.a, ...f.b].some(isn)) continue; const x1 = X(f.a[0]), x2 = X(f.a[2]), x3 = X(f.b[2]), x4 = X(f.b[0]); if (Math.max(x1, x2, x3, x4) < left - 2 || Math.min(x1, x2, x3, x4) > right + 2) continue; g.fillStyle = col(f.ci) || 'rgba(41,98,255,.3)';
      g.beginPath(); g.moveTo(X(f.a[0]), Y(f.a[1])); g.lineTo(X(f.a[2]), Y(f.a[3])); g.lineTo(X(f.b[2]), Y(f.b[3])); g.lineTo(X(f.b[0]), Y(f.b[1])); g.closePath(); g.fill();
    }
    // velas / barras del script (plotcandle, plotbar)
    for (const k of res.candles || []) {
      if (k.hidden) continue; const w = Math.max(1, Math.min(14, step * 0.7));
      for (let i = Math.max(0, Math.floor(lo)); i < Math.min(candles.length, Math.ceil(hi)); i++) {
        const j = i; if (isn(k.o[j]) || isn(k.h[j]) || isn(k.l[j]) || isn(k.c[j])) continue; const x = X(j); if (x < left - w || x > right + w) continue;
        const c1 = col(k.ci[j]) || '#2962FF', cw = col(k.wci[j]) || c1, cb = col(k.bci[j]) || c1;
        g.strokeStyle = cw; g.lineWidth = 1; g.beginPath(); g.moveTo(x, Y(k.h[j])); g.lineTo(x, Y(k.l[j])); g.stroke();
        if (k.bar) { g.strokeStyle = c1; g.beginPath(); g.moveTo(x - w / 2, Y(k.o[j])); g.lineTo(x, Y(k.o[j])); g.moveTo(x, Y(k.c[j])); g.lineTo(x + w / 2, Y(k.c[j])); g.stroke(); continue; }
        const y1 = Y(k.o[j]), y2 = Y(k.c[j]); g.fillStyle = c1; g.fillRect(x - w / 2, Math.min(y1, y2), w, Math.max(1, Math.abs(y2 - y1))); g.strokeStyle = cb; g.strokeRect(x - w / 2, Math.min(y1, y2), w, Math.max(1, Math.abs(y2 - y1)));
      }
    }
    // líneas horizontales
    for (const h of res.hlines) {
      if (h.hidden || isn(h.price)) continue; const y = Y(h.price);
      g.strokeStyle = col(h.ci) || '#787B86'; g.lineWidth = Math.max(1, h.lw || 1); g.setLineDash(DASH[h.style] || DASH.dashed);
      g.beginPath(); g.moveTo(left, y); g.lineTo(right, y); g.stroke(); g.setLineDash([]);
    }
    // plots
    for (const p of res.plots) {
      if (p.hidden) continue; const lw = Math.min(4, Math.max(1, p.lw || 1)), st = p.style, base = Y(p.histbase || 0);
      const colAt = i => colOf(res, p, i - (p.offset || 0));
      g.setLineDash(DASH[p.dash] || []);
      if (/histogram|columns/.test(st)) {
        const bw = Math.max(1, st === 'columns' ? step * .8 : Math.min(step * .5, Math.max(1.5, lw)));
        for (let i = lo; i < hi; i++) { const v = at(p, i), c = colAt(i); if (isn(v) || c === null || c < 0) continue; g.fillStyle = P[c]; const y = Y(v); g.fillRect(X(i) - bw / 2, Math.min(y, base), bw, Math.max(1, Math.abs(y - base))); }
      } else if (/^(circles|cross)$/.test(st)) {
        for (let i = lo; i < hi; i++) { const v = at(p, i), c = colAt(i); if (isn(v) || c === null || c < 0) continue; const x = X(i), y = Y(v); g.strokeStyle = g.fillStyle = P[c]; g.lineWidth = 1.2;
          if (st === 'circles') { g.beginPath(); g.arc(x, y, Math.max(1.5, lw), 0, 7); g.fill(); } else { g.beginPath(); g.moveTo(x - 3, y); g.lineTo(x + 3, y); g.moveTo(x, y - 3); g.lineTo(x, y + 3); g.stroke(); } }
      } else if (/^area/.test(st)) {
        // Área como en TradingView: se rellena entre la línea y la base (histbase, por defecto 0): montes arriba del cero y valles abajo, y el color cambia justo al cruzar el cero.
        // El color del script ya trae su transparencia (no se vuelve a aclarar).
        const hb = p.histbase || 0; let run = null;
        const flush = () => { if (!run) return; g.fillStyle = P[run.c]; g.beginPath(); g.moveTo(run.pts[0][0], base); run.pts.forEach(q => g.lineTo(q[0], q[1])); g.lineTo(run.pts[run.pts.length - 1][0], base); g.closePath(); g.fill(); run = null; };
        let pv = null, px = 0;
        for (let i = Math.max(lo - 1, 0); i < hi; i++) {
          const v = at(p, i), c = colAt(i);
          if (isn(v) || c === null || c < 0) { flush(); pv = null; continue; }
          const x = X(i), y = Y(v);
          if (run && run.c !== c) {
            let sx = px, sy = Y(pv);
            if (pv !== null && (pv - hb) * (v - hb) < 0) { const t = (pv - hb) / (pv - v); sx = px + (x - px) * t; sy = base; run.pts.push([sx, base]); }
            else if (pv !== null) run.pts.push([x, y]);
            flush(); run = {c, pts: [[sx, sy]]};
          }
          if (!run) run = {c, pts: []};
          run.pts.push([x, y]); pv = v; px = x;
        }
        flush();
        strokePlot(g, p, lo, hi, X, Y, colAt, P, lw, false);
      } else strokePlot(g, p, lo, hi, X, Y, colAt, P, lw, /step/.test(st));
      g.setLineDash([]);
    }
    // formas
    for (const s of res.shapes) {
      for (let of = s.offset || 0, [q, qe] = span(s.pts, lo - 1 - of, hi - of); q < qe; q++) {
        const pt = s.pts[q], i = pt[0] + of; if (i < lo - 1 || i > hi) continue; const x = X(i), c = candles[Math.min(candles.length - 1, Math.max(0, i))];
        if (s.kind === 'arrow') { const up = pt[1] > 0, y = up ? Y(c.l) + 4 : Y(c.h) - 4, sz = 6; g.fillStyle = col(pt[2]); g.beginPath(); if (up) { g.moveTo(x, y); g.lineTo(x - sz, y + sz * 1.6); g.lineTo(x + sz, y + sz * 1.6); } else { g.moveTo(x, y); g.lineTo(x - sz, y - sz * 1.6); g.lineTo(x + sz, y - sz * 1.6); } g.closePath(); g.fill(); continue; }
        const sz = SIZE[s.size] || 7, loc = s.loc; let y, dir;
        if (loc === 'abovebar') { y = o.overlay ? Y(c.h) - sz - 5 - SIG_GAP : top + sz + 4; dir = -1; } // separadas de la vela (SIG_GAP) para que no estorben
        else if (loc === 'belowbar') { y = o.overlay ? Y(c.l) + sz + 5 + SIG_GAP : bottom - sz - 4; dir = 1; }
        else if (loc === 'top') { y = top + sz + 4; dir = -1; } else if (loc === 'bottom') { y = bottom - sz - 4; dir = 1; }
        else { y = Y(pt[1]); dir = 0; }
        drawGlyph(g, s, x, y, sz, col(pt[2]), col(pt[3]), pt[4], dir);
      }
    }
    // líneas, cajas y etiquetas dibujadas por el script
    for (const b of res.boxes) {
      if (o.pass === 'back' ? !isZone(b) : (o.zoneBack && isZone(b))) continue; // zonas anchas sin texto (POC, valor, sentimiento): van detrás de las velas
      if (isn(b.l) || isn(b.r) || isn(b.t) || isn(b.b)) continue;
      let x1 = X(b.l), x2 = X(b.r); if (b.extend === 'left' || b.extend === 'both') x1 = left; if (b.extend === 'right' || b.extend === 'both') x2 = right;
      const y1 = Y(b.t), y2 = Y(b.b); if (out(x1, x2, y1, y2, 4)) continue; g.fillStyle = profileRowFill(b, col(b.fci)) || 'transparent'; g.fillRect(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1));
      const bsc = b.bci == null ? '' : col(b.bci); // border_color = na → sin contorno (antes salía una línea azul en las cajas, p. ej. los order blocks de Nova Nexus)
      if (bsc) { g.strokeStyle = bsc; g.lineWidth = Math.min(4, b.bw || 1); g.setLineDash(DASH[b.bstyle] || []); g.strokeRect(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1)); g.setLineDash([]); }
      if (b.text) { // el texto se alinea (left/center/right), se ajusta al tamaño de la caja y se recorta dentro de ella, como en TradingView (antes se imprimía centrado y sin recortar, y las filas del perfil de volumen se montaban)
        const bx = Math.min(x1, x2), bw = Math.abs(x2 - x1), by = Math.min(y1, y2), bh = Math.abs(y2 - y1);
        if (bw >= 6 && bh >= 5) {
          const FIXED = {tiny: 7, small: 9, normal: 11, large: 14, huge: 18}, auto = !FIXED[b.tz];
          let fs = auto ? Math.max(5, Math.min(12, bh * .72)) : FIXED[b.tz];
          g.save(); g.beginPath(); g.rect(bx, by, bw, bh); g.clip();
          g.font = fs + 'px system-ui'; const tw = auto ? g.measureText(b.text).width : 0;
          if (auto && tw > bw - 6) { fs = Math.max(6, fs * (bw - 6) / tw); g.font = fs + 'px system-ui'; }
          const al = b.th === 'left' ? 'left' : b.th === 'right' ? 'right' : 'center', tx = al === 'left' ? bx + 3 : al === 'right' ? bx + bw - 3 : bx + bw / 2;
          const va = b.tv === 'top' ? 'top' : b.tv === 'bottom' ? 'bottom' : 'middle';
          g.fillStyle = col(b.tci) || '#fff'; g.textAlign = al; g.textBaseline = va;
          g.fillText(stripE(b.text), tx, va === 'top' ? by + 2 : va === 'bottom' ? by + bh - 2 : by + bh / 2 + .5);
          g.restore();
        }
      }
    }
    for (const l of res.lines) {
      if (isn(l.x1) || isn(l.x2) || isn(l.y1) || isn(l.y2)) continue;
      let xa = X(l.x1), ya = Y(l.y1), xb = X(l.x2), yb = Y(l.y2);
      if (l.extend !== 'none' && xb !== xa) {
        const m = (yb - ya) / (xb - xa), R = l.extend === 'right' || l.extend === 'both', L = l.extend === 'left' || l.extend === 'both';
        if (R) { const xe = Math.max(xa, xb) < right ? right : Math.max(xa, xb); const ref = xb >= xa ? [xb, yb] : [xa, ya]; yb = ref[1] + m * (xe - ref[0]); xb = xe; if (xa > xb) { xa = xb; } }
        if (L) { ya = ya + m * (left - xa); xa = left; }
      }
      if (out(xa, xb, ya, yb, 4)) continue; g.strokeStyle = col(l.ci) || '#2962FF'; g.lineWidth = Math.min(4, l.w || 1); g.setLineDash(DASH[l.style] || []); g.beginPath(); g.moveTo(xa, ya); g.lineTo(xb, yb); g.stroke(); g.setLineDash([]);
    }
    for (const lb of res.labels) {
      if (isn(lb.x)) continue; { const x = X(lb.x), m = 40 + 9 * String(lb.text || '').length * ((FONT[lb.size] || 11) / 11); if (x < left - m || x > right + m) continue; } const i = Math.round(lb.x), c = candles[Math.min(candles.length - 1, Math.max(0, i))]; let y;
      if (lb.yloc === 'abovebar') y = Y(c.h); else if (lb.yloc === 'belowbar') y = Y(c.l); else if (isn(lb.y)) continue; else y = Y(lb.y);
      { const f = lb.yloc === 'abovebar' ? 'down' : lb.yloc === 'belowbar' ? 'up' : null, st = f || String(lb.style || 'label_down').replace(/^label_/, ''); if (st === 'down') y -= SIG_GAP; else if (st === 'up') y += SIG_GAP; // señales (long/short/rango…) con margen respecto a la vela
      drawLabel(g, lb, X(lb.x), y, col(lb.ci), col(lb.tci), f); }
    }
    for (const pl of res.polylines || []) {
      const pts = pl.pts.filter(q => !isn(q[0]) && !isn(q[1])); if (pts.length < 2) continue; { let a = Infinity, b = -Infinity; for (const q of pts) { if (q[0] < a) a = q[0]; if (q[0] > b) b = q[0]; } if (X(b) < left - 4 || X(a) > right + 4) continue; }
      g.beginPath(); pts.forEach((q, k) => k ? g.lineTo(X(q[0]), Y(q[1])) : g.moveTo(X(q[0]), Y(q[1]))); if (pl.closed) g.closePath();
      if (pl.fci !== null && pl.fci !== undefined && P[pl.fci]) { g.fillStyle = P[pl.fci]; g.fill(); }
      g.strokeStyle = col(pl.lci) || '#2962FF'; g.lineWidth = Math.min(4, pl.w || 1); g.setLineDash(DASH[pl.style] || []); g.stroke(); g.setLineDash([]);
    }
    if (res.strategy && o.overlay) drawTrades(g, res.strategy, o);
    g.restore();
    drawTables(g, res, o);
  }
  // operaciones del backtest: triángulos de entrada (▲ largo / ▼ corto) y marcas de salida (verde ganadora / roja perdedora)
  function drawTrades(g, st, o) {
    const {X, Y, lo, hi, candles} = o; g.save(); g.font = '9px system-ui'; g.textAlign = 'center';
    for (const m of st.marks) {
      if (m.bar < lo - 1 || m.bar > hi) continue; const x = X(m.bar), y = Y(m.price), up = m.dir === 1;
      if (m.kind === 'entry') { g.fillStyle = up ? '#26a69a' : '#ef5350'; g.beginPath(); if (up) { g.moveTo(x, y + 2); g.lineTo(x - 5, y + 11); g.lineTo(x + 5, y + 11); } else { g.moveTo(x, y - 2); g.lineTo(x - 5, y - 11); g.lineTo(x + 5, y - 11); } g.closePath(); g.fill(); g.fillText(String(m.id).slice(0, 8), x, up ? y + 21 : y - 14); }
      else { g.strokeStyle = g.fillStyle = m.profit >= 0 ? '#26a69a' : '#ef5350'; g.beginPath(); g.arc(x, y, 3.5, 0, 6.2832); g.fill(); }
    }
    g.restore();
  }
  // tablas del script: se anclan a una esquina del gráfico (Pine las dibuja en la pantalla, no en el precio)
  function drawTables(g, res, o) {
    const P = res.palette, {left, right, top, bottom} = o, SZ = {tiny: 8, small: 9, normal: 11, large: 13, huge: 16, auto: 10};
    g.save(); g.textBaseline = 'middle';
    for (const t of res.tables || []) {
      if (!t.cells.length) continue;
      const colW = [], rowH = [];
      for (const c of t.cells) { const fs = SZ[(c.size || 'small').replace(/^size\./, '')] || 9; const ft = fs + 'px system-ui'; g.font = ft; const w = c.text ? wid(g, ft, c.text) + 10 : 6; colW[c.c] = Math.max(colW[c.c] || 0, Math.min(w, 190)); rowH[c.r] = Math.max(rowH[c.r] || 0, fs + 7); }
      const cw = i => colW[i] || 0, rh = i => rowH[i] || 0; let W = 0, H = 0; for (let i = 0; i < t.cols; i++) W += cw(i); for (let i = 0; i < t.rows; i++) H += rh(i);
      if (!W || !H) continue;
      const k = Math.max(.4, Math.min(1, (bottom - top - 12) / H, (right - left - 12) / W)), pos = t.pos, Ws = W * k, Hs = H * k;
      const ax = pos.includes('left') ? left + 6 : pos.includes('center') ? (left + right - Ws) / 2 : right - Ws - 6, ay = pos.includes('top') ? top + 6 : pos.includes('middle') ? (top + bottom - Hs) / 2 : bottom - Hs - 6;
      g.save(); g.translate(ax, ay); g.scale(k, k); const x0 = 0, y0 = 0, small = t.cells.length <= 4, bgOf = ci => fadeRgba(P[ci], small ? .25 : .34); // cristal plano: los fondos de celda son translúcidos para no tapar las velas
      g.beginPath(); if (g.roundRect) g.roundRect(x0, y0, W, H, 7); else g.rect(x0, y0, W, H); g.fillStyle = 'rgba(255,255,255,.045)'; g.fill(); g.save(); g.clip(); // fondo de cristal con esquinas redondeadas
      if (t.bci !== null && t.bci !== undefined && P[t.bci]) { g.fillStyle = bgOf(t.bci); g.fillRect(x0, y0, W, H); }
      for (const c of t.cells) {
        let x = x0, y = y0; for (let i = 0; i < c.c; i++) x += cw(i); for (let i = 0; i < c.r; i++) y += rh(i);
        if (c.bci !== null && c.bci !== undefined && P[c.bci]) { g.fillStyle = bgOf(c.bci); g.fillRect(x, y, cw(c.c), rh(c.r)); }
        if (!c.text) continue; const fs = SZ[(c.size || 'small').replace(/^size\./, '')] || 9; g.font = fs + 'px system-ui'; g.fillStyle = (c.tci !== null && c.tci !== undefined && P[c.tci]) || '#d1d4dc';
        const al = String(c.halign || 'center').replace(/^text\./, ''); g.textAlign = al === 'left' ? 'left' : al === 'right' ? 'right' : 'center';
        g.fillText(stripE(c.text.split('\n')[0]), al === 'left' ? x + 4 : al === 'right' ? x + cw(c.c) - 4 : x + cw(c.c) / 2, y + rh(c.r) / 2, cw(c.c) - 4);
      }
      g.restore(); // fin del recorte redondeado
      g.beginPath(); if (g.roundRect) g.roundRect(x0 + .5, y0 + .5, W - 1, H - 1, 7); else g.rect(x0 + .5, y0 + .5, W - 1, H - 1); g.strokeStyle = 'rgba(255,255,255,.13)'; g.lineWidth = 1; g.stroke(); // borde fino de cristal, sin reflejo
      if (t.frame !== null && t.frame !== undefined && P[t.frame] && t.fw > 0) { g.strokeStyle = fadeRgba(P[t.frame], .6); g.lineWidth = Math.min(3, t.fw); g.beginPath(); if (g.roundRect) g.roundRect(x0, y0, W, H, 7); else g.rect(x0, y0, W, H); g.stroke(); }
      g.restore();
    }
    g.restore();
  }
  function strokePlot(g, p, lo, hi, X, Y, colAt, P, lw, step) {
    g.lineWidth = lw; g.lineJoin = 'round'; let pv = null, px = 0, py = 0, rc = null; // los tramos seguidos del mismo color van en un solo trazo (con guiones, cada tramo por separado, como siempre)
    const solo = !!(p.dash && p.dash !== 'solid');
    for (let i = lo; i < hi; i++) {
      const v = at(p, i), c = colAt(i);
      if (isn(v) || c === null || c < 0) { if (rc !== null) { g.stroke(); rc = null; } pv = null; continue; }
      const x = X(i), y = Y(v);
      if (pv !== null) {
        if (rc !== c || solo) { if (rc !== null) g.stroke(); g.strokeStyle = P[c]; g.beginPath(); g.moveTo(px, py); rc = c; }
        if (step) g.lineTo(x, py); g.lineTo(x, y);
      }
      pv = v; px = x; py = y;
    }
    if (rc !== null) g.stroke();
  }
  function drawGlyph(g, s, x, y, sz, color, tcolor, text, dir) {
    g.fillStyle = g.strokeStyle = color || '#2962FF'; g.lineWidth = 1.5; const st = s.style;
    if (s.kind === 'char') { g.font = `bold ${Math.round(sz * 1.8)}px system-ui`; g.textAlign = 'center'; g.fillText(s.ch || '•', x, y + sz * .6); }
    else if (st === 'triangleup' || st === 'arrowup') { g.beginPath(); g.moveTo(x, y - sz); g.lineTo(x - sz, y + sz * .8); g.lineTo(x + sz, y + sz * .8); g.closePath(); g.fill(); }
    else if (st === 'triangledown' || st === 'arrowdown') { g.beginPath(); g.moveTo(x, y + sz); g.lineTo(x - sz, y - sz * .8); g.lineTo(x + sz, y - sz * .8); g.closePath(); g.fill(); }
    else if (st === 'circle') { g.beginPath(); g.arc(x, y, sz * .8, 0, 7); g.fill(); }
    else if (st === 'square') g.fillRect(x - sz * .8, y - sz * .8, sz * 1.6, sz * 1.6);
    else if (st === 'diamond') { g.beginPath(); g.moveTo(x, y - sz); g.lineTo(x + sz, y); g.lineTo(x, y + sz); g.lineTo(x - sz, y); g.closePath(); g.fill(); }
    else if (st === 'cross') { g.beginPath(); g.moveTo(x - sz, y); g.lineTo(x + sz, y); g.moveTo(x, y - sz); g.lineTo(x, y + sz); g.stroke(); }
    else if (st === 'flag') { g.beginPath(); g.moveTo(x - sz * .6, y + sz); g.lineTo(x - sz * .6, y - sz); g.stroke(); g.fillRect(x - sz * .6, y - sz, sz * 1.5, sz); }
    else if (st === 'labelup' || st === 'labeldown') { drawLabel(g, {text: text || '', size: s.size, style: st === 'labelup' ? 'label_up' : 'label_down'}, x, y + (st === 'labelup' ? -sz : sz), color || undefined, tcolor, st === 'labelup' ? 'up' : 'down'); return; }
    else { g.beginPath(); g.moveTo(x - sz, y - sz); g.lineTo(x + sz, y + sz); g.moveTo(x + sz, y - sz); g.lineTo(x - sz, y + sz); g.stroke(); } // xcross
    if (text && s.kind !== 'char' || (text && s.kind === 'char')) { g.fillStyle = tcolor || color; g.font = '10px system-ui'; g.textAlign = 'center'; g.fillText(stripE(text), x, dir <= 0 ? y - sz - 3 : y + sz + 11); }
    g.textAlign = 'left';
  }
  // Filas del perfil de volumen (volumen, sentimiento y precios): relleno casi transparente para que no tapen las velas cuando el gráfico se acerca al perfil (el borde conserva el color).
  function fadeRgba(c, k) { const m = /^rgba\((\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\)$/.exec(c || ''); return m ? `rgba(${m[1]},${m[2]},${m[3]},${+(m[4] * k).toFixed(3)})` : c; }
  const VP_FILL_K = 0.3;
  function profileRowFill(b, c) {
    if (!c || !b.text || !/(\(\d+(\.\d+)?%\)\s*$)|(^\s*[\d.,]+\s*$)/.test(b.text)) return c;
    const m = /^rgba\((\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\)$/.exec(c); return m ? `rgba(${m[1]},${m[2]},${m[3]},${+(m[4] * VP_FILL_K).toFixed(3)})` : c;
  }
  const SIG_GAP = 14; // px de separación entre la vela y las etiquetas/figuras de señal
  function drawLabel(g, lb, x, y, bg, fg, force) {
    const fs = FONT[lb.size] || 11; const ft = `${fs}px system-ui`; g.font = ft; const text = lb.text || '', lines = text.split('\n'); let tw = 0; for (const t of lines) tw = Math.max(tw, wid(g, ft, t)); const pad = 5, w = tw + pad * 2, h = lines.length * (fs + 2) + pad * 2 - 2;
    let st = String(lb.style || 'label_down').replace(/^label_/, ''); if (force === 'up') st = 'up'; if (force === 'down') st = 'down';
    if (st === 'none' || st === 'text_outline') { g.fillStyle = fg || '#fff'; g.textAlign = 'center'; lines.forEach((t, k) => g.fillText(stripE(t), x, y + fs + k * (fs + 2) - fs / 2)); g.textAlign = 'left'; return; }
    let bx = x - w / 2, by = y - h - 5; // "down": la etiqueta queda encima del punto
    if (st === 'up') by = y + 5; else if (st === 'left') { bx = x + 5; by = y - h / 2; } else if (st === 'right') { bx = x - w - 5; by = y - h / 2; } else if (st === 'center') by = y - h / 2;
    else if (st === 'lower_left') { bx = x - w; by = y + 3; } else if (st === 'lower_right') { bx = x; by = y + 3; } else if (st === 'upper_left') { bx = x - w; by = y - h - 3; } else if (st === 'upper_right') { bx = x; by = y - h - 3; }
    if (bg !== null) { // color = na en Pine → etiqueta sin fondo ni puntero (solo el texto)
    g.fillStyle = bg || '#2962FF'; g.beginPath(); (g.roundRect ? g.roundRect(bx, by, w, h, 3) : g.rect(bx, by, w, h)); g.fill();
    if (st === 'down' || st === 'up') { g.beginPath(); if (st === 'down') { g.moveTo(x - 4, by + h); g.lineTo(x + 4, by + h); g.lineTo(x, by + h + 5); } else { g.moveTo(x - 4, by); g.lineTo(x + 4, by); g.lineTo(x, by - 5); } g.closePath(); g.fill(); }
    }
    g.fillStyle = fg || '#fff'; g.textAlign = 'left'; lines.forEach((t, k) => g.fillText(stripE(t), bx + pad, by + pad + fs - 2 + k * (fs + 2)));
  }
  /* Resultados de Pine corridos un número de velas a la derecha (llegaron velas más viejas al inicio): así no parpadean mientras se recalculan */
  function shift(res, k) {
    if (!res || !res.ok || !(k > 0)) return res;
    const pad = a => Array.isArray(a) ? new Array(k).fill(null).concat(a) : a, sx = v => (typeof v === 'number' && Number.isFinite(v) && Math.abs(v) < 1e9 ? v + k : v);
    const pts = e => Object.assign({}, e, {pts: (e.pts || []).map(q => [sx(q[0])].concat(q.slice(1)))});
    const r = Object.assign({}, res);
    r.plots = (res.plots || []).map(p => Object.assign({}, p, {values: pad(p.values)}, Array.isArray(p.ci) ? {ci: pad(p.ci)} : {}));
    r.fills = (res.fills || []).map(f => Array.isArray(f.ci) ? Object.assign({}, f, {ci: pad(f.ci)}) : f);
    r.candles = (res.candles || []).map(c => Object.assign({}, c, {o: pad(c.o), h: pad(c.h), l: pad(c.l), c: pad(c.c), ci: pad(c.ci), wci: pad(c.wci), bci: pad(c.bci)}));
    r.bgcolors = (res.bgcolors || []).map(pts); r.barcolors = (res.barcolors || []).map(pts); r.shapes = (res.shapes || []).map(pts);
    r.labels = (res.labels || []).map(l => Object.assign({}, l, {x: sx(l.x)}));
    r.lines = (res.lines || []).map(l => Object.assign({}, l, {x1: sx(l.x1), x2: sx(l.x2)}));
    r.boxes = (res.boxes || []).map(b => Object.assign({}, b, {l: sx(b.l), r: sx(b.r)}));
    r.polylines = (res.polylines || []).map(q => Object.assign({}, q, {pts: (q.pts || []).map(pt => [sx(pt[0]), pt[1]])}));
    r.linefills = (res.linefills || []).map(f => Object.assign({}, f, {a: [sx(f.a[0]), f.a[1], sx(f.a[2]), f.a[3]], b: [sx(f.b[0]), f.b[1], sx(f.b[2]), f.b[3]]}));
    r.alerts = (res.alerts || []).map(a => Object.assign({}, a, {bars: (a.bars || []).map(sx), msgs: Object.fromEntries(Object.entries(a.msgs || {}).map(([b, m]) => [String(sx(+b)), m]))}));
    if (Array.isArray(res.labelLog)) r.labelLog = res.labelLog.map(q => [sx(q[0])].concat(q.slice(1)));
    if (res.strategy) { const S = res.strategy; r.strategy = Object.assign({}, S, {equity: pad(S.equity), trades: (S.trades || []).map(t => { const u = t.slice(); u[4] = sx(u[4]); u[6] = sx(u[6]); return u; }), open: (S.open || []).map(t => { const u = t.slice(); u[4] = sx(u[4]); return u; }), marks: (S.marks || []).map(m => Object.assign({}, m, {bar: sx(m.bar)}))}); }
    r.stats = Object.assign({}, res.stats, {bars: ((res.stats && res.stats.bars) || 0) + k});
    return r;
  }
  root.CCTPineDraw = {draw, range, drawTrades, contrib, legend, fmtV, shift};
})(typeof self !== 'undefined' ? self : this);
