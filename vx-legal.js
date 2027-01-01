/* VORTEX · Textos legales dentro de la app. El contenido vive en legal.html y legal-en.html (los genera scripts/paginas.js): aquí solo se abre en una ventana.
   Cualquier botón con data-legal="terminos|privacidad|pagos|riesgo" la abre. CCTLegal.accept() es la línea de aceptación que va debajo de «Iniciar sesión».
   También pinta el idioma en Configuración (la lógica está en i18n.js). */
(function () {
  'use strict';
  const $ = (s, r) => (r || document).querySelector(s), en = window.VXLang === 'en'; let ov = null, last = null;
  const url = (k, app) => (en ? 'legal-en.html' : 'legal.html') + (app ? '?app=1' + (document.body.classList.contains('light') ? '&light=1' : '') : '') + '#' + k;
  const key = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } else if (e.key === 'Tab' && ov) { const x = $('.cfg-x', ov), f = $('iframe', ov); if (document.activeElement !== x && document.activeElement !== f) { e.preventDefault(); x.focus(); } } };
  function close() { if (!ov) return; const o = ov; ov = null; document.removeEventListener('keydown', key, true); o.classList.add('cfg-closing'); setTimeout(() => o.remove(), 170); if (last && last.isConnected && last.focus) try { last.focus({preventScroll: true}); } catch (e) {} }
  function open(k) {
    k = /^(terminos|privacidad|pagos|riesgo)$/.test(k) ? k : 'terminos'; if (ov) { $('.vlg-out', ov).href = url(k); try { $('iframe', ov).contentWindow.location.hash = k; } catch (e) {} return; } // ya abierta: solo salta a esa parte
    last = document.activeElement;
    ov = document.createElement('div'); ov.className = 'cfg-overlay vlg-ov';
    ov.innerHTML = `<div class="cfg-dlg vlg" role="dialog" aria-modal="true" aria-label="Términos y privacidad"><div class="cfg-head"><strong>Términos y privacidad</strong><span class="cfg-sp"></span><a class="vlg-out" href="${url(k)}" target="_blank" rel="noopener">Abrir aparte</a><button class="cfg-x" type="button" aria-label="Cerrar">✕</button></div>
      <div class="vlg-b" aria-busy="true"><iframe title="Términos y privacidad" src="${url(k, true)}"></iframe></div></div>`;
    const f = $('iframe', ov), b = $('.vlg-b', ov); f.addEventListener('load', () => { b.removeAttribute('aria-busy'); try { f.contentWindow.addEventListener('keydown', key, true); } catch (e) {} });
    ov.addEventListener('click', e => { if (e.target === ov || e.target.closest('.cfg-x')) close(); });
    document.body.appendChild(ov); document.addEventListener('keydown', key, true); $('.cfg-x', ov).focus({preventScroll: true});
  }
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('[data-legal]'); if (b) { e.preventDefault(); e.stopPropagation(); open(b.dataset.legal); return; }
    const l = e.target.closest && e.target.closest('[data-vx-lang]'); if (l && l.dataset.vxLang !== window.VXLang && window.VXSetLang) { lang(l.dataset.vxLang); VXSetLang(l.dataset.vxLang); }
  }, true);
  function lang(v) { document.querySelectorAll('[data-vx-lang]').forEach(x => { const on = x.dataset.vxLang === (v || window.VXLang || 'es'); x.classList.toggle('on', on); x.setAttribute('aria-checked', String(on)); }); }
  lang();
  window.CCTLegal = {open, close, accept: () => `<p class="vlg-ok">Al continuar aceptas los <button type="button" data-legal="terminos">Términos de uso</button> y el <button type="button" data-legal="privacidad">Aviso de privacidad</button>.</p>`};
})();
