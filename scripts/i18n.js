// Textos de la app que todavía no tienen inglés en i18n-en.js.   Uso: npm i --no-save acorn && node scripts/i18n.js [archivo.js …]
// Es una ayuda para quien agrega textos, no una prueba: lo que falta se ve en español, nada se rompe. Las instrucciones para la IA también salen en la lista; esas no se traducen.
'use strict';
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..'); let acorn; try { acorn = require('acorn'); } catch (e) { console.error('Falta acorn: npm i --no-save acorn'); process.exit(1); }
global.window = {}; require(path.join(root, 'i18n-en.js')); const T = require(path.join(root, 'i18n.js')).make(window.VX_EN);
const SKIP = /^(vendor|free-ind-|oss|claudio|emoji|tools-|brain|vigia|vx-usage|pixel-model|i18n|paginas|fallas-panel|vx-fallas|sw|calendar-ics|pine-std|catalog|nova-nexus)/;
const ES = /[áéíóúñ¿¡]|\b(de|la|el|los|las|un|una|para|con|por|que|tu|tus|sin|en|al|del|se|es|y|o|más|este|esta|ya|te|su|mi)\b/i, seen = new Map();
const add = (s, f, sure) => { s = s.replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim(); const l = s.replace(/\{\d+\}/g, '').replace(/[^A-Za-zÁ-ú]/g, ''); if (l.length < 3 || s.length > 420 || (!sure && /^[\w$.#[\]-]+$/.test(s) && !/^[A-ZÁÉÍÓÚÑ][a-záéíóúñ]{2,}$/.test(s)) || /[{};=]{2}|=>|function|px[; ]|rgba?\(|https?:|\bvar\(/.test(s.replace(/\{\d+\}/g, ''))) return; if (!ES.test(s)) return; if (!seen.has(s)) seen.set(s, f); };
const html = (raw, f) => { let n = 0; const num = s => { n = 0; return s.replace(/\u0001/g, () => '{' + n++ + '}'); }; if (/<[a-z!/]/i.test(raw)) { for (const m of raw.matchAll(/(?:title|aria-label|placeholder|data-tip|alt|label)="([^"]+)"/g)) add(num(m[1]), f, true); raw.replace(/<[^>]*>/g, '\u0002').split('\u0002').forEach(p => add(num(p), f)); } else add(num(raw), f); };
const files = process.argv.slice(2).length ? process.argv.slice(2) : fs.readdirSync(root).filter(x => /\.js$/.test(x) && !SKIP.test(x));
for (const f of files) { let a; try { a = acorn.parse(fs.readFileSync(path.join(root, f), 'utf8'), {ecmaVersion: 'latest'}); } catch (e) { continue; }
  (function w(n) { if (!n || typeof n !== 'object') return; if (Array.isArray(n)) return n.forEach(w); if (n.type === 'BinaryExpression' && /==/.test(n.operator)) return;
    if (n.type === 'Literal' && typeof n.value === 'string') html(n.value, f); else if (n.type === 'TemplateLiteral') html(n.quasis.map((q, i) => (q.value.cooked || '') + (i < n.expressions.length ? '\u0001' : '')).join(''), f);
    for (const k in n) if (k !== 'type' && n[k] && typeof n[k] === 'object') w(n[k]); })(a); }
if (!process.argv[2]) html(fs.readFileSync(path.join(root, 'index.html'), 'utf8').replace(/<(script|style)[\s\S]*?<\/\1>|<!--[\s\S]*?-->/g, ''), 'index.html');
const miss = [...seen].filter(([s]) => window.VX_EN[s] == null && T(s.replace(/\{(\d+)\}/g, '7')) === s.replace(/\{(\d+)\}/g, '7'));
for (const [s, f] of miss) console.log(f + ' | ' + s); console.error(seen.size + ' textos · ' + miss.length + ' sin inglés');
