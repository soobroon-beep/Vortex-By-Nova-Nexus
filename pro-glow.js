/* VORTEX · brillo de lo Pro bloqueado. La función se ve como cualquier otra; al acercar el mouse se enciende su borde del lado por donde llega el cursor.
   Qué está bloqueado lo decide plans.js (clase gx-lock); aquí solo se dibuja la luz. Con el mouse quieto, o sin nada bloqueado a la vista, no cuesta nada. */
(function (root) {
  'use strict';
  /* Dos formas: en botones y tarjetas se enciende el borde (vx-ring). En las barras de iconos no hay marco: la luz tiñe el propio trazo del icono y, en la barra derecha de PC, corre por la orilla de la barra (vx-beam). */
  const REACH = {icon: 40, card: 56, rail: 26}, FOLLOW = 85; // a cuántos px empieza a encender (rail: la barra derecha, con iconos muy juntos, para que mande el que tienes debajo) · ms que tarda la luz en alcanzar al cursor
  const away = (r, x, y) => Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom)); // px del cursor al borde (0 = encima)
  const power = (d, reach) => { const k = 1 - d / reach; return k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k); }; // crece poco a poco al acercarse
  const angle = (r, x, y) => Math.atan2(x - (r.left + r.right) / 2, (r.top + r.bottom) / 2 - y) * 180 / Math.PI; // 0° = arriba, como en CSS
  const turn = (from, to) => { const d = (to - from) % 360; return d > 180 ? d - 360 : d < -180 ? d + 360 : d; }; // el giro corto: nunca da la vuelta entera
  if (typeof module !== 'undefined' && module.exports) module.exports = {away, power, angle, turn, REACH};
  if (typeof document === 'undefined') return;

  const locked = document.getElementsByClassName('gx-lock'), CAT = '.ib-cats [data-ibcat="pro"]', BARS = '#rightRail,#tabDock,.bottom-nav', ink = new Map(), lit = new Map(), far = new WeakMap(); // locked es una lista viva: si está vacía se sale sin medir
  const still = matchMedia('(prefers-reduced-motion: reduce)'), calm = () => still.matches || document.documentElement.classList.contains('vx-lite');
  let at = null, raf = 0, last = 0, tapT = 0, ids = 0, beam = null, foc = null;
  const catLocked = () => { const c = document.querySelector(CAT), t = document.body.dataset.tier; return c && t !== 'plus' && t !== 'infinity' ? c : null; };
  const glow = el => { let g = el.querySelector(':scope > vx-glow'); if (!g) { g = document.createElement('vx-glow'); g.setAttribute('aria-hidden', 'true'); g.appendChild(document.createElement('vx-ring')); el.appendChild(g); } return g; };
  /* Trazo del icono: un degradado propio por botón, en las coordenadas del dibujo. Con p = 0 es idéntico al color normal, así entra y sale sin brincos */
  const art = el => [...el.querySelectorAll('svg')].find(s => !s.closest('vx-glow') && s.getBoundingClientRect().width);
  function inkOn(el) {
    const old = el.querySelector(':scope > vx-glow'); let g = old && old.classList.contains('ink') ? old : null;
    if (!g) { if (old) old.remove(); const id = 'pgInk' + ++ids; g = document.createElement('vx-glow'); g.className = 'ink'; g.setAttribute('aria-hidden', 'true'); g.innerHTML = `<svg width="0" height="0"><radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="12" cy="12" r="17"><stop offset="0"/><stop offset=".26"/><stop offset=".5"/><stop offset=".74"/><stop offset="1"/></radialGradient></svg>`; el.appendChild(g); el.style.setProperty('--pg-ink', `url(#${id})`); }
    el.classList.add('pg-ink'); return {g, rg: g.querySelector('radialGradient'), p: 0, to: 0, x: 12, y: 12};
  }
  function inkFrame(now, dt, on) { // on: [botón, medida, fuerza]; devuelve si todavía hay algo moviéndose
    const want = new Map(on.map(o => [o[0], o])); let busy = false, top = 0, rail = null; const soft = calm() ? 1 : 1 - Math.exp(-dt / 70), fade = calm() ? 1 : 1 - Math.exp(-dt / 110);
    for (const [el] of want) if (!ink.has(el)) ink.set(el, inkOn(el));
    const seen = [...ink].map(([el, s]) => { const a = want.has(el) && el.isConnected ? art(el) : null; return [el, s, a && a.getBoundingClientRect(), a && a.viewBox.baseVal]; });
    for (const [el, s, r, vb] of seen) {
      const o = want.get(el); s.to = o ? o[2] : 0;
      if (r && r.width) { const w = vb && vb.width || 24, h = vb && vb.height || 24, c = foc === el || !at, tx = c ? w / 2 : (at.x - r.left) / r.width * w, ty = c ? h / 2 : (at.y - r.top) / r.height * h, k = s.p < .02 ? 1 : soft; s.x += (tx - s.x) * k; s.y += (ty - s.y) * k; if (Math.hypot(tx - s.x, ty - s.y) > .08) busy = true; }
      s.p += (s.to - s.p) * fade; if (Math.abs(s.to - s.p) < .008) s.p = s.to; else busy = true;
      if (!s.p && !s.to) { el.classList.remove('pg-ink'); ink.delete(el); continue; }
      s.rg.setAttribute('cx', s.x.toFixed(2)); s.rg.setAttribute('cy', s.y.toFixed(2)); el.style.setProperty('--pg-p', s.p.toFixed(3));
      if (el.parentElement && el.parentElement.id === 'rightRail') { rail = el.parentElement; top = Math.max(top, s.p); }
    }
    if (rail && !(beam && beam.el.isConnected)) { const b = document.createElement('vx-beam'); b.setAttribute('aria-hidden', 'true'); rail.appendChild(b); beam = {el: b, y: null}; }
    if (beam) { const R = rail && rail.getBoundingClientRect(), f = foc && rail && foc.parentElement === rail ? foc.getBoundingClientRect() : null;
      if (R && (f || at)) { const ty = (f ? (f.top + f.bottom) / 2 : at.y) - R.top; beam.y = beam.y == null || !beam.p ? ty : beam.y + (ty - beam.y) * soft; if (Math.abs(ty - beam.y) > .4) busy = true; beam.el.style.setProperty('--by', beam.y.toFixed(1) + 'px'); }
      if (beam.p !== top) { beam.p = top; beam.el.style.opacity = top.toFixed(3); } }
    return busy;
  }
  function off(el) { const g = el.querySelector(':scope > vx-glow'); if (g) { g.style.opacity = '0'; g.classList.remove('all'); } lit.delete(el); }
  function frame(now) {
    raf = 0; const dt = Math.min(50, now - last || 16); last = now;
    if (!at && !foc) { [...lit.keys()].forEach(off); if (ink.size && inkFrame(now, dt, [])) next(); return; }
    const els = [...locked], cat = locked.length || lit.size ? catLocked() : null, on = [], bars = []; if (cat) els.push(cat);
    if (foc && locked.length && foc.classList.contains('gx-lock')) bars.push([foc, null, 1]);
    if (at) for (const el of els) { if (el === foc && el.closest(BARS)) continue; // primero se mide todo y después se escribe
      const f = far.get(el); if (f && now < f.t && Math.hypot(at.x - f.x, at.y - f.y) < f.d) continue;
      const r = el.getBoundingClientRect(); if (!r.width || !r.height) { far.set(el, {t: now + 300, x: at.x, y: at.y, d: Infinity}); continue; }
      const d = away(r, at.x, at.y); if (d > 160) { far.set(el, {t: now + 400, x: at.x, y: at.y, d: d - 100}); continue; } // lo lejano no se vuelve a medir hasta que el cursor avance lo suficiente para llegar
      far.delete(el); const bar = el.closest(BARS), p = power(d, bar ? REACH.rail : r.width > 170 ? REACH.card : REACH.icon); if (p) (bar ? bars : on).push([el, r, p]);
    }
    const keep = new Set(on.map(o => o[0])); for (const el of [...lit.keys()]) if (!keep.has(el)) off(el);
    let busy = false; const snap = calm();
    for (const [el, r, p] of on) {
      const to = angle(r, at.x, at.y), s = lit.get(el), a = s && !snap ? s.a + turn(s.a, to) * (1 - Math.exp(-dt / FOLLOW)) : to, g = glow(el), st = g.style; if (!s) void g.offsetWidth; // recién creado: que la luz entre poco a poco
      lit.set(el, {a}); if (Math.abs(turn(a, to)) > .4) busy = true;
      st.setProperty('--ga', a.toFixed(1) + 'deg'); st.setProperty('--gx', Math.max(0, Math.min(100, (at.x - r.left) / r.width * 100)).toFixed(1) + '%'); st.setProperty('--gy', Math.max(0, Math.min(100, (at.y - r.top) / r.height * 100)).toFixed(1) + '%');
      st.opacity = p.toFixed(3); g.classList.toggle('all', still.matches);
    }
    if ((bars.length || ink.size) && inkFrame(now, dt, bars)) busy = true;
    if (busy) next();
  }
  const next = () => { if (!raf) raf = requestAnimationFrame(frame); };
  const leave = () => { at = null; if (lit.size || ink.size) next(); };
  const move = e => { if (e.pointerType === 'touch') return; if (!locked.length && !lit.size && !ink.size) return; if (e.buttons) { if (at) leave(); return; } at = {x: e.clientX, y: e.clientY}; next(); }; // arrastrando el gráfico o una moneda no se enciende nada
  addEventListener('pointermove', move, {passive: true, capture: true});
  addEventListener('pointerdown', e => { if (e.pointerType !== 'touch' || !locked.length) return; at = {x: e.clientX, y: e.clientY}; next(); clearTimeout(tapT); tapT = setTimeout(leave, 620); }, {passive: true, capture: true}); // celular y tablet: un destello al tocar
  addEventListener('scroll', () => { if (at) next(); }, {passive: true, capture: true});
  document.documentElement.addEventListener('pointerleave', e => { if (e.pointerType !== 'touch') leave(); }); addEventListener('blur', leave);
  document.addEventListener('focusin', e => { const el = e.target.closest && e.target.closest('.gx-lock'); if (!el || !e.target.matches(':focus-visible')) return; if (el.closest(BARS)) { foc = el; next(); return; } const g = glow(el); void g.offsetWidth; g.classList.add('all'); g.style.opacity = '1'; }); // con el teclado: el borde completo
  document.addEventListener('focusout', e => { const el = e.target.closest && e.target.closest('.gx-lock'); if (el && el === foc) { foc = null; next(); return; } if (el && !lit.has(el)) off(el); });
  root.CCTProGlow = {lit: () => lit.size + ink.size, busy: () => !!raf};
})(typeof window !== 'undefined' ? window : globalThis);
