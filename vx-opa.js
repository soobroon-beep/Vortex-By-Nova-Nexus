/* VORTEX · Control de opacidad de TODA la app. El color viaja como la cola de un cometa sobre un cielo de estrellas: mientras más opaco, más las tapa.
   El planeta de la punta lleva el color con su opacidad real y al lado está el porcentaje, que también se escribe.
   Mientras se arrastra sale la lente: el mismo color en grande, con su órbita llena hasta ese porcentaje.
   Por debajo sigue siendo un input range normal con los mismos data-* de antes: quien lo escuchaba no se entera del cambio.
   CCTOpa.html({v, min, max, step, c, inv, attrs, label, cf})   c = color · inv = transparencia (100 = invisible) · cf = data-k del color que lo pinta */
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
  function html(o) {
    const min = o.min != null ? +o.min : 0, max = o.max != null ? +o.max : 100, v = clamp(+o.v || 0, min, max), k = calc(v, min, max, o.inv), lb = o.label || 'Opacidad';
    return `<span class="vxo" style="--c:${esc(o.c || 'var(--accent)')};--p:${k.p};--a:${k.a}"${o.inv ? ' data-inv' : ''}${o.cf ? ` data-cf="${esc(o.cf)}"` : ''}><span class="vxo-t"><i class="vxo-f"></i>${max > 100 ? `<i class="vxo-m" style="--m:${r3((100 - min) / (max - min))}"></i>` : ''}<i class="vxo-k"></i><input type="range" min="${min}" max="${max}" step="${o.step || 1}" value="${v}" ${o.attrs || ''} aria-label="${esc(lb)}" aria-valuetext="${v} %"></span><label class="vxo-n"><input type="text" inputmode="numeric" maxlength="4" value="${v}" aria-label="${esc(lb)} en porcentaje"><em>%</em></label></span>`;
  }
  const api = {html, match, calc};
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
  root.CCTOpa = api;

  const isR = t => t && t.type === 'range' && t.closest && t.closest('.vxo'), isN = t => t && t.closest && t.closest('.vxo-n');
  function paint(box, i) {
    const v = +i.value, k = calc(v, +i.min, +i.max, box.dataset.inv !== undefined); box.style.setProperty('--p', k.p); box.style.setProperty('--a', k.a);
    i.setAttribute('aria-valuetext', v + ' %'); const n = box.querySelector('.vxo-n input'); if (n && n !== document.activeElement) n.value = v;
    if (lens && lens.i === i) lensSet();
  }
  /* ── Lente ── */
  let lens = null, held = null, last = null;
  function lensOn(i) {
    if (lens) lensOff(true); const box = i.closest('.vxo'), el = document.createElement('div'); el.className = 'vxo-lens'; el.setAttribute('aria-hidden', 'true');
    el.innerHTML = '<div><span class="vxo-o"><i class="vxo-pl"></i><i class="vxo-arc"></i><i class="vxo-sat"><b></b></i></span><em></em></div>'; el.style.setProperty('--c', getComputedStyle(box).getPropertyValue('--c'));
    document.body.appendChild(el); lens = {i, box, el, t: el.querySelector('em'), r: i.getBoundingClientRect()}; lensSet(); requestAnimationFrame(() => { if (lens && lens.el === el) el.classList.add('on'); });
  }
  function lensSet() { // solo transform: la caja se midió una vez al empezar
    const {box, el, t, r, i} = lens, p = +box.style.getPropertyValue('--p'), W = 104, H = 128, x = clamp(r.left + 9 + p * (r.width - 18) - W / 2, 8, innerWidth - W - 8), up = r.top - H - 12 >= 8;
    el.style.transform = `translate3d(${x.toFixed(1)}px,${Math.round(up ? r.top - H - 12 : r.bottom + 12)}px,0)`; el.style.setProperty('--q', +i.max > 100 ? p : i.value / 100); el.style.setProperty('--a', box.style.getPropertyValue('--a')); t.textContent = i.value + ' %';
  }
  function lensOff(now) { if (!lens) return; const e = lens.el; lens = null; e.classList.remove('on'); if (now) e.remove(); else setTimeout(() => e.remove(), 220); }

  document.addEventListener('pointerdown', e => { if (isR(e.target) && !(e.button > 0)) { held = e.target; last = null; if (isN(document.activeElement)) document.activeElement.blur(); held.closest('.vxo').classList.add('drag'); } }, true);
  const up = () => { if (!held) return; const b = held.closest('.vxo'); if (b) b.classList.remove('drag'); held = null; lensOff(); };
  for (const ev of ['pointerup', 'pointercancel']) addEventListener(ev, up, true); addEventListener('blur', up); // sin captura: solo cuando la ventana pierde el foco, no cuando lo pierde un campo
  document.addEventListener('scroll', () => { if (lens) lensOff(); }, true); // se desplazó la ventana en vez de mover la opacidad
  document.addEventListener('input', e => {
    const t = e.target; if (isN(t)) { e.stopPropagation(); return; } // mientras se escribe no se aplica nada a medias
    if (t.type === 'color') { recolor(t); return; }
    if (!isR(t)) return; const box = t.closest('.vxo');
    if (held === t) { // imán suave en 0, 25, 50, 75 y 100 (solo arrastrando; con el teclado o escribiendo se elige cualquier valor)
      const v = +t.value, q = Math.round(v / 25) * 25, near = Math.abs(v - q) <= Math.max(1, (t.max - t.min) * .02) && q >= +t.min && q <= +t.max;
      if (near && v !== q) t.value = q; const s = near ? q : null; if (s !== null && s !== last && last !== undefined) { try { if (matchMedia('(pointer:coarse)').matches && navigator.vibrate) navigator.vibrate(5); } catch (er) {} } last = s;
      if (!lens || lens.i !== t) lensOn(t);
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
  function recolor(t) { // cambió el color de al lado: el cometa y el planeta lo toman al momento
    if (t.hasAttribute('data-native')) return; const row = t.closest('.cfg-cell,.cfg-ctls'), own = row && row.querySelector('.vxo:not([data-cf])'); if (own) own.style.setProperty('--c', t.value);
    const k = t.dataset.k; if (k) document.querySelectorAll('.vxo[data-cf]').forEach(b => { if (b.dataset.cf === k) b.style.setProperty('--c', t.value); });
  }
})(typeof self !== 'undefined' ? self : this);
