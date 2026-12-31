/* VORTEX · brillo de lo Pro bloqueado. La función se ve como cualquier otra; al acercar el mouse se enciende su borde del lado por donde llega el cursor.
   Qué está bloqueado lo decide plans.js (clase gx-lock); aquí solo se dibuja la luz. Con el mouse quieto, o sin nada bloqueado a la vista, no cuesta nada. */
(function (root) {
  'use strict';
  const REACH = {icon: 40, card: 56, rail: 26}, FOLLOW = 85; // a cuántos px empieza a encender (rail: la barra derecha, con iconos muy juntos, para que mande el que tienes debajo) · ms que tarda la luz en alcanzar al cursor
  const away = (r, x, y) => Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom)); // px del cursor al borde (0 = encima)
  const power = (d, reach) => { const k = 1 - d / reach; return k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k); }; // crece poco a poco al acercarse
  const angle = (r, x, y) => Math.atan2(x - (r.left + r.right) / 2, (r.top + r.bottom) / 2 - y) * 180 / Math.PI; // 0° = arriba, como en CSS
  const turn = (from, to) => { const d = (to - from) % 360; return d > 180 ? d - 360 : d < -180 ? d + 360 : d; }; // el giro corto: nunca da la vuelta entera
  if (typeof module !== 'undefined' && module.exports) module.exports = {away, power, angle, turn, REACH};
  if (typeof document === 'undefined') return;

  const locked = document.getElementsByClassName('gx-lock'), CAT = '.ib-cats [data-ibcat="pro"]', lit = new Map(), far = new WeakMap(); // locked es una lista viva: si está vacía se sale sin medir
  const still = matchMedia('(prefers-reduced-motion: reduce)'), calm = () => still.matches || document.documentElement.classList.contains('vx-lite');
  let at = null, raf = 0, last = 0, tapT = 0;
  const catLocked = () => { const c = document.querySelector(CAT), t = document.body.dataset.tier; return c && t !== 'plus' && t !== 'infinity' ? c : null; };
  const glow = el => { let g = el.querySelector(':scope > vx-glow'); if (!g) { g = document.createElement('vx-glow'); g.setAttribute('aria-hidden', 'true'); g.appendChild(document.createElement('vx-ring')); el.appendChild(g); } return g; };
  function off(el) { const g = el.querySelector(':scope > vx-glow'); if (g) { g.style.opacity = '0'; g.classList.remove('all'); } lit.delete(el); }
  function frame(now) {
    raf = 0; const dt = Math.min(50, now - last || 16); last = now;
    if (!at) { [...lit.keys()].forEach(off); return; }
    const els = [...locked], cat = locked.length || lit.size ? catLocked() : null, on = []; if (cat) els.push(cat);
    for (const el of els) { // primero se mide todo y después se escribe
      const f = far.get(el); if (f && now < f.t && Math.hypot(at.x - f.x, at.y - f.y) < f.d) continue;
      const r = el.getBoundingClientRect(); if (!r.width || !r.height) { far.set(el, {t: now + 300, x: at.x, y: at.y, d: Infinity}); continue; }
      const d = away(r, at.x, at.y); if (d > 160) { far.set(el, {t: now + 400, x: at.x, y: at.y, d: d - 100}); continue; } // lo lejano no se vuelve a medir hasta que el cursor avance lo suficiente para llegar
      far.delete(el); const p = power(d, el.classList.contains('rr-btn') ? REACH.rail : r.width > 170 ? REACH.card : REACH.icon); if (p) on.push([el, r, p]);
    }
    const keep = new Set(on.map(o => o[0])); for (const el of [...lit.keys()]) if (!keep.has(el)) off(el);
    let busy = false; const snap = calm();
    for (const [el, r, p] of on) {
      const to = angle(r, at.x, at.y), s = lit.get(el), a = s && !snap ? s.a + turn(s.a, to) * (1 - Math.exp(-dt / FOLLOW)) : to, g = glow(el), st = g.style; if (!s) void g.offsetWidth; // recién creado: que la luz entre poco a poco
      lit.set(el, {a}); if (Math.abs(turn(a, to)) > .4) busy = true;
      st.setProperty('--ga', a.toFixed(1) + 'deg'); st.setProperty('--gx', Math.max(0, Math.min(100, (at.x - r.left) / r.width * 100)).toFixed(1) + '%'); st.setProperty('--gy', Math.max(0, Math.min(100, (at.y - r.top) / r.height * 100)).toFixed(1) + '%');
      st.opacity = p.toFixed(3); g.classList.toggle('all', still.matches);
    }
    if (busy) next();
  }
  const next = () => { if (!raf) raf = requestAnimationFrame(frame); };
  const leave = () => { at = null; if (lit.size) next(); };
  const move = e => { if (e.pointerType === 'touch') return; if (!locked.length && !lit.size) return; if (e.buttons) { if (at) leave(); return; } at = {x: e.clientX, y: e.clientY}; next(); }; // arrastrando el gráfico o una moneda no se enciende nada
  addEventListener('pointermove', move, {passive: true, capture: true});
  addEventListener('pointerdown', e => { if (e.pointerType !== 'touch' || !locked.length) return; at = {x: e.clientX, y: e.clientY}; next(); clearTimeout(tapT); tapT = setTimeout(leave, 620); }, {passive: true, capture: true}); // celular y tablet: un destello al tocar
  addEventListener('scroll', () => { if (at) next(); }, {passive: true, capture: true});
  document.documentElement.addEventListener('pointerleave', e => { if (e.pointerType !== 'touch') leave(); }); addEventListener('blur', leave);
  document.addEventListener('focusin', e => { const el = e.target.closest && e.target.closest('.gx-lock'); if (!el || !e.target.matches(':focus-visible')) return; const g = glow(el); void g.offsetWidth; g.classList.add('all'); g.style.opacity = '1'; }); // con el teclado: el borde completo
  document.addEventListener('focusout', e => { const el = e.target.closest && e.target.closest('.gx-lock'); if (el && !lit.has(el)) off(el); });
  root.CCTProGlow = {lit: () => lit.size, busy: () => !!raf};
})(typeof window !== 'undefined' ? window : globalThis);
