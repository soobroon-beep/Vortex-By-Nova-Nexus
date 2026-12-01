// Política de seguridad (CSP) sin 'unsafe-inline': solo corren los scripts de VORTEX y los pocos bloques escritos dentro del HTML,
// identificados por su huella SHA-256. Este script calcula esas huellas y las pone en _headers (marca __INLINE__ … __/INLINE__).
// Uso: node scripts/csp-hashes.js [carpeta]   (sin carpeta = la raíz del repo). --check: solo revisa (sale con error si no coinciden).
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
function inlineHashes(dir) {
  const out = [];
  for (const f of ['index.html', 'tour.html']) {
    const p = path.join(dir, f); if (!fs.existsSync(p)) continue;
    const html = fs.readFileSync(p, 'utf8'), re = /<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi; let m;
    while ((m = re.exec(html))) out.push(`'sha256-${crypto.createHash('sha256').update(m[1], 'utf8').digest('base64')}'`);
  }
  return [...new Set(out)];
}
function apply(dir, check) {
  const hp = path.join(dir, '_headers'), h = fs.readFileSync(hp, 'utf8'), want = inlineHashes(dir).join(' ');
  const mk = /(script-src 'self')((?: 'sha256-[A-Za-z0-9+/=]+')*)/; const m = mk.exec(h);
  if (!m) throw new Error('_headers: no encontré script-src');
  const cur = (m[2].match(/'sha256-[A-Za-z0-9+/=]+'/g) || []).join(' ');
  if (cur === want) return {changed: false, n: want.split(' ').length};
  if (check) throw new Error('Las huellas de los scripts dentro del HTML no coinciden con _headers: corre node scripts/csp-hashes.js');
  fs.writeFileSync(hp, h.replace(mk, `$1 ${want}`));
  return {changed: true, n: want.split(' ').length};
}
module.exports = {inlineHashes, apply};
if (require.main === module) { const a = process.argv.slice(2), dir = path.resolve(a.find(x => !x.startsWith('--')) || path.join(__dirname, '..')); const r = apply(dir, a.includes('--check')); console.log(`CSP: ${r.n} huella(s) de scripts dentro del HTML${r.changed ? ' (actualizadas)' : ' (al día)'}`); }
