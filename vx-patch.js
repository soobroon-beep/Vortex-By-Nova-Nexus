/* VORTEX · Actualizar una caja SIN volver a crearla (nada de parpadeos).
   Antes, al elegir un color o una opción, el menú se borraba y se armaba otra vez: se veía un destello, se perdía el foco y se repetía su animación de entrada.
   VXPatch(caja, html) compara lo que hay con lo que debe haber y solo toca lo que cambió: los mismos botones siguen ahí, y un cambio de color o de estado corre con su transición.
   Lo que aparece nuevo (una paleta que se despliega) entra suave: clase vxp-in, en vx-opa.css. */
(function (root) {
  'use strict';
  const EL = 1, TX = 3, STATE = /^(vxm-|vxp-in$|drag$)/; // clases que pone la animación, no el html
  const skip = new Set(['class', 'style', 'value', 'title', 'checked', 'disabled', 'selected', 'hidden', 'open', 'aria-label', 'aria-pressed', 'aria-expanded', 'aria-checked', 'aria-selected', 'aria-valuetext', 'placeholder', 'd', 'fill', 'stroke']);
  /* Dos elementos son «el mismo» si coinciden en etiqueta y en sus datos fijos (id, data-*, type…), no en su aspecto */
  function sig(e) { let s = e.nodeName; if (e.nodeType === EL) for (const a of e.attributes) if (!skip.has(a.name)) s += '|' + a.name + '=' + a.value; return s; }
  const kind = e => e.nodeName + '.' + (e.nodeType === EL ? (e.getAttribute('class') || '').split(' ')[0] : '');
  function attrs(a, b) {
    for (const x of [...a.attributes]) if (!b.hasAttribute(x.name)) { if (x.name === 'class') { const k = [...a.classList].filter(c => STATE.test(c)); if (k.length) a.className = k.join(' '); else a.removeAttribute('class'); } else a.removeAttribute(x.name); }
    for (const x of b.attributes) {
      if (a.getAttribute(x.name) === x.value) continue;
      if (x.name === 'class') { const k = [...a.classList].filter(c => STATE.test(c)), v = x.value + (k.length ? ' ' + k.join(' ') : ''); if (a.getAttribute('class') !== v) a.setAttribute('class', v); } else a.setAttribute(x.name, x.value);
    }
    if ('value' in b && /^(INPUT|TEXTAREA|SELECT)$/.test(b.nodeName)) { if (a !== document.activeElement || a.type === 'range') { if (/^(checkbox|radio)$/.test(b.type)) a.checked = b.checked; else if (b.nodeName !== 'SELECT' && b.type !== 'file' && a.value !== b.value) a.value = b.value; } }
  }
  function node(a, b) {
    if (a.nodeType !== EL) { if (a.nodeValue !== b.nodeValue) a.nodeValue = b.nodeValue; return; }
    const v = b.nodeName === 'SELECT' ? b.value : null; attrs(a, b); if (b.nodeName !== 'TEXTAREA') kids(a, b); if (v !== null && a !== document.activeElement && a.value !== v) a.value = v;
  }
  function kids(a, b) {
    let at = a.firstChild;
    for (const n of [...b.childNodes]) {
      const s = sig(n); let f = null, q = at, i = 0;
      while (q && i++ < 80) { if (q.nodeType === n.nodeType && sig(q) === s) { f = q; break; } q = q.nextSibling; }
      if (!f && at && at.nodeType === n.nodeType && n.nodeType === EL && kind(at) === kind(n) && !n.id && ![...b.childNodes].some(x => x !== n && sig(x) === sig(at))) f = at; // mismo lugar y mismo tipo, con otro dato
      if (f) { while (at && at !== f) { const x = at.nextSibling; a.removeChild(at); at = x; } node(f, n); at = f.nextSibling; }
      else { const x = document.importNode(n, true); a.insertBefore(x, at); if (x.nodeType === EL && a.isConnected) enter(x); }
    }
    while (at) { const x = at.nextSibling; a.removeChild(at); at = x; }
  }
  function enter(x) { if (!x.matches('.pp-sub,.cp-mine,.cp-op,.vxp')) return; x.classList.add('vxp-in'); setTimeout(() => x.classList.remove('vxp-in'), 320); }
  function patch(el, html) { const t = document.createElement('template'); t.innerHTML = html; kids(el, t.content); return el; }
  root.VXPatch = patch;
})(typeof self !== 'undefined' ? self : this);
