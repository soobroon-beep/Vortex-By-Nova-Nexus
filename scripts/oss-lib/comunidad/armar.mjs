// VORTEX · escribe los indicadores Pine de la sección «Comunidad»: oss/com-*.txt, free-ind-com.js y sus créditos.
// Uso: node scripts/oss-lib/comunidad/armar.mjs CARPETA   (CARPETA/sel.json lo hacen reunir.py → probar.mjs → elegir.py; ver LEEME.md)
import fs from 'node:fs'; import path from 'node:path'; import {fileURLToPath} from 'node:url'; import {TEMA, ART, COL, clean} from '../catalog.mjs';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..'), list = JSON.parse(fs.readFileSync(path.join(process.argv[2], 'sel.json'), 'utf8'));
const TIPO = {trend: 'Tendencia', osc: 'Oscilador', volume: 'Volumen', volat: 'Volatilidad y canales', struct: 'Estructura y niveles'}, cats = Object.keys(COL);
for (const f of fs.readdirSync(path.join(ROOT, 'oss'))) if (/^com-.*\.txt$/.test(f)) fs.unlinkSync(path.join(ROOT, 'oss', f));
const AU = {'Viprasol-Tech': 'Viprasol', 'FxCloudTrader - Harry Gui': 'FxCloudTrader', '] [LouisLetcher]': 'LouisLetcher', 'Auto Trend Lines + Signals + Supertrend': '', 'Liquidity-Pulse Contributors': 'midngtpickle'};
const ids = new Set(), names = new Set(), rows = [], cred = [], slug = t => clean(t).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ı/g, 'i').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 44).replace(/-$/, '');
for (const x of list.sort((a, b) => a.title.localeCompare(b.title, 'es'))) {
  const r = x.r, by = (x.author in AU ? AU[x.author] || x.repo.split('/')[0] : x.author).replace(/\s*\(github\.com.*$/, ''); let name = clean(x.title), id = 'com-' + (slug(name) || 'ind');
  if (ids.has(id)) id = (id + '-' + slug(by)).slice(0, 64); for (let k = 2, b = id; ids.has(id); k++) id = b + '-' + k; ids.add(id);
  if (names.has(name.toLowerCase())) name += ` (${by})`; for (let k = 2, b = name; names.has(name.toLowerCase()); k++) name = b + ' ' + k; names.add(name.toLowerCase());
  const dir = path.dirname(x.path), txt = name + ' ' + dir.replace(/[_/]/g, ' '), T = [], kw = []; for (const [re, t] of TEMA) { if (re.test(txt)) T.push(t); else if (re.test(x.code.slice(0, 2500))) kw.push(t); }
  const over = r.overlay, est = /order blocks|FVG|liquid|estructura|oferta|soportes|Fibonacci|pivotes|zigzag|líneas de|patrones|sesiones|niveles|rupturas/;
  let cat = /volum|\bcvd\b|delta|money flow/i.test(txt) ? 'volume' : !over ? (/volatil|\batr\b/i.test(txt) ? 'volat' : 'osc') : /volatil|channel|band|envelope|\batr\b|keltner|bollinger/i.test(txt) ? 'volat' : T.some(t => est.test(t)) || r.bx || /candle|engulf|doji|hammer|structure|smart money|killzone|session/i.test(name) ? 'struct' : 'trend';
  if (T.includes('perfil de volumen')) cat = 'volume';
  const dr = []; if (r.la || r.sh) dr.push('señales'); if (r.bx) dr.push('zonas'); if (r.li) dr.push('niveles'); if (r.tb) dr.push('tabla'); if (r.bc) dr.push('color de velas');
  const tema = T.slice(0, 2).join(' y '), desc = TIPO[cat] + (tema && tema.toLowerCase() !== TIPO[cat].toLowerCase() ? ': ' + tema : '') + (dr.length ? ' · dibuja ' + dr.slice(0, 3).join(', ') : '');
  const art = (ART.find(([re]) => re.test(T.join(' '))) || [])[1] || {trend: 'ema20', osc: 'rsi', volume: 'volume', volat: 'bollinger', struct: 'patterns'}[cat], url = `${x.repo}/blob/HEAD/${x.path.split('/').map(encodeURIComponent).join('/')}`;
  const own = x.src === 'header' ? '' : `// ${name} · autor: ${by} · licencia ${x.L} · fuente: https://github.com/${url}\n${x.L === 'MIT' ? `// Copyright (c) ${by}. Licencia MIT: texto completo en oss-creditos.txt\n` : ''}`; // el código queda como lo publicó su autor; solo se añade este aviso si no traía uno
  fs.writeFileSync(path.join(ROOT, 'oss', id + '.txt'), own + x.code.replace(/\s+$/, '') + '\n');
  rows.push([id.slice(4), cats.indexOf(cat), name, desc, art, [...new Set([...T, ...kw])].slice(0, 6).join(' ') + (r.short && r.short !== name ? ' ' + clean(r.short) : ''), by, x.L, url]); cred.push(`${name}\n  Autor: ${by}\n  Licencia: ${x.L}\n  Origen: https://github.com/${url}\n`);
}
fs.writeFileSync(path.join(ROOT, 'free-ind-com.js'), `/* Indicadores Pine de la sección «Comunidad» (archivo generado por scripts/oss-lib/comunidad/armar.mjs: no editar a mano).
   Cada uno es de su autor y conserva su código y su licencia abierta; se descarga al activarlo (oss/com-<id>.txt). Créditos completos en oss-creditos.txt.
   Fila: [id, categoría, nombre, descripción, dibujo, palabras para buscar, autor, licencia, origen en GitHub] */
(function (root) {
  'use strict';
  const C = ${JSON.stringify(cats)}, COL = ${JSON.stringify(Object.values(COL))};
  root.CCTFree = (root.CCTFree || []).concat([
${rows.map(r => JSON.stringify(r)).join(',\n')}
  ].map(r => ({id: 'com-' + r[0], cat: C[r[1]], col: COL[r[1]], name: r[2], desc: r[3], art: r[4], kw: r[5], lazy: true, oss: {author: r[6], license: r[7], url: 'https://github.com/' + r[8]}})));
})(typeof self !== 'undefined' ? self : this);
`);
const cf = path.join(ROOT, 'oss-creditos.txt'), M = '\n════════ COMUNIDAD: INDICADORES PINE ════════\n', LIBM = '\n════════ LIBRERÍA lightweight-charts-indicators ════════\n';
let old = fs.readFileSync(cf, 'utf8'); const a = old.indexOf(M), b = old.indexOf(LIBM); if (a >= 0) old = old.slice(0, a) + old.slice(b); const p = old.indexOf(LIBM);
fs.writeFileSync(cf, old.slice(0, p).replace(/\s+$/, '\n') + M + `Publicados por sus autores en GitHub o TradingView con licencia abierta. VORTEX no cambió sus cálculos; el código de cada uno está en la carpeta oss/ del sitio.
Apache-2.0: https://www.apache.org/licenses/LICENSE-2.0 · CC BY 4.0: https://creativecommons.org/licenses/by/4.0/

Licencia MIT (vale para cada indicador marcado MIT, con el copyright de su autor):
Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:
The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.
THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

` + cred.join('\n') + old.slice(p));
const n = {}; for (const r of rows) n[cats[r[1]]] = (n[cats[r[1]]] || 0) + 1; console.log('comunidad (Pine):', rows.length, n, 'autores', new Set(rows.map(r => r[6])).size);
