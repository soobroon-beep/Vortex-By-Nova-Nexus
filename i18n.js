/* VORTEX · Idioma de la app. El español es el original y está en el código; el inglés se pone encima.
   En español este archivo no hace nada más (ni carga el diccionario): cero costo. En inglés carga i18n-en.js y traduce lo que aparece en pantalla, las etiquetas, los avisos y el texto del gráfico.
   · Diccionario: {"texto en español": "English"}. {0}, {1}… son las partes que cambian; van igual en los dos lados (pueden ir en otro orden). {1|a|b}: a si esa parte viene vacía, b si trae algo (singular y plural).
   · Lo que no está en el diccionario se queda en español: nunca se inventa ni se rompe nada.
   · No se traduce lo que escribe la gente, el código ni las noticias (SKIP). Un texto nuevo de la app se agrega a i18n-en.js: node scripts/i18n.js enseña lo que falta.
   · El idioma se guarda en cct_lang (viaja con tu cuenta) y se cambia en Configuración › Idioma; para aplicarlo se vuelve a abrir la app. Uso desde el código: VXT('texto'), VXLang. */
(function (root) {
  'use strict';
  /* ───────── Motor (sin DOM: se prueba en tests/i18n.test.js) ───────── */
  var word = /[a-záéíóúñü]{3,}/gi, MES = {ene: 'Jan', feb: 'Feb', mar: 'Mar', abr: 'Apr', may: 'May', jun: 'Jun', jul: 'Jul', ago: 'Aug', sep: 'Sep', sept: 'Sep', oct: 'Oct', nov: 'Nov', dic: 'Dec'};
  var ESP = /[áéíóúñ¿¡]|\b(de|la|el|los|las|una|para|con|por|que|tu|tus|mi|mis|su|sin|en|al|del|un|se|y|más)\b/i; // un pedazo largo que se quedaría en español: mejor la frase completa en español que mitad y mitad
  function make(dict) {
    var exact = new Map(), low = new Map(), idx = new Map(), cache = new Map();
    Object.keys(dict).forEach(function (es) {
      var k = es.replace(/\s+/g, ' ').trim(), en = dict[es]; if (!/\{\d+\}/.test(k)) { exact.set(k, en); if (k.length > 4) low.set(k.toLowerCase(), en); return; } // corto y en mayúsculas puede ser una moneda: SOL no es «Sol»
      var lit = k.split(/\{\d+\}/), best = ''; lit.forEach(function (p) { (p.match(word) || []).forEach(function (w) { if (w.length > best.length) best = w; }); }); if (!best) return;
      var re = new RegExp('^' + k.split(/(\{\d+\})/).map(function (p) { return /^\{\d+\}$/.test(p) ? '([\\s\\S]*?)' : p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }).join('') + '$'), o = {re: re, en: en, ids: (k.match(/\{\d+\}/g) || []).map(function (x) { return +x.slice(1, -1); }), n: lit.join('').length}, b = best.toLowerCase();
      if (!idx.has(b)) idx.set(b, []); idx.get(b).push(o);
    });
    idx.forEach(function (l) { l.sort(function (a, b) { return b.n - a.n; }); }); // la plantilla más completa primero
    function look(t, d) {
      var e = exact.get(t); if (e != null) return e;
      var lc = t.toLowerCase(), up = t !== lc && t === t.toUpperCase(); if (up) { e = low.get(lc); if (e != null) return e.toUpperCase(); }
      if (d > 3) return null;
      var ws = t.match(word) || [], hits = [], seen = new Set(); for (var i = 0; i < ws.length && i < 60; i++) { var l = idx.get(ws[i].toLowerCase()); if (l) for (var j = 0; j < l.length; j++) if (!seen.has(l[j])) { seen.add(l[j]); var m = l[j].re.exec(t); if (m) hits.push({o: l[j], m: m}); } }
      hits.sort(function (a, b) { return b.o.n - a.o.n; }); // la plantilla que más texto explica
      for (var h = 0; h < hits.length && h < 6; h++) { var hit = hits[h], v = {}, mal = false; hit.o.ids.forEach(function (id, q) { var g = hit.m[q + 1]; v[id] = one(g, d + 1); if (v[id] === g && g.length > 8 && ESP.test(g)) mal = true; }); if (mal) continue; return hit.o.en.replace(/\{(\d+)(?:\|([^|}]*)\|([^}]*))?\}/g, function (_, id, uno, mas) { return uno != null ? (String(v[id] || '').trim() ? mas : uno) : v[id] != null ? v[id] : ''; }); }
      if (t.length > 220) return null;
      var f = /^([(«"'¿¡●▸+＋−–·•→←↻‹›✓✕*\s]+)?([\s\S]*?)([)»"'?!…:.,·▾▸→›↗✓\s]+)?$/.exec(t); if (f && f[2] && f[2] !== t) { e = exact.get(f[2]); if (e == null && d < 2) e = look(f[2], d + 2); if (e != null) return (f[1] || '').replace(/[¿¡]/g, '') + e + (f[3] || ''); } // adornos alrededor
      var cut = [' · ', '\n', ' — ', ' | ', ': ', '. ', ', ', ' / ', ' + ']; for (var c = 0; c < cut.length; c++) if (t.indexOf(cut[c]) > 0) { var ok = false, bad = false, ps = t.split(cut[c]).map(function (p) { var q = one(p, d + 1); if (q !== p) ok = true; else if (q.length > 24 && ESP.test(q)) bad = true; return q; }); if (bad) continue; if (ok && (c < 5 || ps.every(function (p, i) { return p !== t.split(cut[c])[i] || !ESP.test(p); }))) return ps.join(cut[c]); } // pegados de varios textos
      var dt = t.replace(/\b(\d{1,2})(?: de)? (ene|feb|mar|abr|may|jun|jul|ago|sept?|oct|nov|dic)\b\.?/gi, function (_, n, m) { return MES[m.toLowerCase()] + ' ' + n; }); if (dt !== t) return dt;
      return null;
    }
    function one(s, d) {
      if (!s || !/[a-záéíóúñ]{2}/i.test(s)) return s; var hit = cache.get(s); if (hit !== undefined) return hit;
      var t = s.replace(/\s+/g, ' ').trim(), r = t ? look(t, d || 0) : null, out = r == null ? s : (/^\s/.test(s) ? ' ' : '') + r + (/\s$/.test(s) ? ' ' : ''); if (cache.size > 6000) cache.clear(); if (!d) cache.set(s, out); return out;
    }
    return function (s) { return typeof s === 'string' ? one(s, 0) : s; };
  }
  if (typeof module !== 'undefined' && module.exports) { module.exports = {make: make}; return; }

  /* ───────── Qué idioma toca ───────── */
  var K = 'cct_lang', get = function () { try { return localStorage.getItem(K); } catch (e) { return null; } }, put = function (v) { try { localStorage.setItem(K, v); } catch (e) {} };
  var q = (/[?&]lang=(es|en)\b/.exec(location.search) || [])[1], D = 'vx_lang_dev', L = q || get(); if (!L) try { L = localStorage.getItem(D); } catch (e) {} // vx_lang_dev: el de este aparato, por si al cambiar de cuenta se borra el de la cuenta
  if (q) { put(q); try { history.replaceState(null, '', location.pathname + location.search.replace(/([?&])lang=(es|en)&?/, '$1').replace(/[?&]$/, '') + location.hash); } catch (e) {} }
  if (L !== 'es' && L !== 'en') { // primera vez en este aparato: el idioma del navegador. Quien ya usaba VORTEX sigue en español hasta que lo cambie
    var old = true; try { old = Object.keys(localStorage).some(function (k) { return /^(cct_|vx)/.test(k); }); } catch (e) {} L = old || navigator.webdriver || /^(es|ca|gl|eu)\b/i.test(navigator.language || 'es') ? 'es' : 'en'; if (L === 'en') put('en');
  }
  try { localStorage.setItem(D, L); } catch (e) {} root.VXLang = L; root.VXT = root.VXTmd = function (s) { return s; }; root.VXSetLang = function (v) { v = v === 'en' ? 'en' : 'es'; put(v); try { localStorage.setItem(D, v); } catch (e) {} location.reload(); };
  if (L !== 'en') return;
  document.documentElement.lang = 'en'; document.write('<script src="i18n-en.js"><\/script>'); // antes que lo demás: nada alcanza a verse en español
  var tr = null, T = root.VXT = function (s) { if (!tr) { if (!root.VX_EN) return s; tr = make(root.VX_EN); } return tr(s); };
  root.VXTmd = function (s) { return String(s == null ? '' : s).split('\n').map(T).join('\n'); }; // texto con **negritas**: se traduce antes de volverlo HTML

  /* fechas y números: los textos piden es-MX; en inglés salen en en-US */
  var loc = function (l) { return typeof l === 'string' && /^es\b/.test(l) ? 'en-US' : l; };
  ['toLocaleString', 'toLocaleDateString', 'toLocaleTimeString'].forEach(function (m) { var f = Date.prototype[m]; Date.prototype[m] = function (l, o) { return f.call(this, loc(l), o); }; }); { var nf = Number.prototype.toLocaleString; Number.prototype.toLocaleString = function (l, o) { return nf.call(this, loc(l), o); }; }
  ['DateTimeFormat', 'NumberFormat', 'RelativeTimeFormat', 'ListFormat', 'PluralRules'].forEach(function (c) { if (Intl[c]) Intl[c] = new Proxy(Intl[c], {construct: function (t, a) { a[0] = loc(a[0]); return Reflect.construct(t, a); }, apply: function (t, me, a) { a[0] = loc(a[0]); return Reflect.apply(t, me, a); }}); });
  /* ventanas del navegador, notificaciones y texto del gráfico */
  ['alert', 'confirm', 'prompt'].forEach(function (k) { var f = root[k]; if (f) root[k] = function (m, d) { return arguments.length > 1 ? f.call(root, T(m), d) : f.call(root, T(m)); }; });
  if (root.ServiceWorkerRegistration && ServiceWorkerRegistration.prototype.showNotification) { var sn = ServiceWorkerRegistration.prototype.showNotification; ServiceWorkerRegistration.prototype.showNotification = function (t, o) { if (o && o.body) { o = Object.assign({}, o, {body: T(o.body)}); } return sn.call(this, T(t), o); }; }
  if (root.CanvasRenderingContext2D) { var P = CanvasRenderingContext2D.prototype; ['fillText', 'strokeText', 'measureText'].forEach(function (k) { var f = P[k]; P[k] = function (s) { if (typeof s === 'string' && s.length > 2) arguments[0] = T(s); return f.apply(this, arguments); }; }); }

  /* la pantalla */
  var ATTR = ['title', 'aria-label', 'placeholder', 'data-tip', 'data-rot', 'label', 'alt'], SKIP = 'script,style,textarea,pre,code,[translate=no],.cm-editor,[contenteditable=true],.nw-list,.nw-read,.aiv-msg.user,.ac-u,.px-me';
  var has = /[a-záéíóúñ]{2}/i, mine = new WeakMap();
  function text(n) { var v = n.nodeValue; if (!v || v.length < 2 || !has.test(v) || mine.get(n) === v) return; var p = n.parentElement; if (!p || p.closest(SKIP)) return; var t = T(v); mine.set(n, t); if (t === v) return; if (p.tagName === 'OPTION' && !p.hasAttribute('value')) p.setAttribute('value', v.trim()); n.nodeValue = t; } // una opción sin value vale lo que dice: se guarda en español antes de traducirla
  function attrs(e) { for (var i = 0; i < ATTR.length; i++) { var v = e.getAttribute(ATTR[i]); if (v && has.test(v)) { var t = T(v); if (t !== v) e.setAttribute(ATTR[i], t); } } }
  function walk(e) { if (e.nodeType === 3) return text(e); if (e.nodeType !== 1 || /^(SCRIPT|STYLE|CANVAS)$/.test(e.tagName)) return; attrs(e); if (!e.firstChild) return; var w = document.createTreeWalker(e, 5), n; while ((n = w.nextNode())) n.nodeType === 3 ? text(n) : attrs(n); }
  new MutationObserver(function (rs) { for (var i = 0; i < rs.length; i++) { var r = rs[i]; if (r.type === 'characterData') text(r.target); else if (r.type === 'attributes') attrs(r.target); else for (var j = 0; j < r.addedNodes.length; j++) walk(r.addedNodes[j]); } }).observe(document.documentElement, {childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTR});
})(typeof window !== 'undefined' ? window : globalThis);
