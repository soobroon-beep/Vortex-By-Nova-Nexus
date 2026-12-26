/* VORTEX · Atlas, parte compartida por la app y el servidor: lee lo que calculó el indicador, decide qué decir, explica por qué marcó cada zona
   y lleva el marcador en vivo. Aquí no está la fórmula del indicador (esa es privada): solo se usa su resultado. */
(function (root, factory) { if (typeof module === 'object' && module.exports) module.exports = factory(); else root.CCTAtlasCore = factory(); })(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const fin = Number.isFinite, COST = .0014, MS = {'1h': 36e5, '4h': 144e5};
  const NF0 = new Intl.NumberFormat('en-US', {maximumFractionDigits: 0}), NF1 = new Intl.NumberFormat('en-US', {maximumFractionDigits: 1}); // reutilizados: crear uno por número era caro en cada cuadro
  const px = v => { if (!fin(v)) return '–'; const a = Math.abs(v); return a >= 1000 ? (a >= 10000 ? NF0 : NF1).format(v) : a >= 1 ? v.toFixed(a >= 10 ? 2 : 3) : v.toPrecision(4); };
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
    if (d.fuera) return {k: 'esperar', dir: 0, a: 0, t: 'Esperar', s: `${d.fuera.w === 'SL' ? 'Tu SL' : 'Tu TP2'} de ${px(d.fuera.p)} ya se tocó en el último ${d.fuera.d > 0 ? 'long' : 'short'}. Espera la próxima señal.`, m: `${d.fuera.w} ${px(d.fuera.p)} ya tocado`};
    const ctx = (d.mayor || 0) + (d.btc || 0), dir = d.est || d.reg, L = dir > 0, a = o && o.other ? agree(dir, o.other) : 0, h1 = !!o && o.tf === '1h', mt = o && o.other ? (a > 0 ? ' La de 4h coincide.' : '') : '';
    if (d.est) { const g = d.est * (d.cierre / d.ent - 1) * 100, nueva = d.velas <= 2 && Math.abs(d.cierre - d.ent) <= d.atr, risk = Math.abs(d.cierre - d.stp) / d.cierre * 100;
      if (nueva && h1 && a < 0) return {k: 'esperar', dir: 0, a, t: 'Esperar', s: `En 1h dio ${L ? 'long' : 'short'}, pero 4h va al revés. Casi siempre que pasa eso, pierde.`, m: '4h va al revés'};
      return {k: nueva ? 'entrar' : 'seguir', dir: d.est, a, t: nueva ? (L ? 'Entrar long' : 'Entrar short') : (L ? 'Long en curso' : 'Short en curso'), s: nueva ? `Señal de ${d.velas < 1 ? 'esta vela' : 'hace ' + d.velas + (d.velas === 1 ? ' vela' : ' velas')}: ${d.motivo}.${h1 ? mt : ''} Stop en ${px(d.stp)}.` : `${sg(g)} desde ${px(d.ent)}. ${d.reg !== d.est ? (d.reg ? 'La IA ya ve lo contrario: cuidado. ' : 'Entró en rango. ') : ''}${h1 && a < 0 ? 'Ojo: 4h va al revés. ' : ''}Sal si toca ${px(d.stp)}. ¿No estás dentro? Ya es tarde: no la persigas.`, m: `sal si toca ${px(d.stp)}`, risk}; }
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
  /* ───────── Territorio: ¿rango, tendencia o pausa? Se mide en las velas CERRADAS y tiene memoria ─────────
     Un rango nace cuando el precio visita techo y piso por turnos dentro de un ancho corto para el tiempo que lleva,
     y solo termina con una salida confirmada. Si la salida falla y el precio regresa, el rango sigue desde donde empezó.
     o = {tam: 'Automático'|'Corto'|'Medio'|'Largo', sale: '1 cierre'|'2 cierres'|'Cierre con fuerza'} */
  const TAM = {Corto: [20, 70], Medio: [40, 180], Largo: [90, 500], 'Automático': [40, 300]};
  function visits(cs, a, b, lo, hi) { const q = (hi - lo) / 4, T = [], B = []; let side = 0, alt = 0, ext = 0, last = 0; const end = () => { if (side > 0) T.push(ext); else if (side < 0) B.push(ext); };
    for (let i = a; i <= b; i++) { const c = cs[i], s = c.c >= hi - q ? 1 : c.c <= lo + q ? -1 : c.c > lo + 1.6 * q && c.c < hi - 1.6 * q ? 0 : side; if (s !== side) { end(); side = s; if (s) { if (s !== last) { alt++; last = s; } ext = s > 0 ? c.h : c.l; } } else if (s) ext = s > 0 ? Math.max(ext, c.h) : Math.min(ext, c.l); }
    end(); return {T, B, alt}; }
  const med = l => { const s = l.slice().sort((x, y) => x - y), n = s.length; return n ? n % 2 ? s[n >> 1] : (s[n / 2 - 1] + s[n / 2]) / 2 : NaN; };
  function findRange(cs, i, from, at, N0, N1, wide) { // si es ancho para su edad, se le piden más idas y vueltas; la ventana más larga que termina en i y se comporta como rango
    let hi = -Infinity, lo = Infinity, best = null, chk = 0; for (let j = i; j >= from && i - j < N1; j--) { const c = cs[j].c; if (c > hi) hi = c; if (c < lo) lo = c; const n = i - j + 1; if (hi - lo > wide * at * Math.sqrt(N1)) break; if (n < N0 || n < chk || hi - lo > wide * at * Math.sqrt(n) || hi - lo < 1.2 * at) continue; chk = n + Math.max(1, n >> 5); const v = visits(cs, j, i, lo, hi); if (v.alt >= (hi - lo > .5 * wide * at * Math.sqrt(n) ? 7 : 4) && v.T.length >= 2 && v.B.length >= 2) best = {a: j, hi, lo}; } return best; }
  /* Siempre se mide con las últimas 1000 velas cerradas: así el gráfico, el Radar y los avisos ven lo mismo */
  const LAST = 1000;
  function territory(cs, o) { const k = cs.length - LAST, T = measure(k > 0 ? cs.slice(k) : cs, o); if (!T || k <= 0) return T; T.a += k; if (T.x != null) T.x += k; if (T.inner) T.inner.a += k; if (T.fake) T.fake = T.fake.map(x => x + k); if (T.prev) { T.prev = Object.assign({}, T.prev); for (const q of ['a', 'b', 'end']) T.prev[q] += k; } return T; }
  function measure(cs, o) {
    const n = cs.length; if (n < 60) return null; const [N0, N1] = TAM[o && o.tam] || TAM['Automático'], sale = (o && o.sale) || '2 cierres', atr = new Float64Array(n); let s = cs[0].h - cs[0].l; for (let i = 0; i < n; i++) { const c = cs[i], p = i ? cs[i - 1].c : c.o, t = Math.max(c.h, p) - Math.min(c.l, p); s = i < 100 ? (s * i + t) / (i + 1) : s + (t - s) / 100; atr[i] = s; }
    let R = null, prev = null, out = 0, ev = null; const start = 30, size = (b, i) => { const v = visits(cs, b.a, i, b.lo, b.hi); b.top = med(v.T); b.bot = med(v.B); b.nT = v.T.length; b.nB = v.B.length; }, beyond = (b, i) => { const c = cs[i].c, m = .15 * atr[i], u = Math.max(b.hi, b.top) + m, d = Math.min(b.lo, b.bot) - m; return c > u ? c - u : c < d ? c - d : 0; };
    for (let i = start; i < n; i++) {
      ev = null; if (R) { const e = beyond(R, i), k = Math.sign(e); if (!e) { if (out) R.fake.push(i - 1); out = 0; R.b = i;
          if (i - R.a >= 160 && i % 4 === 0) { const L = Math.max(100, (i - R.a) >> 1); let h = -Infinity, l = Infinity; for (let j = i - L; j <= i; j++) { if (cs[j].c > h) h = cs[j].c; if (cs[j].c < l) l = cs[j].c; } if (h - l < .5 * (R.hi - R.lo)) { const f = findRange(cs, i, i - L, atr[i], N0, N1, 1); if (f) { R = Object.assign(f, {b: i, fake: []}); size(R, i); } } } // el rango viejo quedó enorme (p. ej. tras un desplome): se queda con el que de verdad se está respetando
          continue; } out = Math.sign(out) === k ? out + k : k;
        if (sale === 'Cierre con fuerza' ? Math.abs(e) >= .8 * atr[i] || Math.abs(out) >= 4 : Math.abs(out) >= (sale === '1 cierre' ? 1 : 2)) { R.b = i - Math.abs(out); R.end = i; R.dir = k; size(R, R.b); prev = R; R = null; out = 0; ev = {e: 'sale', dir: k, lv: k > 0 ? prev.top : prev.bot}; } continue; }
      if (prev && i - prev.end <= Math.min(20, Math.max(6, (prev.b - prev.a) >> 2)) && !beyond(prev, i) && !beyond(prev, i - 1)) { R = prev; ev = {e: 'falla', dir: prev.dir, lv: prev.dir > 0 ? prev.top : prev.bot}; R.fake.push(prev.end); delete R.end; delete R.dir; R.b = i; prev = null; out = 0; continue; }
      const f = findRange(cs, i, Math.max(0, i - N1), atr[i], N0, N1, 1); if (f) { R = Object.assign(f, {b: i, fake: []}); size(R, i); if (prev && prev.a >= R.a) prev = null; out = 0; }
    }
    const li = n - 1, at = atr[li]; if (R) { size(R, li); const w = R.hi - R.lo; let hi = -Infinity, lo = Infinity, m = 0; for (let j = li; j > R.a; j--) { hi = Math.max(hi, cs[j].h); lo = Math.min(lo, cs[j].l); if (hi - lo > .5 * w) break; m = li - j + 1; if (m > .5 * (li - R.a)) { m = 0; break; } }
      let inner = null; if (m >= 12) { hi = -Infinity; lo = Infinity; for (let j = li - m + 1; j <= li; j++) { hi = Math.max(hi, cs[j].h); lo = Math.min(lo, cs[j].l); } inner = {a: li - m + 1, top: hi, bot: lo, n: m}; }
      return {k: 'rango', dir: 0, a: R.a, n: li - R.a + 1, top: R.top, bot: R.bot, nT: R.nT, nB: R.nB, fake: R.fake.filter(x => x >= R.a), inner, prev: null, sale: out, ev}; }
    let bt = 0, bm = 0; for (let m = 16; m <= Math.min(300, li); m++) { const t = (cs[li].c - cs[li - m].c) / (at * Math.sqrt(m)); if (Math.abs(t) > Math.abs(bt)) { bt = t; bm = m; } } const dir = Math.sign(bt); let r = {k: 'mixto', dir: 0, a: li - bm, n: bm, ev};
    if (Math.abs(bt) >= .7) { let a = li - bm, x = a; for (let j = a; j <= li; j++) if (dir > 0 ? cs[j].h > cs[x].h : cs[j].l < cs[x].l) x = j; const X = dir > 0 ? cs[x].h : cs[x].l, leg = Math.abs(X - cs[a].c), back = Math.abs(X - cs[li].c); r = {k: li - x >= 10 || back > .38 * leg ? 'pausa' : 'tendencia', dir, a, n: li - a + 1, x, back: leg ? back / leg : 0, ev}; }
    r.prev = prev && li - prev.end < 200 ? prev : null; return r;
  }
  const dur = (n, tf) => { const h = n * ({m: 1 / 60, h: 1, d: 24, w: 168}[String(tf).slice(-1)] || 1) * (parseFloat(tf) || 1); return h < 36 ? Math.round(h) + ' h' : Math.round(h / 24) + ' días'; };
  /* La acción sale de las reglas; aquí solo se dice en qué territorio está (lo usan la tarjeta y el Radar) */
  function view(P, d, T) {
    if (!T || d.est || d.fuera) return P; const w = T.dir > 0 ? 'alcista' : 'bajista';
    if (T.k === 'rango') { const z = `${px(T.bot)} y ${px(T.top)}`; if (P.k === 'preparar') P.s += ` Ojo: sigue dentro del rango entre ${z}.`; else if (d.reg === 0) { P.s = `Lleva ${T.n} velas en rango entre ${z}. Hasta que salga, no hay ventaja.`; P.m = `rango ${px(T.bot)} – ${px(T.top)}`; } }
    else if (P.k === 'esperar' && d.reg === 0) { P.s = T.k === 'pausa' ? `Pausa dentro de una tendencia ${w}. Espera a que la IA vea que retoma.` : T.k === 'tendencia' ? `El precio viene en tendencia ${w}, pero la IA ve que pierde fuerza.` : 'No hay rango ni tendencia clara. Sin ventaja por ahora.'; P.m = T.k === 'mixto' ? 'sin dirección clara' : T.k === 'pausa' ? `pausa en tendencia ${w}` : `tendencia ${w} sin fuerza`; }
    return P; }
  /* ───────── Plan A+: zonas de 4h por confluencia, confirmación en 1h ─────────
     La fórmula de las zonas es privada (nova-plan, corre en 4h); aquí solo se siguen sus reglas de operación.
     z = {t, l1 borde de entrada, l2 borde lejano, l3 SL, l4 lecturas (negativo = no alcanza), s1…s4, ctx, atr, up, dn} por vela de 4h · h1 = velas cerradas de 1h
     Entra cuando una vela de 1h toca la zona y cierra de regreso a favor. SL fijo, TP1 a 1.5R (mitad y SL a la entrada), TP2 a 3R. */
  const LEC = ['Nube de 100', 'Perfil de volumen', 'Fibonacci', 'Order block', 'Liquidez'], bits = w => LEC.filter((_, q) => Math.abs(w || 0) >> q & 1), PL = {ctx: .4, ai: .3, min: 3, tp1: 1.5, tp2: 3},
    /* Estilos medidos en 11 monedas (2022–2024 para elegir, 2025–2026 para comprobar). f: pide que la zona tenga fuerza completa */
    STY = {Conservador: {ctx: .8, f: 1}, Equilibrado: {ctx: .4, f: 1}, Activo: {ctx: .4, f: 0}};
  /* ───────── SL y TP a tu medida ─────────
     Salen de los ajustes vx_* de Atlas. null = los de Atlas (los medidos). No cambian cuándo hay señal: solo dónde se sale.
     m: SL de Atlas, en % del precio o en ATR (v) · u: TP en veces el riesgo (R) o en % del precio (a = TP1, b = TP2) */
  const LVD = {vx_slm: 'De Atlas', vx_slp: 1.5, vx_sla: 1.5, vx_tpm: 'Veces el riesgo (R)', vx_t1r: PL.tp1, vx_t2r: PL.tp2, vx_t1p: 2, vx_t2p: 4}, VIG = 5;
  function lvOf(i) {
    i = i || {}; const n = (k, a, b) => { const v = i[k] == null || i[k] === '' ? NaN : +i[k]; return fin(v) && v > 0 ? Math.min(b, Math.max(a, v)) : LVD[k]; }, m = i.vx_slm === 'Porcentaje' ? '%' : i.vx_slm === 'ATR' ? 'ATR' : '', u = i.vx_tpm === 'Porcentaje' ? '%' : 'R', a = u === '%' ? n('vx_t1p', .1, 200) : n('vx_t1r', .1, 30), b = Math.max(a, u === '%' ? n('vx_t2p', .1, 400) : n('vx_t2r', .1, 60));
    return !m && u === 'R' && a === PL.tp1 && b === PL.tp2 ? null : {m, v: m === '%' ? n('vx_slp', .1, 50) : m ? n('vx_sla', .1, 20) : 0, u, a, b}; }
  /* e entrada · s0 SL de Atlas · at ATR */
  function levels(d, e, s0, at, lv) { const sl = lv && lv.m === '%' ? e * (1 - d * lv.v / 100) : lv && lv.m && at > 0 ? e - d * lv.v * at : s0, R = Math.abs(e - sl), t = v => lv && lv.u === '%' ? Math.max(e * .001, e * (1 + d * v / 100)) : e + d * v * R; return {sl, R, tp1: t(lv ? lv.a : PL.tp1), tp2: t(lv ? lv.b : PL.tp2)}; }
  const atrAt = (cs, i) => { let s = 0, k = 0; for (let j = Math.max(1, i - 99); j <= i; j++, k++) s += Math.max(cs[j].h, cs[j - 1].c) - Math.min(cs[j].l, cs[j - 1].c); return k ? s / k : 0; };
  const entryAt = d => { if (!d.est || !d.abre) return -1; let i = d.abre.length - 1; while (i >= 0 && !d.abre[i]) i--; return i; };
  /* Señal de tendencia con tus niveles: el SL que sigue al precio se respeta cuando ya va más cerca que el tuyo. Si el tuyo o tu TP2 ya se tocó, la señal terminó (fuera) */
  function ownTrend(d, cs, lv) {
    if (!lv || !d.est) return d; const i = entryAt(d), q = d.est; if (i < 0 || !cs[i] || !fin(d.ent)) return d; const s0 = d.stop && d.stop[i] != null ? d.stop[i] : d.stp, L = levels(q, d.ent, s0, atrAt(cs, i), lv);
    for (let j = i + 1; j < cs.length; j++) { const c = cs[j], w = q * ((q > 0 ? c.l : c.h) - L.sl) <= 0 ? 'SL' : q * ((q > 0 ? c.h : c.l) - L.tp2) >= 0 ? 'TP2' : ''; if (w) return Object.assign({}, d, {est: 0, fuera: {w, d: q, p: w === 'SL' ? L.sl : L.tp2}}); }
    return Object.assign({}, d, {stp: q > 0 ? Math.max(L.sl, fin(d.stp) ? d.stp : L.sl) : Math.min(L.sl, fin(d.stp) ? d.stp : L.sl), R0: L.R, tp1: L.tp1, tp2: L.tp2}); }
  /* Lo mismo para una fila que llegó del servidor (trae el máximo y el mínimo desde la entrada) */
  function ownRow(r, lv) {
    if (!lv || r.ent == null || r.stp == null || !r.x || !(r.k === 'entrar' || r.k === 'seguir')) return r; const q = r.d, L = levels(q, r.ent, r.x.s0, r.x.at, lv), bad = q > 0 ? r.x.lo : r.x.hi, top = q > 0 ? r.x.hi : r.x.lo;
    const w = bad != null && q * (bad - L.sl) <= 0 ? 'SL' : top != null && q * (top - L.tp2) >= 0 ? 'TP2' : ''; if (w) { const P = plan({fuera: {w, d: q, p: w === 'SL' ? L.sl : L.tp2}}); return Object.assign({}, r, {k: P.k, d: 0, ti: P.t, m: P.m, ent: null, stp: null}); }
    const stp = q > 0 ? Math.max(L.sl, r.stp) : Math.min(L.sl, r.stp); return Object.assign({}, r, {stp, m: 'SL ' + px(stp)}); }
  /* Plan A+ del servidor (SL y TP de Atlas) → con tus niveles. Si el tuyo ya cerró la operación, vale la última entrada confirmada después (rec) */
  function ownPlan(M, lv) {
    if (!lv || !M) return M; const f = o => { if (!o || o.s0 == null) return o; const d = o.d, L = levels(d, o.e, o.s0, o.at, lv), bad = d > 0 ? o.mn : o.mx, top = d > 0 ? o.mx : o.mn, hit = (v, p) => v != null && d * (v - p) >= 0, sl = bad != null && d * (bad - L.sl) <= 0; if (sl || hit(top, L.tp2)) return null; const h = hit(top, L.tp1) ? 1 : 0; if (h && d * (M.c - o.e) <= 0) return null; // tras TP1 el SL está en la entrada
      return Object.assign({}, o, {sl: L.sl, st: h ? o.e : L.sl, R: L.R, tp1: L.tp1, tp2: L.tp2, h}); };
    const a = f(M.open); return Object.assign({}, M, {open: a || (M.rec && (!M.open || M.rec.t > M.open.t) ? f(M.rec) : null)}); }
  /* Estela doble y bandas de reversión: SOLO dibujo, no cambian señales, avisos ni marcador.
     Estela: dos líneas del mismo lado del precio, la de esta temporalidad y la de la mayor (EST). El lado lo decide la mayor con velas YA cerradas (se arman con las mismas velas del gráfico): no se repinta.
     Bandas: promedio de 70 velas suavizado ± 6, 7 y 8 ATR, las distancias de Reversal Bands de Nova Nexus. */
  const EST = {'1m': '5m', '3m': '15m', '5m': '15m', '15m': '1h', '30m': '2h', '1h': '4h', '2h': '12h', '4h': '1d', '1d': '1w', '1w': '1M'}, DIA = 864e5,
    bucket = {'5m': t => Math.floor(t / 3e5), '15m': t => Math.floor(t / 9e5), '1h': t => Math.floor(t / 36e5), '2h': t => Math.floor(t / 72e5), '4h': t => Math.floor(t / 144e5), '12h': t => Math.floor(t / 432e5), '1d': t => Math.floor(t / DIA), '1w': t => Math.floor((t - 4 * DIA) / (7 * DIA)), '1M': t => { const d = new Date(t); return d.getUTCFullYear() * 12 + d.getUTCMonth(); }};
  const emaA = (a, L) => { const q = 2 / (L + 1); let e = null; return a.map(v => fin(v) ? (e = e === null ? v : e + q * (v - e)) : NaN); };
  const atrA = (c, L) => { let e = null; return c.map((x, i) => { const v = i ? Math.max(x.h - x.l, Math.abs(x.h - c[i - 1].c), Math.abs(x.l - c[i - 1].c)) : x.h - x.l; return (e = e === null ? v : e + (v - e) / L); }); };
  /* o: lo que él personaliza en Ajustes. Sin nada, los valores de siempre. Si la mayor elegida no es mayor o le faltan velas, se usa la automática */
  const TFS = ['1m', '3m', '5m', '15m', '30m', '1h', '2h', '4h', '12h', '1d', '1w', '1M'], ED = {len: 30, dist: 1.5, sep: 2.2, su: 3}, RD = {len: 70, su: 14, a: 6, b: 8};
  function estela(cs, tf, o) {
    o = Object.assign({}, ED, o); const n = cs.length, T0 = EST[tf], T = o.T && bucket[o.T] && TFS.indexOf(o.T) > TFS.indexOf(tf) ? o.T : T0; if (!T0 || n < 60) return null; const bk = bucket[T], big = [], ix = new Int32Array(n); let b = null;
    for (let i = 0; i < n; i++) { const c = cs[i], id = bk(c.t); if (id !== b) { b = id; big.push({o: c.o, h: c.h, l: c.l, c: c.c}); } else { const x = big[big.length - 1]; x.h = Math.max(x.h, c.h); x.l = Math.min(x.l, c.l); x.c = c.c; } ix[i] = big.length - 2; } // -2: la última mayor que ya cerró
    if (big.length < 14) return T !== T0 ? estela(cs, tf, Object.assign({}, o, {T: ''})) : null; const k = Math.max(2, Math.round(n / big.length)), B = big.slice(0, -1), be = emaA(B.map(x => x.c), 10), ba = atrA(B, 20); let t = 0; const bd = B.map((x, i) => (t = x.c > be[i] + .35 * ba[i] ? 1 : x.c < be[i] - .35 * ba[i] ? -1 : t));
    const at = (a, i) => ix[i] >= 0 ? a[ix[i]] : NaN, dir = cs.map((_, i) => at(bd, i) || 0), sg = emaA(emaA(dir, 4), 4), e1 = emaA(cs.map(x => x.c), o.len), a1 = emaA(atrA(cs, 20), 6), m2 = emaA(emaA(cs.map((_, i) => at(be, i)), k), 3), a2 = emaA(cs.map((_, i) => at(ba, i)), 2 * k);
    const f0 = e1.map((v, i) => v - sg[i] * o.dist * a1[i]), f = emaA(f0, o.su), s = emaA(m2.map((v, i) => { const w = v - sg[i] * 1.15 * a2[i], z = Math.sign(sg[i]) || 1, u = Math.abs(sg[i]) * a1[i]; return f0[i] - z * Math.min(o.sep * u, Math.max(Math.min(.9, o.sep) * u, (f0[i] - w) * z)); }), o.su + 1); // van juntas: la mayor nunca se encima con la chica ni se aleja más de «sep» ATR (él las quiere en paralelo)
    let q = 0; const own = cs.map((x, i) => (q = x.c > e1[i] + 1.1 * a1[i] ? 1 : x.c < e1[i] - 1.1 * a1[i] ? -1 : q)), ok = emaA(own.map((v, i) => v === dir[i] ? 1 : .4), 5), from = Math.max(ix.findIndex(v => v >= 10), 30);
    return {tf, T, f, s, sg, dir, own, ok, from, a: a1, m: emaA(emaA(cs.map(x => x.c), 4), 2)}; }
  function reversion(cs, o) {
    o = Object.assign({}, RD, o); const n = cs.length; if (n < o.len + 20) return null; let sum = 0; const L = Math.max(1, Math.round(o.len * 58 / 70)), b = Math.max(o.b, o.a + .2), K = [o.a, (o.a + b) / 2, b], m = emaA(cs.map((x, i) => { sum += x.c; if (i >= L) sum -= cs[i - L].c; return i >= L - 1 ? sum / L : NaN; }), o.su), a = emaA(atrA(cs, o.len), 20), w = k => m.map((v, i) => v + k * a[i]); return {up: K.map(w), dn: K.map(k => w(-k)), from: o.len + 2}; }
  /* Una señal vale 5 velas desde que se confirma: las A+ en velas de 1h, las de tendencia en las de su temporalidad. Después ya no sale en las listas */
  function vence(r, now) {
    if (r.k !== 'entrar' && r.k !== 'seguir') return r; const et = r.ap ? '1h' : r.tf, ms = MS[et], st = r.ap ? r.plan.t + ms : r.st0 || (fin(r.v) ? r.t - r.v * ms + ms : NaN); if (!fin(st)) return r; const age = Math.max(1, Math.floor((now - st) / ms) + 1);
    return age > VIG ? Object.assign({}, r, {k: 'esperar', d: 0, ap: 0, a: 0, q: null, old: 1, plan: null, ti: 'Sin señal', m: `la última pasó de ${VIG} velas`}) : Object.assign({}, r, {st, age, et}); }
  function sideOf(z, u, d, S = STY.Equilibrado, lv) { const k = d > 0 ? 'l' : 's', e = z[k + '1'][u], sl = z[k + '3'][u]; if (!fin(e) || !fin(sl)) return null; const w = z[k + '4'][u], f = bits(w), op = d > 0 ? z.dn[u] : z.up[u], c = [f.length >= PL.min && (!S.f || w > 0), d * z.ctx[u] >= S.ctx, !(op > PL.ai)]; return {d, e, g: w > 0 ? 'A+' : 'A', far: z[k + '2'][u], s0: sl, ...levels(d, e, sl, z.atr[u], lv), f, c, ok: c.every(Boolean), n: c.filter(Boolean).length, op}; }
  function master(z, h1, estilo, lv) {
    const Y = STY[estilo] || STY.Equilibrado;
    const n = h1.length, m = z.t.length, hist = []; if (!m || n < 50) return null; let j = -1, p = null; const ix = new Int32Array(n); for (let i = 0; i < n; i++) { while (j + 1 < m && z.t[j + 1] + MS['4h'] <= h1[i].t + MS['1h']) j++; ix[i] = j; }
    const enter = i => { const c = h1[i], u = ix[i - 1]; for (const d of [1, -1]) { const s = sideOf(z, u, d, Y); if (!s || !s.ok || d * ((d > 0 ? c.l : c.h) - s.e) > 0 || !(d * (c.c - s.e) > 0) || !(d * (c.c - c.o) > 0) || d * (c.c - s.e) > .8 * z.atr[u]) continue; if (d * (c.c - s.s0) < .4 * z.atr[u]) continue; return Object.assign({d, t: c.t, e: c.c, s0: s.s0, at: z.atr[u], f: s.f, g: s.g}, levels(d, c.c, s.s0, z.atr[u], lv)); } return null; }, open = p => { if (p) { p.st = p.sl; p.mn = p.mx = null; } return p; }, ext = (p, c) => { p.mn = p.mn == null ? c.l : Math.min(p.mn, c.l); p.mx = p.mx == null ? c.h : Math.max(p.mx, c.h); };
    for (let i = 1; i < n; i++) { const c = h1[i], u = ix[i - 1], q = ix[i]; if (u < 0) continue; if (p) ext(p, c);
      if (p) { const d = p.d, lo = d > 0 ? c.l : c.h, hi = d > 0 ? c.h : c.l; let x = null, w = ''; if (d * (lo - p.st) <= 0) { x = d > 0 ? Math.min(c.o, p.st) : Math.max(c.o, p.st); w = p.h ? 'entrada' : 'SL'; } else if ((d > 0 ? z.dn[q] : z.up[q]) > .5) { x = c.c; w = 'IA'; }
        if (x == null && !p.h && d * (hi - p.tp1) >= 0) { p.h = 1; p.ht = c.t; p.st = p.e; } if (x == null && d * (hi - p.tp2) >= 0) { x = p.tp2; w = 'TP2'; }
        if (x != null) { p.x = x; p.xt = c.t; p.w = w; p.r = (p.h ? .5 * p.d * (p.tp1 - p.e) / p.R : 0) + (p.h ? .5 : 1) * d * (x - p.e) / p.R - COST * p.e / p.R; hist.push(p); p = null; } }
      if (!p) p = open(enter(i)); }
    let rec = null; for (let i = n - 1; i >= Math.max(1, n - VIG) && !rec; i--) if (ix[i - 1] >= 0 && (rec = open(enter(i)))) for (let j = i + 1; j < n; j++) ext(rec, h1[j]); // última entrada confirmada, aunque hubiera otra abierta
    if (p) p.age = (h1[n - 1].t - p.t) / MS['1h'] + 1;
    const u = ix[n - 1], L = sideOf(z, u, 1, Y, lv), S = sideOf(z, u, -1, Y, lv), c = h1[n - 1], fav = L && S ? (L.n !== S.n ? (L.n > S.n ? 1 : -1) : Math.abs(L.e - c.c) <= Math.abs(S.e - c.c) ? 1 : -1) : L ? 1 : S ? -1 : 0, F = fav > 0 ? L : fav < 0 ? S : null;
    return {open: p, rec, hist, L, S, fav, F, dentro: !!F && fav * ((fav > 0 ? c.l : c.h) - F.e) <= 0, atr: z.atr[u], ctx: z.ctx[u]};
  }
  /* Encabezado del Plan A+: lo usan IGUAL la tarjeta del indicador, el Screener y el Radar. M = master() o su versión corta (slim).
     P = plan de tendencia {k, dir} · d = {motivo, ent, stp}. c: color (d = su dirección, a = vigilar, m = neutro). Orden: operación abierta → tendencia → zona */
  const SD = x => x > 0 ? 'Long' : 'Short', FALTA = F => (l => (l.length > 1 ? 'faltan ' : 'falta ') + l.slice(0, -1).concat(l.length > 1 ? ['y ' + l[l.length - 1]] : l).join(l.length > 2 ? ', ' : ' '))([F.c[0] ? '' : 'confluencia', F.c[1] ? '' : 'tendencia diaria a favor', F.c[2] ? '' : 'IA de 4h a favor'].filter(Boolean));
  function headline(M, P, d) {
    if (!M) return null; const o = M.open; if (o) return {k: 'plan', dir: o.d, c: 'd', t: `${SD(o.d)} ${o.g || 'A+'} ${o.h ? '· TP1 logrado' : 'activo'}`, s: `Entrada ${px(o.e)}. ${o.h ? 'SL en la entrada' : 'SL ' + px(o.sl)}, siguiente objetivo ${px(o.h ? o.tp2 : o.tp1)}.${o.age > VIG ? ' Entrada vencida: si no estás dentro, espera la próxima.' : ''}`, m: `SL ${px(o.st)} · ${o.h ? 'TP2 ' + px(o.tp2) : 'TP1 ' + px(o.tp1)}`};
    if (P.k === 'entrar') return {k: P.k, dir: P.dir, c: 'd', t: `Señal ${SD(P.dir).toLowerCase()}`, s: `Entrada de tendencia: ${d.motivo}. SL ${px(d.stp)}, sigue al precio.`, m: `SL ${px(d.stp)}`};
    if (P.k === 'seguir') return {k: P.k, dir: P.dir, c: 'd', t: `${SD(P.dir)} en curso`, s: `Desde ${px(d.ent)}, SL en ${px(d.stp)}. Entrada vencida: espera la próxima zona.`, m: `SL ${px(d.stp)}`};
    const F = M.F; if (!F) return {k: 'esperar', dir: 0, c: 'm', t: 'Sin zona operable', s: 'No hay suficientes lecturas juntas cerca del precio.', m: 'sin zona cercana'}; const w = SD(F.d).toLowerCase();
    return {k: 'esperar', dir: 0, c: F.ok ? (M.dentro ? 'd' : 'a') : 'm', z: F.ok ? F.d : 0, g: {n: F.n, of: 4}, t: F.ok ? (M.dentro ? `En zona ${w}` : `Zona ${w} vigente`) : 'En espera', s: F.ok ? (M.dentro ? `Todo listo: entra cuando una vela de 1h cierre ${F.d > 0 ? 'arriba' : 'abajo'} de ${px(F.e)}.` : `Vigilar ${px(F.e)}: entra si una vela de 1h lo toca y cierra ${F.d > 0 ? 'arriba' : 'abajo'}.`) : `${M.dentro ? 'El precio ya está en el' : 'El'} ${w} de ${px(F.e)}, pero no se opera: ${F.c ? FALTA(F) : 'faltan condiciones'}.`, m: F.ok ? `entrada ${px(F.e)}` : `${w} ${px(F.e)} no activa`}; }
  /* ¿Todavía se puede tomar la entrada? Precio a menos de media R, sin tocar SL y sin TP1 (igual que «Preparar orden») */
  const canEnter = (o, last) => !!o && !o.h && !(o.age > VIG) && Math.abs(last - o.e) <= .5 * o.R && (last - o.sl) * o.d > 0;
  /* Versión corta de master() para guardar o listar; c = último cierre de 1h */
  function slim(M, c) { if (!M) return null; const r = v => fin(v) ? +(+v).toPrecision(8) : null, F = M.F, k = o => o ? {d: o.d, g: o.g || 'A+', t: o.t, e: r(o.e), sl: r(o.sl), st: r(o.st), R: r(o.R), tp1: r(o.tp1), tp2: r(o.tp2), h: o.h ? 1 : 0, s0: r(o.s0), at: r(o.at), mn: r(o.mn), mx: r(o.mx)} : null; return {c: r(c), open: k(M.open), rec: k(M.rec), F: F ? {d: F.d, e: r(F.e), far: r(F.far), ok: !!F.ok, n: F.n} : null, dentro: !!M.dentro}; }
  /* Fila del radar + plan A+ → la fila que se enseña, con el mismo encabezado que la tarjeta */
  function withPlan(r, M) {
    if (!M) return r; const h = headline(M, {k: r.k, dir: r.d}, {motivo: '', ent: r.ent, stp: r.stp}), o = M.open, x = Object.assign({}, r, {ti: h.t, m: h.m, d: h.dir, ap: 0, q: h.g ? [h.g.n, h.g.of] : null}); if (h.k !== 'plan' && h.k !== 'esperar') return x;
    if (o) return Object.assign(x, {k: canEnter(o, M.c) ? 'entrar' : 'seguir', ap: 1, plan: o}); x.k = h.z ? 'preparar' : 'esperar'; x.d = h.z || 0; if (!h.z && M.F) x.m = `${SD(M.F.d).toLowerCase()} ${px(M.F.e)}`; if (!h.z && r.T && r.T.k === 'rango' && r.T.a != null) x.m = `rango ${px(r.T.b)} – ${px(r.T.a)}`; return x; }
  /* ───────── Segunda opinión: hechos (calendario, Bitcoin, noticias) → aviso. Nunca cambia la señal ───────── */
  const NOM = {BTC: 'bitcoin', ETH: 'ethereum|ether', SOL: 'solana', XRP: 'xrp|ripple', BNB: 'bnb|binance coin', DOGE: 'dogecoin', ADA: 'cardano', AVAX: 'avalanche', LINK: 'chainlink', LTC: 'litecoin', NEAR: 'near protocol', TRX: 'tron', TON: 'toncoin', DOT: 'polkadot', SUI: 'sui'};
  function opFacts(o) { // o = {base, dir, now, events, news, btc: velas de 1h}
    const H = 36e5, limpio = t => String(t || '').replace(/[\x00-\x1f<>{}`]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 140), ev = (o.events || []).filter(e => e && e.t > o.now - .25 * H && e.t < o.now + 24 * H && /high|alto/i.test(e.impact || '') && /^(USD|ALL)$/.test(e.country)).sort((a, b) => a.t - b.t).slice(0, 4).map(e => ({t: e.t, h: (e.t - o.now) / H, n: limpio(e.title)}));
    const re = new RegExp(`(^|[^a-záéíóúñ])(${o.base.toLowerCase().replace(/[^a-z0-9]/g, '')}${NOM[o.base] ? '|' + NOM[o.base] : ''})([^a-záéíóúñ]|$)`, 'i'), ma = /bitcoin|\bbtc\b|\bfed\b|reserva federal|inflaci|tasas? de inter|aranceles|\bsec\b|\betf\b|liquidaci|hackeo|regulaci/i, nw = (o.news || []).filter(x => x && x.title && x.t <= o.now + H && x.t > o.now - 36 * H).map(x => ({t: x.t, n: limpio(x.title), own: re.test(x.title), m: ma.test(x.title)})).filter(x => x.own || x.m).sort((a, b) => b.own - a.own || b.t - a.t).slice(0, 8);
    const b = o.btc || [], n = b.length, ch = k => n > k ? (b[n - 1].c / b[n - 1 - k].c - 1) * 100 : NaN; return {ev, nw, b4: ch(4), b24: ch(24)}; }
  function opRule(f, dir) { // mínimo de cautela que la IA no puede bajar: 0 a favor · 1 con cuidado · 2 mejor no
    const w = []; let l = 0; const e = f.ev[0], up = (v, t) => { l = Math.max(l, v); w.push(t); }; if (e && e.h <= 3) up(e.h <= .5 ? 2 : 1, `${e.n} ${e.h <= 0 ? 'acaba de salir' : 'sale en ' + (e.h < 1 ? Math.max(1, Math.round(e.h * 60)) + ' min' : Math.round(e.h) + ' h')}`); if (fin(f.b24) && -dir * f.b24 >= 3) up(-dir * f.b24 >= 6 ? 2 : 1, `Bitcoin lleva ${sg(f.b24)} en 24 h, en contra`); else if (fin(f.b4) && -dir * f.b4 >= 2) up(1, `Bitcoin se movió ${sg(f.b4)} en 4 h, en contra`); return {l, w}; }
  const OPT = ['A favor', 'Con cuidado', 'Mejor no'];
  function opParse(t) { const m = String(t || '').match(/\{[\s\S]*\}/); if (!m) return null; try { const o = JSON.parse(m[0]), v = String(o.veredicto || '').toLowerCase(), l = /mejor no|^no/.test(v) ? 2 : /cuidado/.test(v) ? 1 : /favor/.test(v) ? 0 : -1, c = (x, n) => String(x || '').replace(/[*#`_<>]/g, '').trim().slice(0, n); return l < 0 || !o.razon ? null : {l, r: c(o.razon, 300), n: c(o.noticias, 200)}; } catch { return null; } }
  const opFinal = (R, A) => ({l: Math.max(R.l, A ? A.l : R.l), t: OPT[Math.max(R.l, A ? A.l : R.l)], r: A ? A.r : '', n: A ? A.n : '', w: R.w, ia: !!A});
  /* Qué falta para entrar. Son las MISMAS condiciones de plan(), una por una; aquí no se inventa ninguna regla.
     Gatillo: que una vela cierre pasando la zona, o que retome a favor tras un retroceso. */
  function setup(d, o) {
    if (d.fuera) return null;
    if (d.est && plan(d, o).k !== 'entrar' && !(o && o.tf === '1h' && d.velas <= 2)) return null; const ctx = (d.mayor || 0) + (d.btc || 0), oth = o && o.other, h1 = !!o && o.tf === '1h', ctxOk = x => x * ctx >= d.minCtx, dir = d.est || d.reg || (ctxOk(1) !== ctxOk(-1) ? (ctxOk(1) ? 1 : -1) : d.pU >= d.pD ? 1 : -1), p = dir > 0 ? d.pU : d.pD, a = oth ? agree(dir, oth) : 0, lv = dir > 0 ? d.R1 : d.S1, w = dir > 0 ? 'alcista' : 'bajista';
    const L = [{k: 'ia', ok: !!d.est || (d.reg === dir && p >= d.conf), t: `La IA ve tendencia ${w}`, v: pc(p)}, {k: 'ctx', ok: !!d.est || ctxOk(dir), t: 'Temporalidad mayor y Bitcoin apoyan'}]; if (h1) L.push({k: '4h', ok: a >= 0, t: oth ? '4h no va al revés' : '4h: revisando'}); L.push({k: 'gat', ok: !!d.est, t: d.est ? 'Ya dio el gatillo' : fin(lv) ? `Cierre ${dir > 0 ? 'arriba' : 'abajo'} de ${px(lv)}, o que retome tras un retroceso` : 'Que retome tras un retroceso'});
    const n = L.filter(x => x.ok).length, e = d.est ? d.ent : lv, st = d.est ? d.stp : fin(lv) ? lv - dir * (d.stopK || 4) * d.atr : NaN, r = Math.abs(e - st), far = v => fin(v) ? (v / d.cierre - 1) * 100 : NaN;
    return {dir, L, n, of: L.length, lista: !d.est && n === L.length - 1 && !L[L.length - 1].ok, cerca: fin(lv) && Math.abs(lv - d.cierre) <= 1.5 * d.atr, lv, up: d.R1, dn: d.S1, fu: far(d.R1), fd: far(d.S1), e, st, r1: e + dir * r, r2: e + dir * 2 * r, usa: r > 0 ? 100 / (r / e * 100) : NaN};
  }
  const TN = T => !T ? '' : T.k === 'rango' ? 'Rango' : T.k === 'tendencia' ? 'Tendencia ' + (T.dir > 0 ? 'alcista' : 'bajista') : T.k === 'pausa' ? 'Pausa en tendencia ' + (T.dir > 0 ? 'alcista' : 'bajista') : 'Sin dirección clara';
  const join = l => l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' y ' + l[l.length - 1];
  /* La explicación en palabras de lo que se ve en el gráfico. Devuelve párrafos de trozos [texto, color] (r = resistencia, s = soporte, a = stop, g = rango) */
  function story(d, cs, T, tf, no = {}) { // no: {canal, rango} si están apagados en el gráfico, para no nombrar algo que no se ve
    const P = [], ok = fin(d.R1) && fin(d.S1) && fin(d.pa); if (ok) { const up = d.pa >= .5, p = up ? d.pa : 1 - d.pa, A = up ? d.R1 : d.S1, B = up ? d.S1 : d.R1, ra = reasons(A, up ? -1 : 1, up ? d.gR : d.gS, cs, d.atr).slice(0, 3), rb = reasons(B, up ? 1 : -1, up ? d.gS : d.gR, cs, d.atr).slice(0, 2), par = Math.abs(d.pa - .5) < .06;
      P.push([[par ? 'Está casi parejo: calculo ' : 'Calculo ', ''], [`${pc(p)} de que ${up ? 'suba' : 'baje'} primero a `, 'n'], [px(A), up ? 'r' : 's'], [`, la zona ${up ? 'roja de arriba' : 'azul de abajo'}, ${par ? 'aunque los dos lados le quedan a distancia parecida' : 'porque le queda más cerca que el otro lado'}. `, ''], [ra.length ? `La marqué como ${up ? 'resistencia' : 'soporte'} porque ${join(ra.map(x => x.t))}, así que ahí puede frenarse${up ? '' : ' la caída'}.` : `Es la ${up ? 'resistencia' : 'zona de soporte'} más cercana que encontré.`, '']]);
      P.push([['Si se va al otro lado, lo que ', ''], [`${up ? 'lo detendría está en' : 'le estorba arriba está en'} ${px(B)}`, up ? 's' : 'r'], [`, la zona ${up ? 'azul' : 'roja'}${rb.length ? ': ' + join(rb.map(x => x.t)) : ''}.`, '']]); }
    if (d.est && fin(d.stp)) P.push([['La ', ''], [`línea amarilla escalonada, ahora en ${px(d.stp)}, es el stop`, 'a'], [`. Sigue al precio a distancia y ya no regresa: si la toca, la idea ${d.est > 0 ? 'de subir' : 'de bajar'} dejó de servir.`, '']]);
    if (T && T.k === 'rango') { P.push([...(no.rango ? [['El precio está en un ', ''], ['rango', 'g']] : [['La ', ''], ['niebla clara', 'g'], [' es el rango', '']]), [`: el precio giró ${T.nT} veces en el techo y ${T.nB} en el piso${T.fake.length ? `, y ${T.fake.length === 1 ? 'una salida falló' : T.fake.length + ' salidas fallaron'}` : ''}.`, '']]); if (T.inner) P.push([['El ', ''], ['brillo de adentro', 'g'], [` marca dónde se está apretando: las últimas ${T.inner.n} velas van entre ${px(T.inner.bot)} y ${px(T.inner.top)}.`, '']]); }
    else if (T && T.k === 'pausa') P.push([['El precio hace una ', ''], [`pausa dentro de una tendencia ${T.dir > 0 ? 'alcista' : 'bajista'}`, T.dir > 0 ? 's' : 'r'], [`: devolvió ${pc(T.back)} del último movimiento. Todavía no es un rango.`, '']]);
    else if (T && T.k === 'mixto') P.push([['Ahora ', ''], ['no hay rango ni tendencia clara', 'g'], [' en las velas.', '']]);
    else if (T) P.push([...(no.canal ? [['En las velas hay una ', '']] : [['El ', ''], ['canal claro', 'g'], [' marca la ', '']]), [`tendencia ${T.dir > 0 ? 'alcista' : 'bajista'}`, T.dir > 0 ? 's' : 'r'], [` que lleva ${T.n} velas.`, '']]);
    else if (d.reg === 0) P.push([['El ', ''], ['recuadro gris', 'g'], [` aparece porque la IA ve rango con ${pc(d.pR)} de seguridad: el precio va y viene sin dirección.`, '']]);
    else P.push([...(no.canal ? [['En las velas hay una ', '']] : [['El ', ''], ['canal claro', 'g'], [' marca la ', '']]), [`tendencia ${d.reg > 0 ? 'alcista' : 'bajista'}`, d.reg > 0 ? 's' : 'r'], [` que la IA ve con ${pc(d.reg > 0 ? d.pU : d.pD)} de seguridad.`, '']]);
    return P;
  }
  const plain = P => P.map(x => x.map(y => y[0]).join('')).join(' ');
  /* Desde la entrada de tendencia: SL inicial, ATR de entonces y hasta dónde llegó el precio */
  function since(d, cs, r) { const i = entryAt(d); if (i < 0 || !cs[i]) return null; let lo = NaN, hi = NaN; for (let j = i + 1; j < cs.length; j++) { lo = fin(lo) ? Math.min(lo, cs[j].l) : cs[j].l; hi = fin(hi) ? Math.max(hi, cs[j].h) : cs[j].h; } return {s0: r(d.stop && d.stop[i] != null ? d.stop[i] : d.stp), at: r(atrAt(cs, i)), lo: r(lo), hi: r(hi)}; }
  /* Fila del radar (lo que se guarda en el servidor y se enseña en la lista) */
  function row(sym, tf, d, other, t, T, cs) { const P = view(plan(d, {tf, other}), d, T), Q = setup(d, {tf, other}), r = v => fin(v) ? +(+v).toPrecision(7) : null, q = v => Math.round(v * 1000) / 1000; return {s: sym, tf, t, k: P.k, d: P.dir, a: P.a || 0, ti: P.t, m: P.m || (P.k === 'entrar' ? 'stop ' + px(d.stp) : ''), c: r(d.cierre), R1: r(d.R1), S1: r(d.S1), pa: fin(d.pa) ? q(d.pa) : null, pU: q(d.pU), pR: q(d.pR), pD: q(d.pD), reg: d.reg, ent: d.est ? r(d.ent) : null, stp: d.est ? r(d.stp) : null, v: d.velas, x: cs ? since(d, cs, r) : null, q: Q ? [Q.n, Q.of, Q.dir] : null, casi: P.k === 'preparar' && Q && Q.lista && Q.cerca ? Q.dir : 0, T: T ? {k: T.k, d: T.dir, n: T.n, a: r(T.top), b: r(T.bot), ev: T.ev ? {e: T.ev.e, d: T.ev.dir, lv: r(T.ev.lv)} : null} : null}; }
  const ORD = {entrar: 0, preparar: 1, seguir: 2, esperar: 3};
  /* Señales vigentes primero, de la más nueva a la más vieja; luego las que se preparan y al final las que no tienen nada */
  const sortRows = l => l.slice().sort((x, y) => !!y.st - !!x.st || (y.st || 0) - (x.st || 0) || !!x.old - !!y.old || ORD[x.k] - ORD[y.k] || (y.ap || 0) - (x.ap || 0) || (y.a || 0) - (x.a || 0) || Math.max(y.pU, y.pD) - Math.max(x.pU, x.pD) || (x.s < y.s ? -1 : 1));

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
  function news(prev, rows, tf) { const by = new Map((prev || []).map(r => [r.s + r.tf, r])), out = []; for (const r of rows) { const p = by.get(r.s + r.tf); if (r.k === 'entrar' && r.v < 1) out.push({s: r.s, tf, e: 'in', d: r.d, x: `Entrar ${r.d > 0 ? 'long' : 'short'} en ${px(r.c)}, stop ${px(r.stp)}${r.a > 0 && tf === '1h' ? ', 4h coincide' : ''}`}); else if (p && p.t < r.t && p.stp != null && r.stp == null) out.push({s: r.s, tf, e: 'out', d: p.d, x: `Salir del ${(p.ent < p.stp) ? 'short' : 'long'} (entró en ${px(p.ent)}, va en ${px(r.c)})`}); else if (r.casi && p && p.t < r.t && !p.casi && p.k !== 'preparar') out.push({s: r.s, tf, e: 'pr', d: r.casi, x: `Casi lista para ${r.casi > 0 ? 'long' : 'short'}: solo falta que cierre ${r.casi > 0 ? 'arriba' : 'abajo'} de ${px(r.casi > 0 ? r.R1 : r.S1)} o que retome tras un retroceso`});
      else if (r.T) { const v = r.T.ev; if (v) out.push({s: r.s, tf, e: 'rg', d: v.d, x: v.e === 'sale' ? `Salió del rango hacia ${v.d > 0 ? 'arriba' : 'abajo'}, confirmado con 2 cierres ${v.d > 0 ? 'sobre' : 'bajo'} ${px(v.lv)}` : `La salida hacia ${v.d > 0 ? 'arriba' : 'abajo'} falló: regresó al rango`}); }
      else if (p && p.t < r.t && p.reg === 0 && r.reg !== 0) out.push({s: r.s, tf, e: 'rg', d: r.reg, x: `Salió del rango hacia ${r.reg > 0 ? 'arriba' : 'abajo'}`}); } return out; }
  return {EST, estela, reversion, territory, view, setup, master, headline, canEnter, slim, withPlan, LVD, VIG, lvOf, levels, ownTrend, ownRow, ownPlan, vence, entryAt, LEC, PL, STY, opFacts, opRule, opParse, opFinal, dur, TN, MS, COST, px, pc, sg, base, read, agree, plan, reasons, story, plain, row, sortRows, lastSlot, openTrade, follow, score, news};
});
