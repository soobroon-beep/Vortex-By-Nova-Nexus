/* VORTEX · Cambios en vivo: un color, una opacidad o un grosor no salta en el gráfico, se desliza hasta su valor nuevo.
   Cada cosa que se está cambiando (velas y fondo, un dibujo, un indicador…) es una pista: guarda lo que se VE ahora y persigue lo que está guardado. Los datos cambian al instante;
   solo el trazo va un paso atrás, así que guardar, cancelar y deshacer no saben nada de esto. Al alcanzarlo (≈0.4 s) la pista se borra y el gráfico vuelve a su dibujo normal: en reposo no cuesta nada.
   VXLive.run(id, desde, leer)   desde = objeto plano con lo que se ve · leer() = lo que debe verse
   VXLive.get(id)                lo que toca pintar en este cuadro (null si no se está moviendo) */
(function (root) {
  'use strict';
  const TAU = 95; // milisegundos: qué tan rápido alcanza (más grande = más lento)
  function parse(c) { let m = /^#([0-9a-f]{6})([0-9a-f]{2})?$/i.exec(c || ''); if (m) { const n = parseInt(m[1], 16); return [n >> 16, n >> 8 & 255, n & 255, m[2] ? parseInt(m[2], 16) / 255 : 1]; }
    m = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+)\s*)?\)$/i.exec(c || ''); return m ? [+m[1], +m[2], +m[3], m[4] === undefined ? 1 : +m[4]] : null; }
  const h2 = v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  const hex = c => '#' + h2(c[0]) + h2(c[1]) + h2(c[2]) + (c[3] < .998 ? h2(c[3] * 255) : ''), rgba = c => `rgba(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])},${c[3].toFixed(3)})`;
  /* Un paso hacia el valor: colores y números se deslizan; lo demás (textos, vacíos) cambia directo. Devuelve [valor para seguir, valor para pintar, ¿llegó?] */
  function step(st, to, k) {
    if (typeof to === 'number') { const a = typeof st === 'number' ? st : to, v = a + (to - a) * k, ok = Math.abs(to - v) <= Math.max(.002, Math.abs(to) * .002); return ok ? [to, to, true] : [v, v, false]; }
    const b = parse(to), a = Array.isArray(st) ? st : parse(st); if (!a || !b) return [b || to, to, true];
    const v = a.map((x, i) => x + (b[i] - x) * k), ok = v.every((x, i) => Math.abs(b[i] - x) <= (i < 3 ? .8 : .004)); return ok ? [b, to, true] : [v, /^#/.test(to) ? hex(v) : rgba(v), false];
  }
  const T = new Map(); let raf = 0, last = 0, lento = false, host = null;
  const still = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches || document.hidden; } catch (e) { return true; } };
  function tick(now) {
    // un tropiezo suelto no hace brincar el color; en un equipo lento de verdad se avanza lo que corresponde y dura lo mismo
    raf = 0; const d = now - last, dt = Math.min(lento && d > 64 ? 250 : 64, Math.max(4, d)); lento = d > 64; last = now; const k = 1 - Math.exp(-dt / TAU);
    for (const [id, t] of T) { let to; try { to = t.read(); } catch (e) { to = null; } if (!to) { T.delete(id); continue; } let fin = true; const out = {}; for (const q of Object.keys(to)) { const r = step(q in t.st ? t.st[q] : to[q], to[q], k); t.st[q] = r[0]; out[q] = r[1]; if (!r[2]) fin = false; } t.out = out; if (fin) { T.delete(id); if (t.end) t.end(); } }
    if (host) host(); if (T.size) raf = requestAnimationFrame(tick);
  }
  function run(id, from, read, end) {
    if (!from || still()) { const t = T.get(id); if (t) { T.delete(id); if (t.end) t.end(); } if (end) end(); return; }
    const t = T.get(id); if (t) { t.read = read; if (end) t.end = end; } else T.set(id, {st: Object.assign({}, from), out: Object.assign({}, from), read, end}); // si ya venía moviéndose, sigue desde donde va
    if (!raf) { lento = false; last = performance.now(); raf = requestAnimationFrame(tick); }
  }
  const api = {run, get: id => { const t = T.get(id); return t ? t.out : null; }, on: id => id ? T.has(id) : T.size > 0, stop: id => T.delete(id), init: f => { host = f; }, parse, hex, rgba, step};
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.VXLive = api;
})(typeof self !== 'undefined' ? self : this);
