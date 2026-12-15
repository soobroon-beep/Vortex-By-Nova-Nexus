/* VORTEX · indicadores de la librería abierta «lightweight-charts-indicators» (ver oss-creditos.txt).
   Cada indicador es un módulo aparte (oss/lib/i/<id>.js) que solo se descarga al activarlo. Este archivo lo ejecuta y convierte su
   resultado al MISMO formato que produce pine.js, así la leyenda, los ajustes, los paneles y el dibujo funcionan igual que con un script de Pine.
   El «código» de estos indicadores es una sola línea: //@vlib <id>. Corre en el Worker de pine.js (import dinámico), en línea y en Node. */
const TF = {'1m': '1', '3m': '3', '5m': '5', '15m': '15', '30m': '30', '1h': '60', '2h': '120', '4h': '240', '6h': '360', '8h': '480', '12h': '720', '1d': '1D', '3d': '3D', '1w': '1W', '1M': '1M'};
const SOURCES = ['open', 'high', 'low', 'close', 'hl2', 'hlc3', 'ohlc4', 'hlcc4'];
const DEF = '#2962FF', isn = v => v === null || v === undefined || v !== v, num = v => (typeof v === 'number' && Number.isFinite(v)) ? v : null;
const mods = new Map();
export const idOf = code => { const m = /^\/\/@vlib\s+([a-z0-9-]+)/.exec(String(code || '')); return m ? m[1] : null; };
export function load(id) { let p = mods.get(id); if (!p) { p = import('./i/' + id + '.js').catch(e => { mods.delete(id); throw e; }); mods.set(id, p); } return p; }

const NAMED = {white: '#ffffff', black: '#000000', red: '#ff0000', green: '#008000', lime: '#00ff00', blue: '#0000ff', yellow: '#ffff00', orange: '#ffa500', gray: '#808080', grey: '#808080', purple: '#800080', aqua: '#00ffff', teal: '#008080', silver: '#c0c0c0', maroon: '#800000', navy: '#000080', olive: '#808000', fuchsia: '#ff00ff'};
export function rgba(c) { // texto de color → [r, g, b, a] · null = sin color (na)
  if (c === null || c === undefined) return null; let s = String(c).trim().toLowerCase(); if (!s || s === 'transparent' || s === 'na') return null; if (NAMED[s]) s = NAMED[s];
  if (s[0] === '#') { let h = s.slice(1); if (h.length === 3 || h.length === 4) h = [...h].map(x => x + x).join(''); if (!/^([0-9a-f]{6}|[0-9a-f]{8})$/.test(h)) return null; const d = i => parseInt(h.slice(i, i + 2), 16); return [d(0), d(2), d(4), h.length === 8 ? d(6) / 255 : 1]; }
  const m = /^rgba?\(([^)]*)\)$/.exec(s); if (!m) return null; const p = m[1].split(/[\s,/]+/).filter(Boolean).map(x => x.endsWith('%') ? parseFloat(x) / 100 : parseFloat(x));
  return p.length < 3 || p.some(x => x !== x) ? null : [Math.round(p[0]), Math.round(p[1]), Math.round(p[2]), p.length > 3 ? Math.min(1, Math.max(0, p[3])) : 1];
}
const hex = c => { const v = rgba(c); if (!v) return '#2962ff00'; const h = x => Math.round(x).toString(16).padStart(2, '0'); return '#' + h(v[0]) + h(v[1]) + h(v[2]) + (v[3] < 1 ? h(v[3] * 255) : ''); };

