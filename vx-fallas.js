/* VORTEX · Reporte automático de fallas (se carga primero para ver también lo que falla al abrir).
   Cuando algo se rompe en la app de alguien, manda a /api/falla QUÉ falló y DÓNDE en el código: mensaje, archivo, versión, aparato y sección. Nunca cuenta, correo, moneda, montos ni lo que escribió.
   No estorba: espera a que la app esté libre, cada falla se manda una vez por sesión, máximo 8, y si el servidor no está no se reintenta.
   Uso desde otros módulos: CCTFalla('pago', error). El panel del creador vive en fallas-panel.js. */
(function () {
  'use strict';
  if (window.CCTFalla || /[?&]pane=/.test(location.search)) return;
  var MAX = 8, sent = {}, n = 0, t0 = Date.now(), test = !!window.__vxFallasTest;
  // ruido que no es una falla de VORTEX: cortes de internet, cosas canceladas a propósito, extensiones del navegador y avisos inofensivos
  var NOISE = /ResizeObserver loop|Script error\.?$|AbortError|aborted|TimeoutError|timed? ?out|Failed to fetch|NetworkError|Load failed|network error|Importing a module script failed|NotAllowedError|play\(\) request|extension|QuotaExceeded|client is offline|IndexedDB|popup-closed|cancelled-popup|network-request-failed|lento$/i, EXT = /(chrome|moz|safari-web|ms-browser)-extension:|webkit-masked-url|user-script:/i;
  var off = function () { return !test && (navigator.webdriver || /^(localhost|127\.|0\.0\.0\.0|\[::1\])/.test(location.hostname)); };
  var hide = function (s) { return String(s == null ? '' : s).replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '[correo]').replace(/(https?:\/\/[^\s?#)]+)[?#][^\s):]*/g, '$1').replace(/\b(?=[A-Za-z0-9_-]*\d)[A-Za-z0-9_-]{24,}\b/g, '[dato]'); };
  var file = function (u) { return String(u || '').replace(location.origin + '/', '').replace(/[?#].*$/, '').slice(0, 80); };
  var trace = function (e) { return hide(String(e && e.stack || '').split('\n').filter(function (l) { return /\.js|\.html/.test(l); }).slice(0, 6).map(function (l) { return l.trim().split(location.origin + '/').join('').replace(/\?[^:)\s]*/, ''); }).join(' | ')).slice(0, 850); };
  var nav = function () { var u = navigator.userAgent, m = /(Edg|OPR|SamsungBrowser|Firefox|FxiOS|CriOS|Chrome|Version)\/(\d+)/.exec(u), o = /Android|iPhone|iPad|Windows|Mac OS X|Linux/.exec(u); return ((m ? (m[1] === 'Version' ? 'Safari' : m[1]) + ' ' + m[2] : '?') + (navigator.brave ? ' Brave' : '') + ' · ' + (o ? o[0] : '?')).slice(0, 40); };
  var sec = function () { var b = document.body, v = document.querySelector('.view.active'); return String((b && b.dataset.side) || (v && v.id) || '').replace(/View$/, '').slice(0, 24); };
  var plan = function () { try { var p = window.CCTPlans; return !p || !p.user ? '' : p.owner ? 'dev' : p.real(); } catch (e) { return ''; } };
  function report(kind, e, src) {
    try {
      if (off() || n >= MAX) return false; var msg = hide(e && e.message != null ? (e.name && e.name !== 'Error' ? e.name + ': ' : '') + e.message : e).replace(/\s+/g, ' ').trim().slice(0, 240), st = trace(e);
      if (msg.length < 3 || navigator.onLine === false || EXT.test(msg + ' ' + (e && e.stack || '') + ' ' + (src || ''))) return false; if (NOISE.test(msg) && kind !== 'arranque') return false;
      var k = kind + '|' + msg.replace(/\d+/g, '#'); if (sent[k]) return false; sent[k] = 1; n++;
      var b = {kind: kind, msg: msg, src: file(src), stack: st, sec: sec(), ver: String(window.CCT_VERSION || '').slice(0, 12), dev: window.__vxDev || '', nav: nav(), plan: plan()};
      var go = function () { try { fetch('/api/falla', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify(b), keepalive: true}).catch(function () {}); } catch (x) {} };
      if (window.requestIdleCallback) requestIdleCallback(go, {timeout: 4000}); else setTimeout(go, 800); return true;
    } catch (x) { return false; }
  }
  window.CCTFalla = report;
  addEventListener('error', function (ev) {
    var t = ev.target; if (t && t !== window && t.tagName) { if (/^(SCRIPT|LINK)$/.test(t.tagName)) { var u = t.src || t.href || ''; if (u.indexOf(location.origin + '/') === 0 && navigator.onLine !== false) report('archivo', 'No cargó ' + file(u), u); } return; }
    report('error', ev.error || ev.message, ev.filename);
  }, true);
  addEventListener('unhandledrejection', function (ev) { var r = ev.reason; if (r == null) return; if (r.code && /^(auth|permission|unavailable|failed-precondition)/.test(r.code)) return; report('promesa', r instanceof Error || typeof r === 'string' ? r : r.message || String(r)); });
  // ¿abrió? si 30 s después (con la pantalla a la vista) la app no está lista, se avisa
  var seen = 0, w = setInterval(function () { if (document.visibilityState === 'visible') seen++; if (window.CCT_switchView) { clearInterval(w); return; } if (seen >= 30) { clearInterval(w); report('arranque', 'La app no terminó de abrir (' + Math.round((Date.now() - t0) / 1000) + ' s)'); } }, 1000);
})();
