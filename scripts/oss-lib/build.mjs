// VORTEX · arma los indicadores de código abierto de la librería «lightweight-charts-indicators» (github.com/deepentropy/lightweight-charts-indicators).
// Uso:  git clone https://github.com/deepentropy/lightweight-charts-indicators LIB && (cd LIB && npm ci)
//       node scripts/oss-lib/build.mjs LIB candidatos    → compila todos los que se pueden usar por licencia (oss/lib/i/*.js + oss/lib/rt.js)
//       node scripts/oss-lib/check.mjs                   → los prueba en el adaptador y escribe scripts/oss-lib/ok.json
//       node scripts/oss-lib/build.mjs LIB               → deja solo los aprobados y escribe free-ind-lib.js, los créditos y el código fuente
// Regla de licencias: solo entran las que permiten uso comercial sin abrir VORTEX (MIT, MPL-2.0, CC BY 4.0). Fuera: sin licencia, «no comercial», GPL y CC BY-SA.
import fs from 'node:fs'; import path from 'node:path'; import {createRequire} from 'node:module'; import {fileURLToPath, pathToFileURL} from 'node:url';
const LIB = path.resolve(process.argv[2]), CAND = process.argv[3] === 'candidatos', HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.resolve(HERE, '../..'), OUT = path.join(ROOT, 'oss/lib');
const req = createRequire(path.join(LIB, 'package.json')), esbuild = req('esbuild'), version = req('./package.json').version;
const tmp = path.join(LIB, '.vortex'); fs.mkdirSync(tmp, {recursive: true});
/* 1) licencia de cada archivo, según el propio listado de la librería */
const lic = new Map(); { let cur = ''; const L = fs.readFileSync(path.join(LIB, 'THIRD_PARTY_LICENSES.txt'), 'utf8').split('\n');
  for (const s of L) { const h = /^(.+) \((\d+) files?\)$/.exec(s); if (h) { cur = h[1]; continue; } const m = /^src\/community\/([^:]+)\.ts: (.*)$/.exec(s); if (m) lic.set(m[1], {lic: cur, by: m[2]}); } }
