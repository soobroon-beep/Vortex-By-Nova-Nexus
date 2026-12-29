/* VORTEX · Eclipse y amanecer: la animación al cambiar de claro a oscuro.
   Nace en el botón que se tocó: a oscuro, la noche se abre en círculo con su corona de luz y unas estrellas que crecen y se apagan; a claro, amanece con un halo cálido.
   El navegador toma una foto de la app como estaba (View Transitions) y descubre la app YA cambiada debajo de un círculo que crece: la app se acomoda y se dibuja una sola vez,
   y cada cuadro solo mueve un recorte y dos capas. Sin esa función (navegadores viejos) un velo circular cubre, cambia y se aparta.
   Con «reducir movimiento» o la página oculta, el cambio es directo. En modo Ligero no hay estrellas. Quitarlo: borrar este archivo, vx-cielo.css y sus líneas en index.html y sw.js.
   CCTCielo.go({el, light, paint})   el = botón tocado (o null) · light = tema al que se va · paint = aplica el tema (siempre se llama, una vez) */
(function () {
  'use strict';
  const D = document.documentElement, RING = 400, DUR = {n: 900, l: 640}; // RING: radio de la corona dentro de su capa de 1000 px
  let last = null, cur = null;
  addEventListener('pointerdown', e => { last = {x: e.clientX, y: e.clientY, t: performance.now()}; }, {capture: true, passive: true});
  function from(el) { // centro del botón; si no se ve (la barra de la tablet le pasa el toque), donde se tocó; si fue por voz o texto, arriba a la derecha
    if (el) { const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2; if (r.width && x >= 0 && y >= 0 && x <= innerWidth && y <= innerHeight) return {x, y}; }
    if (last && performance.now() - last.t < 900) return {x: last.x, y: last.y};
    return {x: innerWidth * .86, y: innerHeight * .1};
  }
  const layer = c => { const e = document.createElement('div'); e.className = c; e.setAttribute('aria-hidden', 'true'); return e; };
  function sky() { // estrellas repartidas en un lienzo que se pinta una sola vez (después solo crece y se apaga)
    const e = document.createElement('canvas'), q = Math.min(devicePixelRatio || 1, 1.5), W = innerWidth, H = innerHeight, n = Math.round(Math.min(110, W * H / 9000)); e.className = 'vxc-sky'; e.setAttribute('aria-hidden', 'true'); e.width = W * q; e.height = H * q;
    const g = e.getContext('2d'); g.scale(q, q); for (let i = 0; i < n; i++) { const z = Math.random(); g.fillStyle = `rgba(255,255,255,${(.4 + z * .6).toFixed(2)})`; g.beginPath(); g.arc(Math.random() * W, Math.random() * H, .6 + z * z * 1.3, 0, 6.2832); g.fill(); } return e;
  }
  function go({el, light, paint}) {
    let done = false; const apply = () => { if (done) return; done = true; paint(); };
    if (cur) cur.end(); // otro toque a media animación: termina la anterior y empieza la nueva
    let still = false; try { still = matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}
    if (still || document.hidden) return apply();
    const o = from(el), lite = D.classList.contains('vx-lite'), R = Math.hypot(Math.max(o.x, innerWidth - o.x), Math.max(o.y, innerHeight - o.y)) + 24, dur = lite ? DUR.l : DUR.n;
    for (const [k, v] of [['--vxc-x', o.x.toFixed(1) + 'px'], ['--vxc-y', o.y.toFixed(1) + 'px'], ['--vxc-r', Math.ceil(R) + 'px'], ['--vxc-k', (R / RING).toFixed(3)], ['--vxc-d', dur + 'ms']]) D.style.setProperty(k, v);
    try { return document.startViewTransition ? reveal(light, lite, apply) : veil(light, dur, apply); } catch (e) { clean(); apply(); }
  }
  function clean() { D.classList.remove('vxc', 'vxc-dia', 'vxc-snap'); document.querySelectorAll('.vxc-ring,.vxc-sky,.vxc-veil').forEach(e => e.remove()); }
  function reveal(light, lite, apply) {
    clean(); D.classList.add('vxc'); D.classList.toggle('vxc-dia', !!light);
    const me = {}, vt = document.startViewTransition(() => {
      D.classList.add('vxc-snap'); apply(); // sin transiciones de color: lo que se descubre ya está en su tono final
      if (cur !== me) return; const ring = layer('vxc-ring'); if (!light && !lite) document.body.appendChild(sky()); document.body.appendChild(ring);
    });
    me.end = () => { cur = null; try { vt.skipTransition(); } catch (e) {} clean(); }; cur = me;
    const fin = () => { if (cur === me) { cur = null; clean(); } };
    vt.updateCallbackDone.catch(e => { console.warn('tema', e); }); vt.ready.then(() => setTimeout(() => { if (cur === me) D.classList.remove('vxc-snap'); }, 60), () => {}); vt.finished.then(fin, fin);
  }
  function veil(light, dur, apply) {
    clean(); const v = layer('vxc-veil' + (light ? ' dia' : '')), me = {}; document.body.appendChild(v);
    const t1 = setTimeout(() => { D.classList.add('vxc-snap'); apply(); requestAnimationFrame(() => requestAnimationFrame(() => { if (cur !== me) return; D.classList.remove('vxc-snap'); v.classList.add('out'); })); }, dur * .55), t2 = setTimeout(() => me.end(), dur * .55 + 420);
    me.end = () => { if (cur === me) cur = null; clearTimeout(t1); clearTimeout(t2); apply(); clean(); }; cur = me;
  }
  window.CCTCielo = {go, busy: () => !!cur};
})();
