// VORTEX · Atlas en el servidor: correr el indicador privado (se lee de Firestore, nunca del repo) y guardar resultados. Pruebas en tests/atlas-server.test.js.
'use strict';
const zlib = require('zlib'), Pine = require('../pine.js'), A = require('../atlas-core.js');
const gz = o => 'gz1:' + zlib.gzipSync(Buffer.from(JSON.stringify(o), 'utf8')).toString('base64'), unz = s => typeof s !== 'string' ? null : JSON.parse(s.startsWith('gz1:') ? zlib.gunzipSync(Buffer.from(s.slice(4), 'base64')).toString('utf8') : s);
/* Corre el indicador con las velas de otras monedas/temporalidades que pida */
async function run(code, sym, tf, cs, getK, opts) {
  const o = Object.assign({interval: tf, symbol: sym, inputs: {}, timeLimitMs: 6e5, alertCap: 1e6}, opts); let r = Pine.run(code, cs, o);
  if (r && r.ok && r.needs && r.needs.length) { const sec = {}; for (const n of r.needs.slice(0, 40)) sec[n.symbol + '|' + n.interval] = await getK(n.symbol, n.interval); r = Pine.run(code, cs, Object.assign({}, o, {sec})); }
  return r;
}
async function compute(code, sym, tf, cs, getK, opts) {
  const r = await run(code, sym, tf, cs, getK, opts); if (!r || !r.ok || !r.tables || !r.tables.length) throw new Error((r && r.error && r.error.msg) || 'sin resultado'); return Object.assign({}, A.read(r), {raw: r});
}
/* Zonas del plan A+ (fórmula privada «nova-plan») sobre velas de 4h, con la lectura de la IA de Atlas: lo mismo que arma la app en CCT_atlasHost.plan */
async function zones(codeP, sym, cs, d, getK) {
  const r = await run(codeP, sym, '4h', cs, getK), z = {t: cs.map(c => c.t), up: d.up, dn: d.dn}; if (!r || !r.ok) throw new Error((r && r.error && r.error.msg) || 'sin zonas'); for (const p of r.plots) z[p.title] = p.values;
  const n = z.t.length, k = Math.max(0, n - 300), o = {}; for (const q in z) o[q] = Array.from(z[q]).slice(k); return o; // 1000 velas de 1h caben en 250 de 4h
}
/* Señales por vela en un texto corto: (dirección de la entrada + 1) + 3 × (1 la IA ve alza, 2 la IA ve baja) */
const enc = (a, u, d) => String((a || 0) + 1 + 3 * (u > .5 ? 1 : d > .5 ? 2 : 0));
/* oth(tCierre) → lo que decía 4h en ese momento (solo se usa en 1h: ahí las entradas contra 4h no se toman) */
function codes(d, cs, tf, oth) { let s = ''; for (let i = 0; i < cs.length; i++) { let a = d.abre[i] || 0; if (a && tf === '1h' && oth) { const o = oth(cs[i].t + A.MS['1h']); if (o && A.agree(a, o) < 0) a = 0; } s += enc(a, d.up[i], d.dn[i]); } return s; }
const decode = (t0, ms, s) => { const m = new Map(); for (let i = 0; i < s.length; i++) { const v = +s[i]; m.set(t0 + i * ms, {a: v % 3 - 1, u: v >= 3 && v < 6, d: v >= 6}); } return m; };
/* Historial de las señales en esas velas, en veces lo arriesgado y con comisiones */
function history(d, cs, tf, code) { const out = []; let p = null; for (let i = 0; i < cs.length; i++) { if (p && d.cierra[i] != null) { out.push({t: cs[p.i].t, r: (d.cierra[i] / 100 * p.e - A.COST * p.e) / p.R}); p = null; } const a = +code[i] % 3 - 1; if (a && d.abre[i] && d.stop[i] != null) p = {i, e: cs[i].c, R: Math.abs(cs[i].c - d.stop[i]) || 1}; } return out; }
const tag = s => require('crypto').createHash('sha256').update(s).digest('hex').slice(0, 16);
module.exports = {tag, gz, unz, compute, zones, codes, decode, history, enc};