const OKLIC = {'Mozilla Public License 2.0': 'MPL-2.0', 'MIT': 'MIT', 'Creative Commons Attribution 4.0 International': 'CC BY 4.0'};
/* 2) catálogo */
await esbuild.build({entryPoints: [path.join(LIB, 'src/index.ts')], bundle: true, format: 'esm', platform: 'node', outfile: path.join(tmp, 'index.mjs'), logLevel: 'error'});
const {indicatorRegistry} = await import(pathToFileURL(path.join(tmp, 'index.mjs')).href);
const modules = new Map([...fs.readFileSync(path.join(LIB, 'src/indicator-modules.ts'), 'utf8').matchAll(/^\s*'([^']+)': \(\) => import\('([^']+)'\)/gm)].map(m => [m[1], m[2]]));
const skip = new Set(JSON.parse(fs.readFileSync(path.join(HERE, 'fuera.json'), 'utf8'))), ok = CAND ? null : JSON.parse(fs.readFileSync(path.join(HERE, 'ok.json'), 'utf8'));
const list = [];
for (const e of indicatorRegistry) {
  const mod = modules.get(e.id) || (e.group === 'candlestick' ? './candlestick-port/adapter' : null); if (!mod || skip.has(e.id) || e.usesVisibleRange || (ok && !ok[e.id])) continue;
  let L = 'MIT', by = 'deepentropy (Odyssée)'; // «standard» y velas japonesas: código propio de la librería (MIT)
  if (/^\.\/community\//.test(mod)) { const q = lic.get(mod.slice(12)); if (!q || !OKLIC[q.lic]) continue; L = OKLIC[q.lic]; const m = /^".*" by (.+)$/.exec(q.by); by = m ? m[1].replace(/\s*\(.*$/, '').trim() : ''; if (!by) continue; }
  list.push({e, mod, L, by});
}
console.log(list.length, 'indicadores'); if (CAND) fs.writeFileSync(path.join(HERE, 'velas.json'), JSON.stringify(list.filter(x => x.e.group === 'candlestick').map(x => x.e.id)));
/* 3) compilar: un runtime común (rt.js) y un archivo chico por indicador */
fs.rmSync(path.join(OUT, 'i'), {recursive: true, force: true}); fs.mkdirSync(path.join(OUT, 'i'), {recursive: true});
fs.writeFileSync(path.join(tmp, 'rt.ts'), `export * from 'oakscriptjs'; import * as S from 'oakscriptjs/script'; export {S as __script};`);
await esbuild.build({entryPoints: [path.join(tmp, 'rt.ts')], bundle: true, minify: true, format: 'esm', target: 'es2020', outfile: path.join(OUT, 'rt.js'), logLevel: 'error', banner: {js: '/* oakscriptjs (MIT) · Copyright (c) 2025 Odyssée · https://github.com/deepentropy/oakscriptJS */'}});
const KEEP = ['overlay', 'inputConfig', 'plotConfig', 'hlineConfig', 'fillConfig', 'shapeConfig', 'plotCandleConfig', 'alertConditions'], src = path.join(LIB, 'src'), entries = {};
for (const {e, mod, L, by} of list) {
  const M = {name: e.name, shortName: e.shortName}; for (const k of KEEP) if (e[k] !== undefined) M[k] = e[k]; if (ok && ok[e.id].pane) M.pane = 1; const f = path.join(tmp, 'e-' + e.id + '.ts');
  const calc = mod === './candlestick-port/adapter' ? `import * as A from ${JSON.stringify(path.join(src, mod))}; const q: any = A.candlestickPortAllPatterns.id === ${JSON.stringify(e.id)} ? A.candlestickPortAllPatterns.indicator : A.candlestickPortIndicators[${JSON.stringify(e.id)}]; export const calculate = q.calculate;` : `export {calculate} from ${JSON.stringify(path.join(src, mod))};`;
  fs.writeFileSync(f, `${calc}\nexport const M: any = ${JSON.stringify(M)};\n`); entries[e.id] = f;
}
const ext = {name: 'rt', setup(b) { b.onResolve({filter: /^oakscriptjs(\/script)?$/}, a => a.path === 'oakscriptjs' ? {path: '../rt.js', external: true} : {path: 'script', namespace: 'rts'}); b.onLoad({filter: /.*/, namespace: 'rts'}, () => ({contents: scriptShim, loader: 'js'})); b.onResolve({filter: /^\.\.\/rt\.js$/, namespace: 'rts'}, () => ({path: '../rt.js', external: true})); }};
const S = req('oakscriptjs/script'), scriptShim = `import {__script as S} from '../rt.js';\n` + Object.keys(S).filter(k => /^[A-Za-z_$][\w$]*$/.test(k) && k !== 'default').map(k => `export const ${k} = S.${k};`).join('\n');
const ids = Object.keys(entries); for (let i = 0; i < ids.length; i += 100) await esbuild.build({entryPoints: Object.fromEntries(ids.slice(i, i + 100).map(k => [k, entries[k]])), bundle: true, minify: true, format: 'esm', target: 'es2020', outdir: path.join(OUT, 'i'), plugins: [ext], logLevel: 'error'});
for (const {e, mod, L, by} of list) { const f = path.join(OUT, 'i', e.id + '.js'); fs.writeFileSync(f, `/* «${e.name.replace(/\*\//g, '')}» · autor: ${by.replace(/\*\//g, '')} · licencia: ${L} · fuente: https://github.com/deepentropy/lightweight-charts-indicators/blob/v${version}/src/${mod.slice(2)}.ts */\n` + fs.readFileSync(f, 'utf8')); }
fs.writeFileSync(path.join(tmp, 'list.json'), JSON.stringify({version, list: list.map(({e, mod, L, by}) => ({id: e.id, name: e.name, group: e.group, cat: e.category, overlay: !!e.overlay, mod, L, by}))}));
if (!CAND) { const {catalog} = await import('./catalog.mjs'); await catalog({LIB, ROOT, version, list, ok}); }
