'use strict';
// Seguridad de la página: CSP estricta (sin 'unsafe-inline'), sin código dentro de atributos (onclick/onerror) y huellas al día.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), H = require('../scripts/csp-hashes.js');
const headers = fs.readFileSync(path.join(root, '_headers'), 'utf8');
test('la CSP no permite scripts en línea sin huella', () => {
  const csp = /Content-Security-Policy: ([^\n]+)/.exec(headers)[1], ss = /script-src ([^;]+)/.exec(csp)[1];
  assert.ok(!/'unsafe-inline'|'unsafe-eval'/.test(ss), 'script-src no debe llevar unsafe-inline / unsafe-eval');
  assert.ok(/script-src-attr 'none'/.test(csp) && /object-src 'none'/.test(csp) && /frame-ancestors 'self'/.test(csp) && /base-uri 'self'/.test(csp));
  assert.ok(!/https:\/\/cdn\.jsdelivr\.net(?:[ ;]|\/(?:npm\/)?[ ;])/.test(ss), 'jsdelivr solo con rutas concretas');
});
test('las huellas de los scripts dentro del HTML coinciden con _headers', () => {
  const want = H.inlineHashes(root); assert.ok(want.length >= 1);
  for (const h of want) assert.ok(headers.includes(h), 'falta ' + h);
});
test('ningún archivo de la app mete código en atributos HTML (onclick=, onerror=…) ni enlaces javascript:', () => {
  for (const f of fs.readdirSync(root).filter(f => /\.(js|html)$/.test(f) && !/\.test\.js$|^pwa-dom\.js$|^tools-/.test(f))) {
    const s = fs.readFileSync(path.join(root, f), 'utf8');
    assert.ok(!/<[a-z][^<>]*\son(?:click|error|load|input|change|submit|mouseover|focus|keydown)\s*=\s*["']/i.test(s), 'atributo de evento en ' + f);
    assert.ok(!/href\s*=\s*["']javascript:/i.test(s), 'javascript: en ' + f);
  }
});
