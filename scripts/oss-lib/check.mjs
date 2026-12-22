// Prueba cada indicador compilado (oss/lib/i) con el adaptador real en varios gráficos y escribe ok.json (aprobados) y, en pantalla, los descartados con su motivo.
import fs from 'node:fs'; import path from 'node:path'; import {fileURLToPath} from 'node:url'; import * as R from '../../oss/lib/run.js';
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = path.resolve(HERE, '../../oss/lib/i'), now = Date.UTC(2026, 10, 20, 12);
export function candles(n, ms, p0, seed = 7, vol = .006) { // caminata con tendencias, rangos, rupturas y volumen realista por hora
  let s = seed; const rnd = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296, out = []; let p = p0, d = 0; const dec = p0 > 1000 ? 2 : p0 > 1 ? 4 : 7, f = x => +x.toFixed(dec), t0 = Math.floor((now - n * ms) / ms) * ms + ms; let o = f(p);
  for (let i = 0; i < n; i++) { if (i % 43 === 0) d = (rnd() - .5) * vol * .55; const k = vol * (rnd() < .04 ? 2.6 : .55 + rnd()), c = p * (1 + d + (rnd() - .5) * k); const hi = Math.max(o, c) * (1 + rnd() * k * .35), lo = Math.min(o, c) * (1 - rnd() * k * .35), h = new Date(t0 + i * ms).getUTCHours(); out.push({t: t0 + i * ms, o: f(o), h: f(hi), l: f(lo), c: f(c), v: +(900 * (.5 + rnd()) * (1 + Math.abs(c - o) / o / vol * 2) * (h > 12 && h < 21 ? 1.7 : 1)).toFixed(3)}); p = c; o = f(c); }
  return out;
}
export const count = (r, lo) => { // cuánto dibuja en las últimas velas
  let k = 0; const n = r.stats.bars; for (const p of r.plots) if (!p.hidden && p.cc !== -1) for (let i = lo; i < p.values.length; i++) if (p.values[i] !== null && (!p.ci || p.ci[i] >= 0)) k++;
  for (const a of [r.shapes, r.bgcolors, r.barcolors]) for (const s of a) for (const q of s.pts) if (q[0] >= lo) k++;
  for (const c of r.candles) for (let i = lo; i < n; i++) if (c.c[i] !== null) k++;
  return k + r.labels.length + r.lines.length + r.boxes.length + r.polylines.length + r.tables.filter(t => t.cells.some(c => c.text)).length + r.linefills.length;
};
// ¿el autor lo puso sobre el precio pero sus líneas viven en otra escala (0–100, ±1…)? entonces va en su propio panel: sobre el precio no se vería
export const fuera = (r, cs) => { if (!r.meta.overlay) return false; const a = cs.slice(-250), lo = Math.min(...a.map(c => c.l)) / 3, hi = Math.max(...a.map(c => c.h)) * 3, vis = r.plots.filter(p => !p.hidden && p.cc !== -1 && p.values.slice(-250).some(v => v !== null)); if (!vis.length || r.candles.length || r.boxes.length || r.lines.length || r.labels.length || r.polylines.length) return false;
  return vis.every(p => { const v = p.values.slice(-250).filter(x => x !== null).sort((x, y) => x - y), m = v[v.length >> 1]; return m < lo || m > hi; }); };
export const bad = r => { const B = []; const n = r.stats.bars, P = r.palette.length, okc = c => c === null || c === undefined || c === -1 || (Number.isInteger(c) && c >= 0 && c < P);
  for (const p of r.plots) { if (p.values.some(v => v !== null && !Number.isFinite(v))) B.push('valor'); if (p.ci ? p.ci.some(c => !okc(c)) : !okc(p.cc)) B.push('color'); if (p.values.length > n + 500) B.push('largo'); }
  for (const f of r.fills) for (const q of [f.a, f.b]) if (!(q.kind === 'plot' ? r.plots[q.id] : r.hlines[q.id])) B.push('relleno'); for (const s of r.shapes) for (const q of s.pts) if (!Number.isFinite(q[0])) B.push('forma'); return [...new Set(B)]; };
export const SETS = [['1h', candles(1200, 36e5, 64000)], ['15m', candles(1500, 9e5, 3.21, 99, .004)], ['4h', candles(1000, 144e5, .000412, 31, .013)], ['1d', candles(1000, 864e5, 172, 5, .03)]];
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const VELAS = new Set(JSON.parse(fs.readFileSync(path.join(HERE, 'velas.json'), 'utf8'))), LARGO = candles(20000, 36e5, 64000, 77);
  const ok = {}, out = {}; let slow = [];
  for (const f of fs.readdirSync(DIR).sort()) { const id = f.slice(0, -3); let why = '', best = 0, ms = 0, fu = 0, nf = 0, tfs = [], keep = null;
    for (const [tf, cs] of SETS) { const r = await R.run('//@vlib ' + id, cs, {interval: tf, symbol: 'BTCUSDT', now}); if (!r.ok && /temporalidad de este/.test(r.error.msg)) continue; if (!r.ok) { why = tf + ': ' + r.error.msg; break; } const b = bad(r); if (b.length) { why = tf + ': ' + b.join(','); break; } const k = count(r, cs.length - 250); if (tf !== '15m') { nf++; if (fuera(r, cs)) fu++; } ms = Math.max(ms, r.stats.ms / cs.length); if (k) tfs.push(tf); if (k >= best) { best = k; keep = r; } }
    if (VELAS.has(id) && (!why || !best)) { const r = await R.run('//@vlib ' + id, LARGO, {interval: '1h', symbol: 'BTCUSDT', now}); if (r.ok && count(r, 0)) { best = 1; why = ''; tfs = ['1h']; keep = r; } } // los patrones de velas son raros: se buscan en una historia larga
    if (!why && !best) why = 'no dibuja nada'; if (!why && !tfs.includes('1h') && !tfs.includes('4h')) why = 'solo dibuja en ' + tfs.join(','); if (!why && ms > 1.5) why = 'muy lento: ' + ms.toFixed(2) + ' ms por vela';
    if (why) out[id] = why; else { const r = keep; if (ms > .5) slow.push([id, ms.toFixed(2)]); ok[id] = {pl: r.plots.filter(p => !p.hidden && p.cc !== -1).length, sh: r.shapes.some(s => s.kind !== 'char' || s.pts.length), fi: r.fills.length > 0, bg: r.bgcolors.length > 0, bc: r.barcolors.length > 0, la: r.labels.length > 0, li: r.lines.length > 0, bx: r.boxes.length + r.polylines.length > 0, tb: r.tables.length > 0, cd: r.candles.length > 0, al: r.alerts.length > 0, ...(nf && fu === nf ? {pane: true} : {})}; }
  }
  fs.writeFileSync(path.join(HERE, 'ok.json'), JSON.stringify(ok)); console.log('aprobados', Object.keys(ok).length, '· descartados', Object.keys(out).length); for (const [k, v] of Object.entries(out)) console.log(' ', k, '→', v); console.log('a su propio panel:', Object.keys(ok).filter(k => ok[k].pane).join(', ')); console.log('lentos', JSON.stringify(slow));
}
