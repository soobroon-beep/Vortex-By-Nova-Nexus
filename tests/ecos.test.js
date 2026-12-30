const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path'), E = require('../eco-core.js');
let q = 4321; const r = () => (q = q * 16807 % 2147483647) / 2147483647, seed = s => { q = s * 7919 + 1; };
// tramos: [velas, avance por vela, ruido]
const make = (parts, p = 1000) => { const C = []; for (const [n, mu, sg] of parts) for (let i = 0; i < n; i++) { const o = p; p *= Math.exp(mu + (r() - .5) * sg); C.push({t: C.length * 36e5, o, c: p, h: Math.max(o, p) * (1 + r() * sg * .3), l: Math.min(o, p) * (1 - r() * sg * .3), v: 1}); } return C; };
const noise = (n, sg = .01) => make([[n, 0, sg]]);

test('reconoce «expansión + rango» y propone ese tramo solo', () => {
  seed(1); const C = make([[300, 0, .008], [18, .011, .008], [30, 0, .006]]), S = E.prep(C), A = E.auto(S), R = E.run(C, A.a, A.b, {S, min: 0});
  assert.equal(R.title, 'Expansión alcista + rango'); assert.ok(Math.abs(A.a - 300) <= 6, 'empieza donde empezó la expansión: ' + A.a); assert.equal(A.b, C.length - 1);
  seed(2); const D = make([[300, 0, .008], [18, -.011, .008], [30, 0, .006]]), T = E.prep(D), B = E.auto(T); assert.equal(E.title(E.legsOf(T, B.a, B.b)), 'Expansión bajista + rango');
});
test('encuentra el mismo patrón sembrado en la historia y mide lo que pasó después', () => {
  seed(3); const P = []; for (let i = 0; i < 12; i++) P.push([170, 0, .008], [18, .011, .006], [30, 0, .005], [24, .006, .006]); P.push([170, 0, .008], [18, .011, .006], [30, 0, .005]);
  const C = make(P), S = E.prep(C), b = C.length - 1, R = E.run(C, b - 47, b, {S}), unit = 170 + 18 + 30 + 24, hit = R.list.filter(m => { const e = (m.b + 1) % unit; return Math.abs(e - 218) <= 8; });
  assert.ok(hit.length >= 9, `${hit.length} de 12 sembrados`); assert.ok(R.list.slice(0, 6).every(m => hit.includes(m)), 'los primeros son los sembrados'); assert.ok(hit.filter(m => m.up).length >= hit.length - 1); assert.ok(R.sum.med > .05); assert.ok(R.sum.brk.up > R.sum.brk.dn);
});
test('nunca usa el futuro: lo que pasó después de cada eco terminó antes del tramo, y las velas posteriores no cambian nada', () => {
  seed(4); const C = noise(16000), a = 14000, b = 14040, X = E.run(C, a, b), Y = E.run(C.slice(0, b + 1), a, b); assert.ok(X.list.length > 5, String(X.list.length));
  for (const m of X.list) assert.ok(m.b + m.Hs < a); X.list.forEach((m, i) => X.list.forEach((z, j) => assert.ok(i === j || m.a > z.b || z.a > m.b))); assert.deepEqual(X.list.map(m => [m.a, m.b, m.real]), Y.list.map(m => [m.a, m.b, m.real])); assert.equal(X.sum.base, Y.sum.base);
});
test('en azar puro casi nunca dice que hay diferencia, y con pocos casos lo dice', () => {
  let say = 0, n = 0; for (let s = 1; s <= 60; s++) { seed(100 + s); const C = noise(3000), S = E.prep(C), A = E.auto(S), R = E.run(C, A.a, A.b, {S}); if (!R || R.sum.read === 'few') continue; n++; if (R.sum.read !== 'even') say++; } assert.ok(n > 30); assert.ok(say / n <= .17, `${say} de ${n}`);
  seed(5); const C = noise(420), R = E.run(C, 360, 419); assert.ok(R.sum.n < 8); assert.equal(R.sum.read, 'few');
});
test('filtros: misma zona de precio y misma tendencia', () => {
  seed(6); const C = noise(9000, .02), S = E.prep(C), b = C.length - 1, Z = E.run(C, b - 40, b, {S, zone: true}), T = E.run(C, b - 40, b, {S, same: true}); assert.ok(Z.list.every(m => Math.abs(S.c[m.b] - S.c[b]) <= .101)); assert.ok(T.list.length > 0 && T.list.every(m => (S.c[m.b] >= S.em[m.b]) === (S.c[b] >= S.em[b])));
});
test('la franja va ordenada y tramos imposibles no truenan', () => {
  seed(7); const C = noise(4000), R = E.run(C, 3940, 3999); for (let k = 1; k <= R.H; k++) assert.ok(R.sum.q1[k] <= R.sum.mid[k] + 1e-9 && R.sum.mid[k] <= R.sum.q3[k] + 1e-9); assert.equal(E.run(C, 3995, 3999), null); assert.equal(E.run(C, 100, 3999), null); assert.equal(E.auto(E.prep(noise(30))), null);
});
test('en prueba: solo existe en dev y en local, nunca en la página oficial', () => {
  const s = fs.readFileSync(path.join(__dirname, '../eco.js'), 'utf8'), re = new RegExp(/on = \/(.+?)\/\.test\(location\.hostname\)/.exec(s)[1]);
  for (const h of ['dev.vortex-nexus.pages.dev', 'localhost', '127.0.0.1']) assert.ok(re.test(h), h); for (const h of ['vortex-nexus.pages.dev', 'soobroon-beep.github.io', 'x.localhost.com']) assert.ok(!re.test(h), h);
  const a = fs.readFileSync(path.join(__dirname, '../app.js'), 'utf8'); assert.match(a, /if \(!\(window\.CCTEco && CCTEco\.on\) && \$\('#ecoBtn'\)\) \$\('#ecoBtn'\)\.remove\(\)/);
});
test('plan: Ecos es de Plus en adelante y solo se anuncia donde existe', () => {
  const load = on => { const w = {}; w.window = w; if (on) w.CCTEco = {on: true}; const any = new Proxy(function () {}, {get: (t, k) => (k === Symbol.toPrimitive ? () => '' : k === 'forEach' ? () => {} : any), apply: () => any, construct: () => any, set: () => true}); new Function('self', 'window', 'localStorage', 'document', 'addEventListener', 'MutationObserver', 'setTimeout', 'setInterval', 'fetch', fs.readFileSync(path.join(__dirname, '../plans.js'), 'utf8'))(w, w, {getItem: () => null, setItem() {}, removeItem() {}}, any, () => {}, any, () => 0, () => 0, () => new Promise(() => {})); return w.CCTPlans; };
  const D = load(true), O = load(false); assert.equal(D.FEATURES.eco, 'plus'); assert.ok(!D.can('eco'), 'Gratis no la tiene'); const n = P => ['free', 'plus', 'infinity'].map(k => P.TIERS[k].f.filter(x => /Ecos/.test(x)).length);
  assert.deepEqual(n(D), [0, 1, 0]); assert.deepEqual(n(O), [0, 0, 0], 'la oficial no la anuncia'); assert.ok(!/Ecos/.test(O.TIERS.plus.sub));
  const log = host => { const w = {}; new Function('window', 'location', fs.readFileSync(path.join(__dirname, '../changelog.js'), 'utf8'))(w, {hostname: host}); return w.CCT_CHANGELOG; };
  assert.equal(log('dev.vortex-nexus.pages.dev')[0].demo, 'eco'); assert.ok(!log('vortex-nexus.pages.dev').some(r => /Ecos/.test(JSON.stringify(r)))); assert.ok(log('vortex-nexus.pages.dev')[0].v === '1.0.0');
});