/* Entradas: se guardan por el id del parámetro; un valor guardado que no sirve vuelve al de fábrica */
function readInputs(cfg, given) {
  const vals = {}, list = [];
  (cfg || []).forEach((q, order) => {
    const enm = q.type === 'enum', lab = k => (q.optionsTitles && q.optionsTitles[k]) || k;
    let type = q.type === 'enum' || q.type === 'text_area' ? 'string' : q.type === 'price' ? 'float' : q.type, v = q.defval; const g = given ? given[q.id] : undefined;
    const opts = type === 'source' ? (q.options && q.options.length ? q.options : SOURCES) : q.options && q.options.length ? q.options : null;
    if (g !== undefined && g !== null) {
      if (type === 'int' || type === 'float' || type === 'time') { const x = type === 'int' ? Math.round(+g) : +g; if (Number.isFinite(x)) v = Math.max(q.min != null ? q.min : -Infinity, Math.min(q.max != null ? q.max : Infinity, x)); }
      else if (type === 'bool') v = g === true || g === 'true';
      else if (type === 'color') v = /^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(g) ? g : v;
      else if (enm) { const k = opts.find(o => o === g || lab(o) === g); if (k !== undefined) v = k; }
      else if (!opts || opts.some(o => String(o) === String(g))) v = g;
    }
    vals[q.id] = v; const enc = x => type === 'color' ? hex(x) : enm ? lab(x) : x;
    const r = {key: q.id, title: q.title || '', type, def: enc(q.defval), value: enc(v), order};
    for (const k of ['min', 'max', 'step', 'group', 'tooltip', 'inline']) if (q[k] != null && q[k] !== '') r[k] = q[k];
    if (opts) r.options = enm ? opts.map(lab) : opts.slice(); list.push(r);
  });
  return {vals, list};
}

