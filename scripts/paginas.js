// Genera las páginas públicas de VORTEX: presentación (conoce.html / about.html) y textos legales (legal.html / legal-en.html).
// Uso: node scripts/paginas.js          (--check: solo revisa que estén al día; lo corre tests/paginas.test.js)
// El contenido vive en scripts/paginas/*.js. Nada de scripts dentro del HTML: la política de seguridad (CSP) no los deja correr.
'use strict';
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..'), SITE = 'https://vortex-nexus.pages.dev';
const LEGAL = require('./paginas/legal.js'), PRES = require('./paginas/presentacion.js');
const esc = s => String(s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
const PATHS = {conoce: {es: '/conoce', en: '/about'}, legal: {es: '/legal', en: '/legal-en'}};
const head = (L, k, title, desc, og) => `<!doctype html>
<html lang="${L}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="theme-color" content="#04050a">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${SITE}${PATHS[k][L]}">
<link rel="alternate" hreflang="es" href="${SITE}${PATHS[k].es}">
<link rel="alternate" hreflang="en" href="${SITE}${PATHS[k].en}">
<link rel="icon" href="/icons/i01-192.png">
<meta property="og:type" content="website">
<meta property="og:site_name" content="VORTEX">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${SITE}${PATHS[k][L]}">
<meta property="og:image" content="${SITE}/icons/${og}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(desc)}">
<meta name="twitter:image" content="${SITE}/icons/${og}">
<link rel="preload" href="/fonts/space-grotesk.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/paginas.css">
<script src="/paginas.js" defer></script>
</head>`;
const U = {es: {open: 'Abrir VORTEX', other: 'English', about: 'Conoce VORTEX', legal: 'Términos y privacidad', risk: 'VORTEX es una herramienta informativa y educativa. No es asesoría financiera ni garantiza ganancias. Operar puede hacerte perder tu dinero.', skip: 'Ir al contenido', oss: 'Código abierto'}, en: {open: 'Open VORTEX', other: 'Español', about: 'Discover VORTEX', legal: 'Terms and privacy', risk: 'VORTEX is an informational and educational tool. It is not financial advice and does not guarantee profits. Trading can cost you your money.', skip: 'Skip to content', oss: 'Open source'}};
const top = (L, k) => `<a class="pg-skip" href="#contenido">${U[L].skip}</a>
<header class="pg-top"><a class="pg-brand" href="${PATHS.conoce[L]}"><img src="/icons/vortex-mark.png" alt="" width="34" height="34"><span>VORTEX</span></a><nav><a class="pg-link" href="${PATHS[k][L === 'es' ? 'en' : 'es']}" hreflang="${L === 'es' ? 'en' : 'es'}" lang="${L === 'es' ? 'en' : 'es'}">${U[L].other}</a><a class="pg-btn sm" href="/${L === 'en' ? '?lang=en' : ''}">${U[L].open}</a></nav></header>`;
const foot = (L, k) => `<footer class="pg-foot"><p>${U[L].risk}</p><nav>${k !== 'conoce' ? `<a href="${PATHS.conoce[L]}">${U[L].about}</a>` : ''}<a href="${PATHS.legal[L]}#terminos">${LEGAL[L].parts[0].t}</a><a href="${PATHS.legal[L]}#privacidad">${LEGAL[L].parts[1].t}</a><a href="${PATHS.legal[L]}#pagos">${LEGAL[L].parts[2].t}</a><a href="${PATHS.legal[L]}#riesgo">${LEGAL[L].parts[3].t}</a><a href="/oss-creditos.txt">${U[L].oss}</a></nav><small>© 2026–2027 VORTEX by Nova Nexus</small></footer>`;
const block = b => Array.isArray(b) ? `<ul>${b.map(x => `<li>${x}</li>`).join('')}</ul>` : `<p>${b}</p>`;
function legal(L) {
  const d = LEGAL[L];
  return `${head(L, 'legal', `${d.title} · VORTEX`, d.desc, L === 'en' ? 'og-en.jpg' : 'og.jpg')}
<body class="lg">
${top(L, 'legal')}
<main id="contenido" class="lg-main">
<div class="lg-h"><h1>${d.title}</h1><p>${d.upd}</p>${d.note ? `<p class="lg-note">${d.note}</p>` : ''}</div>
<nav class="lg-nav" aria-label="${d.idx}">${d.parts.map(p => `<a href="#${p.id}">${p.t}</a>`).join('')}</nav>
<div class="lg-doc">
${d.parts.map(p => `<section id="${p.id}"><h2>${p.t}</h2><p class="lg-sum">${p.sum}</p>
${p.s.map(([t, b]) => `<h3>${t}</h3>\n${b.map(block).join('\n')}`).join('\n')}
</section>`).join('\n')}
</div>
</main>
${foot(L, 'legal')}
</body>
</html>
`;
}
function pres(L) {
  const d = PRES[L], go = '/' + (L === 'en' ? '?lang=en' : '');
  return `${head(L, 'conoce', d.title, d.desc, L === 'en' ? 'og-en.jpg' : 'og.jpg')}
<body class="pr">
<canvas class="pg-sky" aria-hidden="true"></canvas>
${top(L, 'conoce')}
<main id="contenido">
<section class="pr-hero"><h1>${d.h1}</h1><p>${d.sub}</p><div class="pr-cta"><a class="pg-btn" href="${go}">${d.cta}</a><a class="pg-btn ghost" href="#incluye">${d.cta2}</a></div><small>${d.ctaNote}</small>
<figure class="pr-shot"><img src="/icons/web/pc${L === 'en' ? '-en' : ''}.webp" width="1600" height="956" alt="${esc(d.shotAlt)}"><figcaption>${d.ex}</figcaption></figure></section>
<section class="pr-bands">
${d.bands.map(b => `<article class="pr-band ${b.k}"><div><h2>${b.t}</h2><p>${b.p}</p><ul>${b.l.map(x => `<li>${x}</li>`).join('')}</ul></div><img src="/icons/web/${L === 'en' ? b.img.replace('.webp', '-en.webp') : b.img}" width="${b.w}" height="${b.h}" loading="lazy" alt="${esc(b.alt)}"></article>`).join('\n')}
</section>
<section class="pr-inc" id="incluye"><h2>${d.incT}</h2><p>${d.incP}</p><div class="pr-plans">${d.plans.map(p => `<div><h3>${p.n}</h3><p>${p.s}</p><ul>${p.l.map(x => `<li>${x}</li>`).join('')}</ul></div>`).join('')}</div></section>
<section class="pr-faq"><h2>${d.faqT}</h2>${d.faq.map(([q, a]) => `<details><summary>${q}</summary><p>${a}</p></details>`).join('')}</section>
<section class="pr-end"><img src="/icons/vortex-mark.png" alt="" width="96" height="96" loading="lazy"><h2>${d.endT}</h2><a class="pg-btn" href="${go}">${d.cta}</a></section>
</main>
${foot(L, 'conoce')}
</body>
</html>
`;
}
const OUT = {'conoce.html': () => pres('es'), 'about.html': () => pres('en'), 'legal.html': () => legal('es'), 'legal-en.html': () => legal('en')};
function build(check) { const bad = []; for (const [f, fn] of Object.entries(OUT)) { const p = path.join(root, f), h = fn(); if (check) { if (!fs.existsSync(p) || fs.readFileSync(p, 'utf8') !== h) bad.push(f); } else fs.writeFileSync(p, h); } return bad; }
module.exports = {build, OUT, LEGAL, PRES};
if (require.main === module) { const c = process.argv.includes('--check'), bad = build(c); if (bad.length) { console.error('Desactualizadas: ' + bad.join(', ') + '. Corre node scripts/paginas.js'); process.exit(1); } console.log(c ? 'Páginas al día' : 'Páginas generadas: ' + Object.keys(OUT).join(', ')); }
