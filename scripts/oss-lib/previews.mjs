// Imagen chica de cada indicador de código abierto para el menú (oss/p/<id>.webp): corre el indicador sobre velas de ejemplo y lo dibuja con el motor real.
// Uso: node scripts/oss-lib/previews.mjs   (necesita playwright-core y Chrome; CHROME=/ruta si no está en /usr/bin/google-chrome)
import fs from 'node:fs'; import path from 'node:path'; import http from 'node:http'; import {fileURLToPath} from 'node:url'; import {createRequire} from 'node:module'; import {candles} from './check.mjs';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), req = createRequire(import.meta.url); const {chromium} = req(process.env.PW || 'playwright-core');
const T = {'.js': 'text/javascript', '.html': 'text/html', '.txt': 'text/plain', '.css': 'text/css'};
const srv = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]); if (u === '/x.html') { r.setHeader('content-type', 'text/html'); return r.end('<!doctype html><script src="pine.js"></script><script src="pine-draw.js"></script><script src="pine-preview.js"></script><script src="free-ind-oss.js"></script><script src="free-ind-lib.js"></script><script src="free-ind-com.js"></script>'); } const f = path.join(ROOT, u); if (!f.startsWith(ROOT) || !fs.existsSync(f)) { r.statusCode = 404; return r.end(); } r.setHeader('content-type', T[path.extname(f)] || 'application/octet-stream'); r.end(fs.readFileSync(f)); }).listen(0);
const b = await chromium.launch({executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox']}), pg = await b.newPage(); pg.on('pageerror', e => console.log('error', e.message)); await pg.goto(`http://localhost:${srv.address().port}/x.html`);
const sets = {'1h': candles(700, 36e5, 64000), '4h': candles(700, 144e5, 172, 31, .013), '15m': candles(700, 9e5, 3.21, 99, .004), largo: candles(6000, 36e5, 64000, 77)};
const only = process.argv[2] ? new Set(process.argv.slice(2)) : null, list = (await pg.evaluate(() => CCTFree.map(f => ({id: f.id, lib: f.lib || ''})))).filter(f => !only || only.has(f.id)), malas = [];
for (const f of list) {
  const u = await pg.evaluate(async ({f, sets}) => {
    let R = window.__R || (window.__R = await import('/oss/lib/run.js')), code = f.lib ? '//@vlib ' + f.lib : await (await fetch('/oss/' + f.id + '.txt')).text(), best = null;
    for (const tf of Object.keys(sets)) { if (tf === 'largo' && best) break; const cs = sets[tf], o = {interval: tf === 'largo' ? '1h' : tf, symbol: 'BTCUSDT', timeLimitMs: 20000, now: cs[cs.length - 1].t + 1000}; let r = f.lib ? await R.run(code, cs, o) : CCTPine.run(code, cs, o); if (!r.ok) continue;
      const n = cs.length, W = 44, h = new Array(n).fill(0), inc = (i, k) => { i = Math.round(i); if (i >= 0 && i < n) h[i] += k; };
      for (const p of r.plots) if (!p.hidden && p.cc !== -1) for (let i = 0; i < n; i++) if (p.values[i] !== null && (!p.ci || p.ci[i] >= 0)) h[i] += .2; for (const s of r.shapes) for (const q of s.pts) inc(q[0], 6); for (const a of [r.bgcolors, r.barcolors]) for (const s of a) for (const q of s.pts) inc(q[0], .3); for (const c of r.candles) for (let i = 0; i < n; i++) if (c.c[i] !== null) h[i] += .3;
      for (const l of r.labels) inc(l.x, 5); for (const l of r.lines) inc((l.x1 + Math.min(l.x2, n - 1)) / 2, 4); for (const l of r.boxes) inc((l.l + Math.min(l.r, n - 1)) / 2, 4); for (const l of r.polylines) inc(l.pts[l.pts.length >> 1][0], 4);
      let s = 0, bs = -1, be = n; const from = Math.max(W, tf === 'largo' ? W : n - 320); for (let i = from - W; i < n; i++) { s += Math.min(h[i], 14); if (i >= from) s -= Math.min(h[i - W], 14); if (i >= from - 1) { const v = s * (i > n - 6 ? 1.15 : 1); if (v > bs) { bs = v; be = i + 1; } } }
      if (!best || bs > best.bs * 1.4) best = {bs, be, r, cs}; }
    if (!best || best.bs <= 0) { if (!best) return 'err'; }
    const r = Object.assign({}, best.r, best.bs > 0 ? {tables: []} : {}); r.labels = r.labels.map(l => Object.assign({}, l, {size: 'tiny', text: String(l.text).split('\n')[0].slice(0, 10)}));
    return CCTPinePreview.render(r, best.cs, {bare: true, w: 132, h: 75, scale: 4 / 3, show: 44, end: best.be});
  }, {f, sets});
  if (u === 'err') { malas.push(f.id); continue; } fs.writeFileSync(path.join(ROOT, 'oss/p', f.id + '.webp'), Buffer.from(u.split(',')[1], 'base64'));
}
console.log('imágenes', list.length - malas.length, 'sin imagen', malas); await b.close(); srv.close();