/* Resultado de la librería → resultado de VORTEX. M = descripción del indicador (salidas, niveles, rellenos…) */
export function convert(M, r, candles, inputs, vals) {
  const n = candles.length, T = candles.map(c => Math.floor(c.t / 1000)), last = T[n - 1]; let gap = Infinity; for (let i = Math.max(1, n - 60); i < n; i++) if (T[i] > T[i - 1]) gap = Math.min(gap, T[i] - T[i - 1]); if (!Number.isFinite(gap)) gap = 3600;
  const at = new Map(); for (let i = 0; i < n; i++) at.set(T[i], i);
  const X = t => { if (isn(t)) return null; const q = at.get(t); if (q !== undefined) return q; if (t > last) return n - 1 + Math.round((t - last) / gap); if (t < T[0]) return Math.round((t - T[0]) / gap); let a = 0, b = n - 1; while (a < b) { const m = (a + b + 1) >> 1; if (T[m] <= t) a = m; else b = m - 1; } return a; };
  const palette = [], pm = new Map(), raw = new Map();
  const P = (c, k = 1) => { const ck = k === 1 ? c : c + '|' + k; let i = raw.get(ck); if (i !== undefined) return i; const v = rgba(c); if (!v || v[3] * k <= 0) i = null; else { const s = `rgba(${v[0]},${v[1]},${v[2]},${(v[3] * k).toFixed(3)})`; i = pm.get(s); if (i === undefined) { i = palette.length; palette.push(s); pm.set(s, i); } } raw.set(ck, i); return i; };
  const own = !M.overlay, skip = o => own && !!o.forceOverlay; // lo que un indicador de panel dibuja sobre el precio no cabe en la escala de su panel
  const onPane = o => o.xloc === 'pane' || o.yloc === 'pane', live = a => (a || []).filter(o => o && !skip(o) && !onPane(o));

  const plots = [], pix = new Map();
  for (const d of M.plotConfig || []) {
    const pts = r.plots && r.plots[d.id]; if (!pts) continue;
    let vis = !/^(none|data_window|status_line)$/.test(d.display || ''); if (vis && d.visible !== undefined) vis = typeof d.visible === 'boolean' ? d.visible : vals[d.visible] !== undefined ? !!vals[d.visible] : r.visibility && r.visibility[d.visible] !== undefined ? !!r.visibility[d.visible] : true;
    const values = new Array(n).fill(null), ci = new Array(n).fill(null), base = P(d.color || DEF);
    const same = pts.length === n; // casi siempre un punto por vela
    for (let k = 0; k < pts.length; k++) { const p = pts[k]; if (!p) continue; const i = same && p.time === T[k] ? k : X(p.time), v = num(p.value); if (i === null || i < 0 || v === null || i > n + 500) continue; while (values.length <= i) { values.push(null); ci.push(null); } values[i] = v; const c = p.color === undefined ? base : P(p.color); ci[i] = c === null ? -1 : c; }
    const u = new Set(); for (const c of ci) if (c !== null) u.add(c);
    const q = {id: plots.length, title: d.title || d.id, style: d.style || 'line', lw: d.lineWidth || 2, offset: 0, hidden: !vis || skip(d), histbase: d.histbase || 0, force: !!d.forceOverlay, values};
    if (d.linestyle && d.linestyle !== 'solid') q.dash = d.linestyle;
    if (u.size <= 1) q.cc = u.size ? [...u][0] : (base === null ? -1 : base); else q.ci = ci;
    pix.set(d.id, q.id); plots.push(q);
  }
  const hl = M.hlineConfig && M.hlineConfig.length ? M.hlineConfig : (r.hlines || []).map((h, i) => Object.assign({id: h.id || 'hline' + i, price: h.value}, h.options)), hix = new Map();
  const hlines = hl.map((h, i) => { hix.set(h.id, i); const ci = P(h.color || '#787B86'); return {id: i, price: num(h.price), title: h.title || '', ci, style: h.linestyle || 'dashed', lw: h.linewidth || 1, hidden: h.display === 'none' || ci === null}; });

  const ref = id => pix.has(id) ? {kind: 'plot', id: pix.get(id)} : hix.has(id) ? {kind: 'hline', id: hix.get(id)} : null, fills = [];
  const val = (q, i) => q.kind === 'hline' ? hlines[q.id].price : plots[q.id].values[i];
  const mix = (g, i, y) => { const tv = num(g.topValue && g.topValue[i]), bv = num(g.bottomValue && g.bottomValue[i]), a = rgba(g.topColor && g.topColor[i]), b = rgba(g.bottomColor && g.bottomColor[i]); if (tv === null || bv === null || tv === bv || (!a && !b)) return null; // degradado: el color que toca a media altura del relleno
    const A = a || [b[0], b[1], b[2], 0], B = b || [a[0], a[1], a[2], 0], k = Math.max(0, Math.min(1, (y - bv) / (tv - bv))), m = B.map((x, j) => x + (A[j] - x) * k); return P(`rgba(${m.slice(0, 3).map(x => Math.round(x / 8) * 8).map(x => Math.min(255, x)).join(',')},${(Math.round(m[3] * 20) / 20).toFixed(2)})`); };
  const addFill = f => {
    const a = ref(f.plot1), b = ref(f.plot2); if (!a || !b) return; if ([a, b].some(q => q.kind === 'plot' && own && plots[q.id].force)) return;
    const o = f.options || {}, k = o.transp != null ? 1 - o.transp / 100 : 1, st = o.color !== undefined ? o.color : f.color !== undefined ? f.color : f.colors || f.gradient ? null : 'rgba(41,98,255,0.1)';
    const len = Math.max(n, a.kind === 'plot' ? plots[a.id].values.length : 0, b.kind === 'plot' ? plots[b.id].values.length : 0), ci = new Array(len).fill(null);
    const src = a.kind === 'plot' ? r.plots[f.plot1] : null, off = src && src.length && src.length !== n ? X(src[0].time) || 0 : 0; // los colores por vela van en el orden de los puntos del primer plot
    if (!f.gradient && !f.colors) { const c = P(st, k); if (c !== null) fills.push({a, b, hidden: false, cc: c}); return; }
    let any = false; for (let i = 0; i < len; i++) { let c; if (f.gradient) { const u = val(a, i), w = val(b, i); c = isn(u) || isn(w) ? null : mix(f.gradient, i, (u + w) / 2); } else { const x = f.colors[i - off]; c = P(x === undefined ? st : x, k); } if (c !== null) { ci[i] = c; any = true; } }
    if (any) fills.push({a, b, hidden: false, ci});
  };
  const rf = r.fills || []; rf.forEach(addFill);
  if (!rf.some(f => hix.has(f.plot1) && hix.has(f.plot2))) for (const f of M.fillConfig || []) if (hix.has(f.plot1) && hix.has(f.plot2)) addFill(f);

  const labels0 = []; // marcadores con la forma invisible: solo queda su texto (etiqueta sin fondo)
  const shapes = [], sg = new Map(), LOC = {aboveBar: 'abovebar', belowBar: 'belowbar', top: 'top', bottom: 'bottom'}, SZ = s => typeof s === 'number' ? (s < .7 ? 'tiny' : s < 1 ? 'small' : s <= 1.2 ? 'normal' : s < 2.2 ? 'large' : 'huge') : s || 'auto', TXT = s => typeof s === 'number' ? (s <= 8 ? 'tiny' : s <= 11 ? 'small' : s <= 15 ? 'normal' : s <= 22 ? 'large' : 'huge') : s || 'normal';
  const shapeOf = (key, mk) => { let s = sg.get(key); if (!s) { s = mk(); sg.set(key, s); shapes.push(s); } return s; }, titles = new Map((M.shapeConfig || []).map(s => [s.id, s.title]));
  for (const m of r.markers || []) {
    const bar = m.position === 'aboveBar' || m.position === 'belowBar' || m.position === 'inBar'; if (own && (m.forceOverlay || bar)) continue;
    const i = X(m.time); if (i === null || i < 0) continue; const abs = !LOC[m.position], y = m.position === 'inBar' ? (candles[Math.min(i, n - 1)].h + candles[Math.min(i, n - 1)].l) / 2 : num(m.price); if (abs && y === null) continue;
    const style = String(m.shape || 'circle').toLowerCase(), size = SZ(m.size), loc = LOC[m.position] || 'absolute', col = P(m.color || DEF), tc = m.textColor !== undefined ? P(m.textColor) : /^label/.test(style) ? P('#ffffff') : col;
    const s = shapeOf([m.id || '', style, loc, size, m.char || ''].join('|'), () => ({kind: m.char ? 'char' : 'shape', title: titles.get(m.id) || m.text || style, style: m.char ? 'char' : style, ch: m.char || null, loc, size, offset: 0, pts: []}));
    if (col === null && !m.text) continue; if (col === null && !m.char) { labels0.push([i, y, m, tc, loc]); continue; }
    s.pts.push([i, abs ? y : 1, col === null ? tc : col, tc, m.text || '']);
  }
  for (const a of r.arrows || []) { if (own) break; const i = X(a.time), c = P(a.color); if (i === null || i < 0 || c === null || !num(a.value)) continue; shapeOf('arrow|' + a.id, () => ({kind: 'arrow', title: 'Flechas', offset: 0, pts: []})).pts.push([i, a.value, c]); }

  const bars = (a, own2) => { const g = new Map(); for (const b of a || []) { if (own2 && own && b.forceOverlay) continue; const i = X(b.time), c = P(b.color); if (i === null || i < 0 || c === null) continue; const k = b.id || ''; let e = g.get(k); if (!e) g.set(k, e = {pts: [], offset: 0}); e.pts.push([i, c]); } return [...g.values()]; };
  const cs = []; for (const [set, bar] of [[r.plotCandles, false], [r.plotBars, true]]) for (const [id, a] of Object.entries(set || {})) {
    if (!Array.isArray(a) || !a.length || (own && a.some(d => d.forceOverlay))) continue; const N = () => new Array(n).fill(null), k = {id: cs.length, title: ((M.plotCandleConfig || []).find(q => q.id === id) || {}).title || 'Velas', hidden: false, bar, o: N(), h: N(), l: N(), c: N(), ci: N(), wci: N(), bci: N()};
    for (const d of a) { const i = X(d.time); if (i === null || i < 0 || i >= n || [d.open, d.high, d.low, d.close].some(v => num(v) === null)) continue; const c = d.color !== undefined ? P(d.color) : P(bar ? DEF : d.close >= d.open ? '#26a69a' : '#ef5350'); if (c === null && !d.wickColor && !d.borderColor) continue;
      k.o[i] = d.open; k.h[i] = d.high; k.l[i] = d.low; k.c[i] = d.close; k.ci[i] = c === null ? P(d.borderColor || d.wickColor) : c; k.wci[i] = d.wickColor !== undefined ? P(d.wickColor) ?? k.ci[i] : k.ci[i]; k.bci[i] = d.borderColor !== undefined ? P(d.borderColor) ?? k.ci[i] : k.ci[i]; }
    cs.push(k);
  }
  const labels = [], ext = e => e || 'none', LS = s => String(s || 'solid'), dash = s => /^(dashed|dotted)$/.test(s) ? s : 'solid';
  for (const l of live(r.labels)) {
    const x = X(l.time), y = num(l.price), st = l.style || 'label_down', c = P(l.color === undefined ? DEF : l.color), tc = P(l.textColor === undefined ? '#ffffff' : l.textColor); if (x === null) continue;
    if (!/^label_|^none$|^text_outline$/.test(st)) { if (c === null || x < 0) continue; const loc = l.yloc === 'abovebar' || l.yloc === 'belowbar' ? l.yloc : 'absolute'; if (loc === 'absolute' && y === null) continue; shapeOf(['lab', st, loc, TXT(l.size)].join('|'), () => ({kind: 'shape', title: 'Marcas', style: st, ch: null, loc, size: TXT(l.size), offset: 0, pts: []})).pts.push([x, loc === 'absolute' ? y : 1, c, tc, l.text || '']); continue; }
    if (tc === null && c === null) continue; labels.push({x, y, text: String(l.text || ''), yloc: l.yloc || 'price', ci: c, style: st, tci: tc, size: TXT(l.size)});
  }
  for (const [i, y, m, tc, loc] of labels0) if (tc !== null) labels.push({x: i, y, text: m.text, yloc: loc === 'absolute' ? 'price' : loc, ci: null, style: 'none', tci: tc, size: 'small'});
  const LN = l => ({x1: X(l.time1), y1: num(l.price1), x2: X(l.time2), y2: num(l.price2), extend: ext(l.extend), ci: P(l.color === undefined ? DEF : l.color), style: dash(LS(l.style)), w: l.width === undefined ? 1 : l.width});
  const lines = live(r.lines).map(LN).filter(l => l.ci !== null && l.w > 0);
  const boxes = live(r.boxes).map(b => ({l: X(b.time1), t: num(b.price1), r: X(b.time2), b: num(b.price2), extend: ext(b.extend), bci: b.borderWidth === 0 ? null : P(b.borderColor === undefined ? DEF : b.borderColor), bw: b.borderWidth === undefined ? 1 : b.borderWidth, bstyle: dash(LS(b.borderStyle)), fci: P(b.bgColor === undefined ? DEF : b.bgColor), text: b.text || '', tci: P(b.textColor === undefined ? '#ffffff' : b.textColor), tz: typeof b.textSize === 'number' ? TXT(b.textSize) : b.textSize || 'auto', th: b.textHAlign || 'center', tv: b.textVAlign || 'center'}));
  const linefills = (r.linefills || []).filter(f => f.line1 && f.line2 && !skip(f.line1) && !onPane(f.line1)).map(f => { const a = LN(f.line1), b = LN(f.line2); return {a: [a.x1, a.y1, a.x2, a.y2], b: [b.x1, b.y1, b.x2, b.y2], ci: P(f.color)}; }).filter(f => f.ci !== null);
  const polylines = live(r.polylines).map(q => { const lci = P(q.lineColor === undefined ? DEF : q.lineColor); return {pts: q.points.map(p => [X(p.time), num(p.price)]), closed: !!q.closed, lci: lci === null ? P('rgba(0,0,0,.001)') : lci, fci: P(q.fillColor), style: dash(LS(q.lineStyle)), w: q.lineWidth === undefined ? 1 : q.lineWidth}; });
  const tables = (r.tables || []).filter(t => !skip(t)).map(t => ({pos: t.position || 'top_right', cols: t.columns || 1, rows: t.rows || 1, bci: P(t.bgColor), frame: P(t.frameColor), fw: t.frameWidth || 0, border: P(t.borderColor), bw: t.borderWidth || 0, cells: (t.cells || []).map(c => ({c: c.column, r: c.row, text: c.text === undefined ? '' : String(c.text), tci: P(c.textColor), bci: P(c.bgColor), halign: c.textHAlign || 'center', size: typeof c.textSize === 'number' ? TXT(c.textSize) : c.textSize || 'small'}))}));
  const conf = new Map((M.alertConditions || []).map(a => [a.id, a])), alerts = (r.alerts || []).map(a => { const d = conf.get(a.id) || {}; return {kind: 'cond', title: d.title || a.title || a.id, message: d.message || a.message || d.title || '', bars: (a.times || []).map(X).filter(i => i !== null && i >= 0 && i < n), msgs: {}}; });
  if (r.alertCalls && r.alertCalls.length) { const e = {kind: 'alert', title: 'alert()', message: '', bars: [], msgs: {}}; for (const a of r.alertCalls) { const i = X(a.time); if (i === null || i < 0 || i >= n) continue; if (e.bars[e.bars.length - 1] !== i) e.bars.push(i); e.msgs[i] = a.message; } alerts.push(e); }
  return {ok: true, lib: true, version: 6, meta: {kind: 'indicator', title: M.name, short: M.shortName || M.name, overlay: !!M.overlay && !M.pane}, polylines, tables, candles: cs, linefills, inputs, plots, hlines, fills, bgcolors: bars(r.bgColors, true), barcolors: bars(r.barColors), shapes: shapes.filter(s => s.pts.length), labelLog: null, strategy: null, alerts, labels, lines, boxes, palette};
}

