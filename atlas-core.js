/* VORTEX · Atlas, parte compartida por la app y el servidor: lee lo que calculó el indicador, decide qué decir, explica por qué marcó cada zona
   y lleva el marcador en vivo. Aquí no está la fórmula del indicador (esa es privada): solo se usa su resultado. */
(function (root, factory) { if (typeof module === 'object' && module.exports) module.exports = factory(); else root.CCTAtlasCore = factory(); })(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const fin = Number.isFinite, COST = .0014, MS = {'1h': 36e5, '4h': 144e5};
  const px = v => { if (!fin(v)) return '–'; const a = Math.abs(v); return a >= 1000 ? v.toLocaleString('en-US', {maximumFractionDigits: a >= 10000 ? 0 : 1}) : a >= 1 ? v.toFixed(a >= 10 ? 2 : 3) : v.toPrecision(4); };
  const pc = v => Math.round(v * 100) + ' %', sg = (v, d = 1) => (v >= 0 ? '+' : '−') + Math.abs(v).toFixed(d) + ' %', base = s => String(s).split('@')[0].replace(/[-_/]/g, '').replace(/(USDT|USDC|FDUSD|USD)$/, '');
  /* Resultado del motor → datos con nombre */
  function read(res) {
    if (res._at) return res._at; const d = {}, m = {}; for (const c of res.tables[0].cells) (m[c.r] = m[c.r] || [])[c.c] = c.text;
    for (const k in m) { const v = m[k][1]; d[m[k][0]] = v === 'na' ? NaN : fin(+v) ? +v : v; } const V = t => (res.plots.find(p => p.title === t) || {values: []}).values;
    d.up = V('ia_sube'); d.dn = V('ia_baja'); d.abre = V('abre'); d.cierra = V('cierra'); d.stop = V('stop'); try { Object.defineProperty(res, '_at', {value: d, configurable: true}); } catch {} return d;
  }
  /* ¿Qué dice la otra temporalidad? 1 = lo mismo, -1 = lo contrario, 0 = rango. En 1h mejora las entradas (probado 2022–2026); en 4h es solo información. */
  function agree(dir, o) { if (!o || !dir) return 0; const p = dir > 0 ? o.pU : o.pD, q = dir > 0 ? o.pD : o.pU; return p >= .5 ? 1 : q > p && o.pR < .5 ? -1 : 0; }
  /* Qué hacer ahora. o = {tf, other} (la otra temporalidad, si se conoce) */
  function plan(d, o) {
    const ctx = (d.mayor || 0) + (d.btc || 0), dir = d.est || d.reg, L = dir > 0, a = o && o.other ? agree(dir, o.other) : 0, h1 = !!o && o.tf === '1h', mt = o && o.other ? (a > 0 ? ' La de 4h coincide.' : '') : '';
    if (d.est) { const g = d.est * (d.cierre / d.ent - 1) * 100, nueva = d.velas <= 2 && Math.abs(d.cierre - d.ent) <= d.atr, risk = Math.abs(d.cierre - d.stp) / d.cierre * 100;
      if (nueva && h1 && a < 0) return {k: 'esperar', dir: 0, a, t: 'Esperar', s: `En 1h dio ${L ? 'long' : 'short'}, pero 4h va al revés. Casi siempre que pasa eso, pierde.`, m: '4h va al revés'};
      return {k: nueva ? 'entrar' : 'seguir', dir: d.est, a, t: nueva ? (L ? 'Entrar long' : 'Entrar short') : (L ? 'Long en curso' : 'Short en curso'), s: nueva ? `Señal de ${d.velas < 1 ? 'esta vela' : 'hace ' + d.velas + (d.velas === 1 ? ' vela' : ' velas')}: ${d.motivo}.${h1 ? mt : ''} Stop en ${px(d.stp)}.` : `${sg(g)} desde ${px(d.ent)}. ${d.reg !== d.est ? (d.reg ? 'La IA ya ve lo contrario: cuidado. ' : 'Entró en rango. ') : ''}${h1 && a < 0 ? 'Ojo: 4h va al revés. ' : ''}Sal si toca ${px(d.stp)}. Si no estás dentro, espera.`, m: `sal si toca ${px(d.stp)}`, risk}; }
    if (d.reg === 0) return {k: 'esperar', dir: 0, a: 0, t: 'Esperar', s: fin(d.R1) && fin(d.S1) ? `Rango entre ${px(d.S1)} y ${px(d.R1)}. Hasta que salga, no hay ventaja.` : 'Está en rango. Hasta que salga, no hay ventaja.', m: fin(d.R1) && fin(d.S1) ? `rango ${px(d.S1)} – ${px(d.R1)}` : 'está en rango'};
    const p = L ? d.pU : d.pD, lv = L ? d.R1 : d.S1, w = L ? 'alcista' : 'bajista';
    if (p < d.conf) return {k: 'esperar', dir: 0, a, t: 'Esperar', s: `Empieza a verse ${w}, pero la IA todavía no está segura.`, m: `se inclina ${w}`};
    if ((L ? ctx : -ctx) < d.minCtx) return {k: 'esperar', dir: 0, a, t: 'Esperar', s: `La moneda va ${w}, pero su temporalidad mayor y Bitcoin no la acompañan.`, m: 'el mercado no acompaña'};
    if (h1 && a < 0) return {k: 'esperar', dir: 0, a, t: 'Esperar', s: `En 1h va ${w}, pero 4h va al revés. Casi siempre que pasa eso, pierde.`, m: '4h va al revés'};
    return {k: 'preparar', dir, a, t: L ? 'Preparar long' : 'Preparar short', s: `Entra si cierra ${L ? 'arriba' : 'abajo'} de ${fin(lv) ? px(lv) : 'la zona'}, o con una vela ${L ? 'verde tras una roja' : 'roja tras una verde'}.${h1 ? mt : ''}`, m: `si cierra ${L ? 'arriba' : 'abajo'} de ${fin(lv) ? px(lv) : 'la zona'}`, risk: (d.stopK || 4) * d.atr / d.cierre * 100};
  }
  /* Por qué está ahí esa zona: hechos medidos en las velas, nada inventado. s = 1 soporte, -1 resistencia */
  function reasons(p, s, giros, cs, atr) {
    const out = [], n = cs.length, near = v => Math.abs(v - p) <= .4 * atr; if (!fin(p) || !n || !(atr > 0)) return out; if (giros > 1) out.push({k: 'giros', t: `el precio ya giró ahí ${giros} veces`});
    const w = cs.slice(-120), ext = s > 0 ? Math.min(...w.map(c => c.l)) : Math.max(...w.map(c => c.h)); if (near(ext)) out.push({k: 'ext', t: `es el ${s > 0 ? 'mínimo' : 'máximo'} de las últimas 120 velas`});
    for (let i = n - 5; i > Math.max(1, n - 160); i--) { const c = cs[i]; if (s > 0 ? c.c >= c.o : c.c <= c.o) continue; if (c.l - .3 * atr > p || c.h + .3 * atr < p) continue; let far = -Infinity; for (let j = i + 1; j <= i + 4; j++) far = Math.max(far, s > 0 ? cs[j].h - c.h : c.l - cs[j].l); if (far < 2 * atr) continue; let roto = false; for (let j = i + 1; j < n; j++) if (s > 0 ? cs[j].c < c.l : cs[j].c > c.h) { roto = true; break; } if (roto) continue; out.push({k: 'ob', t: `hay un order block: de ahí salió con fuerza ${s > 0 ? 'hacia arriba' : 'hacia abajo'}`}); break; }
    { const q = cs.slice(-200); let lo = Infinity, hi = -Infinity, tot = 0; for (const c of q) { lo = Math.min(lo, c.l); hi = Math.max(hi, c.h); tot += c.v || 0; } const st = .5 * atr, bins = Math.ceil((hi - lo) / st); if (tot > 0 && p >= lo && p <= hi && bins >= 6 && bins < 400) { const H = new Array(bins).fill(0); for (const c of q) { const a = Math.max(0, Math.floor((c.l - lo) / st)), b = Math.min(bins - 1, Math.floor((c.h - lo) / st)); for (let k = a; k <= b; k++) H[k] += (c.v || 0) / (b - a + 1); } const b0 = Math.min(bins - 1, Math.max(0, Math.floor((p - lo) / st))); if (Math.max(H[b0], H[b0 - 1] || 0, H[b0 + 1] || 0) > 1.6 * tot / bins) out.push({k: 'vol', t: 'ahí se ha movido mucho volumen'}); } }
    { const e = Math.pow(10, Math.floor(Math.log10(p)) - 1), st = p / e >= 50 ? 5 * e : e, r = Math.round(p / st) * st; if (Math.abs(r - p) <= .3 * atr && st > 2 * atr) out.push({k: 'red', t: `está junto a un número redondo (${px(r)})`}); }
    return out;
  }
  const join = l => l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' y ' + l[l.length - 1];
  /* La explicación en palabras de lo que se ve en el gráfico. Devuelve párrafos de trozos [texto, color] (r = resistencia, s = soporte, a = stop, g = rango) */
  function story(d, cs) {
    const P = [], ok = fin(d.R1) && fin(d.S1) && fin(d.pa); if (ok) { const up = d.pa >= .5, p = up ? d.pa : 1 - d.pa, A = up ? d.R1 : d.S1, B = up ? d.S1 : d.R1, ra = reasons(A, up ? -1 : 1, up ? d.gR : d.gS, cs, d.atr).slice(0, 3), rb = reasons(B, up ? 1 : -1, up ? d.gS : d.gR, cs, d.atr).slice(0, 2), par = Math.abs(d.pa - .5) < .06;
      P.push([[par ? 'Está casi parejo: calculo ' : 'Calculo ', ''], [`${pc(p)} de que ${up ? 'suba' : 'baje'} primero a `, 'n'], [px(A), up ? 'r' : 's'], [`, la zona ${up ? 'roja de arriba' : 'verde de abajo'}, ${par ? 'aunque los dos lados le quedan a distancia parecida' : 'porque le queda más cerca que el otro lado'}. `, ''], [ra.length ? `La marqué como ${up ? 'resistencia' : 'soporte'} porque ${join(ra.map(x => x.t))}, así que ahí puede frenarse${up ? '' : ' la caída'}.` : `Es la ${up ? 'resistencia' : 'zona de soporte'} más cercana que encontré.`, '']]);
      P.push([['Si se va al otro lado, lo que ', ''], [`${up ? 'lo detendría está en' : 'le estorba arriba está en'} ${px(B)}`, up ? 's' : 'r'], [`, la zona ${up ? 'verde' : 'roja'}${rb.length ? ': ' + join(rb.map(x => x.t)) : ''}.`, '']]); }
    if (d.est && fin(d.stp)) P.push([['La ', ''], [`línea amarilla punteada en ${px(d.stp)} es el stop`, 'a'], [`. Sigue al precio a distancia y ya no regresa: si la toca, la idea ${d.est > 0 ? 'de subir' : 'de bajar'} dejó de servir.`, '']]);
    if (d.reg === 0) P.push([['El ', ''], ['recuadro gris', 'g'], [` aparece porque la IA ve rango con ${pc(d.pR)} de seguridad: el precio va y viene sin dirección.`, '']]);
    else P.push([['El ', ''], [`canal ${d.reg > 0 ? 'verde' : 'rojo'}`, d.reg > 0 ? 's' : 'r'], [` marca la tendencia ${d.reg > 0 ? 'alcista' : 'bajista'} que la IA ve con ${pc(d.reg > 0 ? d.pU : d.pD)} de seguridad.`, '']]);
    return P;
  }
  const plain = P => P.map(x => x.map(y => y[0]).join('')).join(' ');
  /* Fila del radar (lo que se guarda en el servidor y se enseña en la lista) */
  function row(sym, tf, d, other, t) { const P = plan(d, {tf, other}), r = v => fin(v) ? +(+v).toPrecision(7) : null, q = v => Math.round(v * 1000) / 1000; return {s: sym, tf, t, k: P.k, d: P.dir, a: P.a || 0, ti: P.t, m: P.m || (P.k === 'entrar' ? 'stop ' + px(d.stp) : ''), c: r(d.cierre), R1: r(d.R1), S1: r(d.S1), pa: fin(d.pa) ? q(d.pa) : null, pU: q(d.pU), pR: q(d.pR), pD: q(d.pD), reg: d.reg, ent: d.est ? r(d.ent) : null, stp: d.est ? r(d.stp) : null, v: d.velas}; }
  const ORD = {entrar: 0, preparar: 1, seguir: 2, esperar: 3};
  const sortRows = l => l.slice().sort((x, y) => ORD[x.k] - ORD[y.k] || (y.a || 0) - (x.a || 0) || Math.max(y.pU, y.pD) - Math.max(x.pU, x.pD) || (x.s < y.s ? -1 : 1));

  /* ───────── Marcador en vivo: cada entrada que dio, desde que se encendió, y cómo terminó ───────── */
  const lastSlot = (tf, now) => Math.floor(now / MS[tf]) * MS[tf] - MS[tf];
  /* Entrada nueva: solo si salió en la ÚLTIMA vela cerrada (nunca se agregan jugadas viejas) y no hay otra abierta igual */
  function openTrade(log, sym, tf, d, cs, other, now) { const i = cs.length - 1, dir = d.abre[i]; if (!dir || cs[i].t !== lastSlot(tf, now) || log.some(x => x.s === sym && x.tf === tf && !x.x) || !fin(d.stp)) return null; const a = agree(dir, other); if (tf === '1h' && a < 0) return null; const e = cs[i].c, x = {id: sym + tf + cs[i].t, s: sym, tf, d: dir, t: cs[i].t + MS[tf], e, sl: d.stp, R: Math.abs(e - d.stp), a, u: cs[i].t}; log.push(x); return x; }
  /* Sigue una entrada abierta con las velas nuevas: stop que acompaña al precio, o salida si la IA ve lo contrario */
  function follow(x, d, cs, k) { const M = MS[x.tf]; for (let i = 0; i < cs.length; i++) { const c = cs[i]; if (c.t <= x.u) continue; x.u = c.t; let px0 = null, w = ''; if (x.d > 0 ? c.l <= x.sl : c.h >= x.sl) { px0 = x.d > 0 ? Math.min(c.o, x.sl) : Math.max(c.o, x.sl); w = 'stop'; } else if ((x.d > 0 ? d.dn[i] : d.up[i]) > .5) { px0 = c.c; w = 'ia'; }
      if (px0 != null) { x.x = px0; x.xt = c.t + M; x.w = w; x.r = +((x.d * (px0 - x.e) - COST * x.e) / x.R).toFixed(3); x.p = +((x.d * (px0 / x.e - 1) - COST) * 100).toFixed(2); return true; }
      const ns = x.d > 0 ? c.h - k * d.atr : c.l + k * d.atr; if (x.d * (ns - x.sl) > 0) x.sl = ns; } return false; }
  function score(log, f) { const l = log.filter(x => x.x && (!f || f(x))), g = l.filter(x => x.r > 0), G = g.reduce((a, x) => a + x.r, 0), P = -l.filter(x => x.r <= 0).reduce((a, x) => a + x.r, 0); return {n: l.length, w: g.length, win: l.length ? g.length / l.length : null, pf: P > 0 ? G / P : l.length ? Infinity : null, r: G - P, open: log.filter(x => !x.x && (!f || f(x))).length}; }
  /* Novedades entre dos rondas, para avisar */
  function news(prev, rows, tf) { const by = new Map((prev || []).map(r => [r.s + r.tf, r])), out = []; for (const r of rows) { const p = by.get(r.s + r.tf); if (r.k === 'entrar' && r.v < 1) out.push({s: r.s, tf, e: 'in', d: r.d, x: `Entrar ${r.d > 0 ? 'long' : 'short'} en ${px(r.c)}, stop ${px(r.stp)}${r.a > 0 && tf === '1h' ? ', 4h coincide' : ''}`}); else if (p && p.t < r.t && p.stp != null && r.stp == null) out.push({s: r.s, tf, e: 'out', d: p.d, x: `Salir del ${(p.ent < p.stp) ? 'short' : 'long'} (entró en ${px(p.ent)}, va en ${px(r.c)})`}); else if (p && p.t < r.t && p.reg === 0 && r.reg !== 0) out.push({s: r.s, tf, e: 'rg', d: r.reg, x: `Salió del rango hacia ${r.reg > 0 ? 'arriba' : 'abajo'}`}); } return out; }
  return {MS, COST, px, pc, sg, base, read, agree, plan, reasons, story, plain, row, sortRows, lastSlot, openTrade, follow, score, news};
});
