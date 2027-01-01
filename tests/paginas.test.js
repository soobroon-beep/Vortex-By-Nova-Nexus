// Páginas públicas: al día con su contenido, con vista previa para compartir y sin datos personales que no estén aprobados
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');
const {build, LEGAL, OUT} = require('../scripts/paginas.js'), read = f => fs.readFileSync(path.join(root, f), 'utf8');
test('las páginas están generadas con el contenido actual', () => assert.deepEqual(build(true), []));
test('español e inglés tienen las mismas partes y el mismo número de cláusulas', () => {
  assert.equal(LEGAL.es.parts.length, LEGAL.en.parts.length);
  LEGAL.es.parts.forEach((p, i) => { assert.equal(p.id, LEGAL.en.parts[i].id); assert.equal(p.s.length, LEGAL.en.parts[i].s.length, p.id); });
});
test('cada página trae imagen, título y descripción para compartir', () => {
  for (const f of Object.keys(OUT).concat('index.html')) { const h = read(f); for (const k of ['og:title', 'og:description', 'og:image', 'twitter:card']) assert.ok(h.includes(k), f + ' ' + k);
    const img = /og:image" content="https:\/\/vortex-nexus\.pages\.dev\/([^"]+)"/.exec(h)[1]; assert.ok(fs.statSync(path.join(root, img)).size < 300000, img); }
});
test('las imágenes y enlaces propios existen', () => {
  for (const f of Object.keys(OUT)) for (const m of read(f).matchAll(/(?:src|href)="\/([^"#?]*)/g)) { const u = m[1]; if (!u) continue; assert.ok(fs.existsSync(path.join(root, u)) || fs.existsSync(path.join(root, u + '.html')), f + ' → /' + u); }
});
test('sin código dentro del HTML (la política de seguridad no lo deja correr)', () => { for (const f of Object.keys(OUT)) { const h = read(f); assert.ok(!/<script(?![^>]*src=)/.test(h), f); assert.ok(!/ on\w+="/.test(h), f); } });
test('no promete ganancias y el único contacto es el de datos.json', () => { const ok = JSON.parse(read('scripts/paginas/datos.json')).correo; for (const f of Object.keys(OUT)) { const h = read(f); assert.ok(!/ganancias garantizadas|guaranteed profits?[.!]/i.test(h), f); for (const m of h.match(/[\w.+-]+@[\w-]+\.[\w.]+/g) || []) assert.equal(m, ok, f); } });
