/* VORTEX · Opacidad de TODA la app. Vive dentro de la paleta: al elegir un color sale ahí mismo su opacidad (colorpick.js y las paletas de los dibujos).
   html   → la regla: marcas finas que ganan fuerza hasta el cursor, con su porcentaje en el mismo campo. Se arrastra o se escribe.
   swatch → lo que se ve en la fila: solo el cuadrito del color (partido a la mitad si no es 100 %, con su número en tenue).
   chip   → una opacidad que no es de un color en particular: un botón con el porcentaje, que abre la misma regla.
   Por debajo siempre hay un input range con los data-* de cada ventana: quien lo escuchaba no se entera del cambio.
   Opciones: {v, min, max, step, c, inv, attrs, label}   c = color · inv = transparencia (100 = invisible) */
(function (root) {
  'use strict';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), r3 = v => Math.round(v * 1e3) / 1e3;
  /* p: lugar del planeta (0–1) · a: qué tan opaco se pinta (0–1; arriba de 100 % ya es sólido) */
  const calc = (v, min, max, inv) => ({p: r3(max > min ? clamp((v - min) / (max - min), 0, 1) : 0), a: r3(clamp(inv ? 1 - v / 100 : v / 100, 0, 1))});
  /* Un ajuste numérico, ¿es una opacidad? Los scripts de la comunidad también la llaman «opacity» o «transparency» */
  const RE = /\bopacidad|\bopacity|\btransparen|\btransp\b/i, INV = /\btransp/i;
  function match(i, v) {
    if (!i || (i.type !== 'int' && i.type !== 'float') || (i.options && i.options.length) || !RE.test(i.title || '')) return null;
    const min = i.min != null ? +i.min : 0, max = i.max != null ? +i.max : 100, n = +v;
    if (i.type === 'float' && i.max == null) return null; // un decimal sin tope puede ir de 0 a 1
    if (!(max > min) || max < 10 || max > 400 || !Number.isFinite(n) || n < min || n > max) return null; // 0–1, sin tope claro o fuera de rango: se queda la caja de número
    return {min, max, step: i.step || 1, inv: INV.test(i.title)};
  }
  /* Un color casi negro no se ve en oscuro ni uno casi blanco en claro: la regla lo aclara u oscurece (el dibujo usa siempre el color tal cual) */
  const tono = c => { const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})/i.exec(c || ''); if (!m) return ''; const l = (.2126 * parseInt(m[1], 16) + .7152 * parseInt(m[2], 16) + .0722 * parseInt(m[3], 16)) / 255; return l < .2 ? 'lo' : l > .8 ? 'hi' : ''; };
  function html(o) {
    const min = o.min != null ? +o.min : 0, max = o.max != null ? +o.max : 100, v = clamp(+o.v || 0, min, max), k = calc(v, min, max, o.inv), lb = o.label || 'Opacidad';
    return `<span class="vxo" style="--c:${esc(o.c || 'var(--accent)')};--vp:${k.p};--va:${k.a}" data-tono="${tono(o.c)}"${o.inv ? ' data-inv' : ''}><span class="vxo-t"><i class="vxo-r"><i></i></i>${max > 100 ? `<i class="vxo-m" style="--m:${r3((100 - min) / (max - min))}"></i>` : ''}<i class="vxo-k"></i><input type="range" min="${min}" max="${max}" step="${o.step || 1}" value="${v}" ${o.attrs || ''} aria-label="${esc(lb)}" aria-valuetext="${v} %"></span><label class="vxo-n"><input type="text" inputmode="numeric" maxlength="4" value="${v}" aria-label="${esc(lb)} en porcentaje"><em>%</em></label></span>`;
  }
  const src = o => `<input type="range" hidden min="${o.min != null ? o.min : 0}" max="${o.max != null ? o.max : 100}" step="${o.step || 1}" value="${o.v}" ${o.attrs || ''} data-lb="${esc(o.label || 'Opacidad')}"${o.inv ? ' data-inv' : ''}>`;
  function swatch(o, color) { // color: atributos del input color · o.v null = color sin opacidad
    const a = o.v == null ? 1 : calc(+o.v, +(o.min || 0), +(o.max || 100), o.inv).a;
    return `<span class="vxs" style="--c:${esc(o.c)};--va:${a}"${a < 1 ? ' data-t' : ''}>${o.v == null ? '' : `<em>${a < 1 ? o.v + ' %' : ''}</em>`}<span class="vxs-b"><input type="color" value="${esc(o.c)}" ${color}></span>${o.v == null ? '' : src(o)}</span>`;
  }
  const chip = o => `<span class="vxv" style="--c:${esc(o.c || 'var(--accent)')}"><button type="button"${o.id ? ` id="${esc(o.id)}"` : ''} aria-haspopup="dialog" aria-label="${esc(o.label || 'Opacidad')}">${o.v} %</button>${src(o)}</span>`;
  /* La opacidad que va con ese elemento: el range escondido de su cuadrito o de su botón */
  const of = el => { const w = el && el.closest('.vxs,.vxv'); return w ? w.querySelector('input[type=range][hidden]') : null; };
  const api = {html, swatch, chip, of, match, calc, tono};
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
  root.CCTOpa = api;

  function look(i) { // el cuadrito y el botón enseñan el valor de su range
    const w = i.closest('.vxs,.vxv'), v = +i.value; if (!w) return; if (w.matches('.vxv')) { w.querySelector('button').textContent = v + ' %'; return; }
    const a = calc(v, +i.min, +i.max, i.dataset.inv !== undefined).a; w.style.setProperty('--va', a); w.toggleAttribute('data-t', a < 1); w.querySelector('em').textContent = a < 1 ? v + ' %' : '';
  }
  /* Escribe en el range escondido y avisa a su ventana. Si otro color comparte ese ajuste, se pone igual */
  api.put = (i, v, end) => { i.value = v; look(i); if (i.dataset.k && !i.dataset.part) { const box = i.closest('.cfg-dlg,.ac-w'); if (box) box.querySelectorAll('input[type=range][hidden]').forEach(x => { if (x !== i && x.dataset.k === i.dataset.k) { x.value = i.value; look(x); } }); } i.dispatchEvent(new Event(end ? 'change' : 'input', {bubbles: true})); };
  const isR = t => t && t.type === 'range' && t.closest && t.closest('.vxo'), isN = t => t && t.closest && t.closest('.vxo-n');
  function paint(box, i) {
    const v = +i.value, k = calc(v, +i.min, +i.max, box.dataset.inv !== undefined); box.style.setProperty('--vp', k.p); box.style.setProperty('--va', k.a);
    i.setAttribute('aria-valuetext', v + ' %'); const n = box.querySelector('.vxo-n input'); if (n && n !== document.activeElement) n.value = v;
  }
  let held = null, last = null;
  document.addEventListener('pointerdown', e => { if (isR(e.target) && !(e.button > 0)) { held = e.target; last = null; if (isN(document.activeElement)) document.activeElement.blur(); held.closest('.vxo').classList.add('drag'); } }, true);
  const up = () => { if (!held) return; const b = held.closest('.vxo'); if (b) b.classList.remove('drag'); held = null; };
  for (const ev of ['pointerup', 'pointercancel']) addEventListener(ev, up, true); addEventListener('blur', up); // sin captura: solo cuando la ventana pierde el foco, no cuando lo pierde un campo
  document.addEventListener('input', e => {
    const t = e.target; if (isN(t)) { e.stopPropagation(); return; } // mientras se escribe no se aplica nada a medias
    if (t.type === 'color') { recolor(t); return; }
    if (!isR(t)) return; const box = t.closest('.vxo');
    if (held === t) { // imán suave en 0, 25, 50, 75 y 100 (solo arrastrando; con el teclado o escribiendo se elige cualquier valor)
      const v = +t.value, q = Math.round(v / 25) * 25, near = Math.abs(v - q) <= Math.max(1, (t.max - t.min) * .02) && q >= +t.min && q <= +t.max;
      if (near && v !== q) t.value = q; const s = near ? q : null; if (s !== null && s !== last && last !== undefined) { try { if (matchMedia('(pointer:coarse)').matches && navigator.vibrate) navigator.vibrate(5); } catch (er) {} } last = s;
    }
    paint(box, t);
  }, true);
  document.addEventListener('change', e => {
    const t = e.target; if (t.type === 'color') { recolor(t); return; } if (isR(t)) { paint(t.closest('.vxo'), t); return; } if (!isN(t)) return;
    e.stopPropagation(); const i = t.closest('.vxo').querySelector('input[type=range]'), n = parseFloat(String(t.value).replace(',', '.').replace(/[^\d.-]/g, ''));
    if (!Number.isFinite(n)) { t.value = i.value; return; } put(i, n); t.value = i.value;
  }, true);
  function put(i, n) { const v0 = i.value; i.value = clamp(n, +i.min, +i.max); if (i.value === v0) return; i.dispatchEvent(new Event('input', {bubbles: true})); i.dispatchEvent(new Event('change', {bubbles: true})); }
  document.addEventListener('focusin', e => { if (isN(e.target)) e.target.select(); });
  document.addEventListener('keydown', e => {
    const t = e.target; if (!isN(t)) return; const i = t.closest('.vxo').querySelector('input[type=range]');
    if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); t.blur(); }
    else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); e.stopPropagation(); put(i, +i.value + (e.key === 'ArrowUp' ? 1 : -1) * (e.shiftKey ? 10 : +i.step || 1)); t.value = i.value; }
  }, true);
  function recolor(t) { const w = t.closest('.vxs'); if (w) w.style.setProperty('--c', t.value); }
  api.color = (box, c) => { box.style.setProperty('--c', c); box.dataset.tono = tono(c); };
})(typeof self !== 'undefined' ? self : this);