export function context(candles, opts) { // lo que el indicador sabe del gráfico
  const n = candles.length, iv = opts.interval || '1h'; let dec = 0; for (let i = Math.max(0, n - 50); i < n; i++) for (const v of [candles[i].o, candles[i].c]) { const s = String(v); dec = Math.max(dec, /e-(\d+)/.test(s) ? +/e-(\d+)/.exec(s)[1] : (s.split('.')[1] || '').length); }
  const ms = n > 1 ? candles[n - 1].t - candles[n - 2].t : 36e5, sym = String(opts.symbol || 'BTCUSDT').replace(/[-_]/g, ''), q = /(USDT|USDC|FDUSD|USD|EUR|BTC|ETH)$/.exec(sym);
  return {timeframe: TF[iv] || (/^\d+$/.test(iv) ? iv : '60'), timezone: 'Etc/UTC', session: '24x7', tickerid: String(opts.exch || 'binance').toUpperCase() + ':' + sym, mintick: opts.mintick || +Math.pow(10, -Math.min(10, dec)).toFixed(10), symbolType: 'crypto', currency: q ? q[1] : 'USDT', basecurrency: q ? sym.slice(0, -q[1].length) : sym, timeUnit: 's', now: opts.now || Date.now(), lastBarConfirmed: candles[n - 1].t + ms <= (opts.now || Date.now()), foregroundColor: '#DBDBDB', backgroundColor: '#0F0F0F'};
}
export async function run(code, candles, opts) {
  const t0 = Date.now(), fail = msg => ({ok: false, error: {msg, line: 0}, warnings: []}); opts = opts || {}; const id = idOf(code);
  if (!id) return fail('Indicador desconocido'); if (!Array.isArray(candles) || !candles.length) return fail('No hay velas cargadas');
  let m; try { m = await load(id); } catch (e) { return fail('No se pudo descargar el indicador: revisa tu conexión'); }
  const {vals, list} = readInputs(m.M.inputConfig, opts.inputs), bars = candles.map(c => ({time: Math.floor(c.t / 1000), open: c.o, high: c.h, low: c.l, close: c.c, volume: c.v || 0}));
  let r; try { r = m.calculate(bars, vals, context(candles, opts)); }
  catch (e) { return fail(e && e.name === 'MissingSymbolDataError' ? 'Con esos ajustes el indicador necesita velas de otro símbolo o temporalidad que VORTEX no le puede dar' : /time ?frames?|intraday/i.test(e && e.message || '') ? 'Este indicador no funciona en la temporalidad de este gráfico con sus ajustes actuales: cambia de temporalidad o ajusta la temporalidad mayor en su engrane' : String(e && e.message || e).slice(0, 200)); }
  const out = convert(m.M, r, candles, list, vals); if (opts.name) out.meta.title = opts.name;
  return Object.assign(out, {warnings: [], needs: [], complete: true, stats: {bars: candles.length, ms: Date.now() - t0, steps: 0}});
}
