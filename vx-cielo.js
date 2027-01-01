/* VORTEX · Eclipse y amanecer: la animación al cambiar de claro a oscuro.
   Nace en el botón que se tocó: a oscuro, la noche se abre en círculo con su corona de luz y unas estrellas que crecen y se apagan; a claro, amanece con un halo cálido.
   El navegador toma una foto de la app como estaba (View Transitions) y descubre la app YA cambiada debajo de un círculo que crece: la app se acomoda y se dibuja una sola vez,
   y cada cuadro solo mueve un recorte y dos capas. Sin esa función (navegadores viejos) un velo circular cubre, cambia y se aparta.
   Con «reducir movimiento» o la página oculta, el cambio es directo. En modo Ligero no hay estrellas. Quitarlo: borrar este archivo, vx-cielo.css y sus líneas en index.html y sw.js.
   Cambio de estilo (Clásico, Minimal, Espacial): la misma base con una entrada propia para cada uno, que nace en su miniatura (style, más abajo).
   CCTCielo.style({el, to, light, paint})   to = estilo al que se va
   CCTCielo.go({el, light, paint})   el = botón tocado (o null) · light = tema al que se va · paint = aplica el tema (siempre se llama, una vez) */
(function () {
  'use strict';
  const D = document.documentElement, RING = 400, DUR = {n: 900, l: 640}, EST = {clasico: 1060, minimal: 900, espacial: 1350}; // RING: radio de la corona dentro de su capa de 1000 px
  let last = null, cur = null, calma = 0; // calma: desde cuándo está descubriéndose la app; mientras, lo de atrás no se vuelve a dibujar (quiet)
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
  function suelta() { if (calma) { calma = 0; dispatchEvent(new Event('vx-cielo-fin')); } } // se acabó: el gráfico y el cielo se ponen al día
  function clean() { suelta(); D.classList.remove('vxc', 'vxc-dia', 'vxc-snap', 'vxe', 'vxe-dia', 'vxe-clasico', 'vxe-minimal', 'vxe-espacial'); document.querySelectorAll('.vxc-ring,.vxc-sky,.vxc-veil,.vxe-l').forEach(e => e.remove()); }
  function reveal(light, lite, apply) { clean(); D.classList.add('vxc'); D.classList.toggle('vxc-dia', !!light); run(apply, () => [!light && !lite ? sky() : null, layer('vxc-ring')]); }
  function run(apply, capas) {
    const me = {}, vt = document.startViewTransition(() => {
      D.classList.add('vxc-snap'); apply(); // sin transiciones de color: lo que se descubre ya está en su tono final
      if (cur === me) for (const e of capas()) if (e) document.body.appendChild(e);
      if (cur === me) calma = performance.now();
    });
    me.end = () => { cur = null; try { vt.skipTransition(); } catch (e) {} clean(); }; cur = me;
    const fin = () => { if (cur === me) { cur = null; clean(); } };
    vt.updateCallbackDone.catch(e => { console.warn('tema', e); }); vt.ready.catch(() => {}); /* vxc-snap se quita al final (clean): quitarla a media animación recalcula los estilos de toda la página */ vt.finished.then(fin, fin);
  }
  function veil(light, dur, apply, to) {
    clean(); const v = layer('vxc-veil' + (light ? ' dia' : '') + (to ? ' ' + to : '')), me = {}; document.body.appendChild(v);
    const t1 = setTimeout(() => { D.classList.add('vxc-snap'); apply(); requestAnimationFrame(() => requestAnimationFrame(() => { if (cur !== me) return; D.classList.remove('vxc-snap'); v.classList.add('out'); })); }, dur * .55), t2 = setTimeout(() => me.end(), dur * .55 + 420);
    me.end = () => { if (cur === me) cur = null; clearTimeout(t1); clearTimeout(t2); apply(); clean(); }; cur = me;
  }

  /* ── Estilos ── Las capas se pintan UNA vez; cada cuadro solo las escala, las recorta o las apaga */
  function lienzo(c, draw) { const e = document.createElement('canvas'), q = Math.min(devicePixelRatio || 1, 1.5), W = innerWidth, H = innerHeight; e.className = 'vxe-l ' + c; e.setAttribute('aria-hidden', 'true'); e.width = W * q; e.height = H * q; const g = e.getContext('2d'); g.scale(q, q); draw(g, W, H); return e; }
  const precio = light => lienzo('vxe-curva', (g, W, H) => { // Clásico: una línea de precio que se traza de lado a lado
    const n = 9, P = []; for (let i = 0; i <= n; i++) P.push([W * (i / n * 1.08 - .04), H * (.7 - .4 * i / n + [0, -.05, .045, -.02, .06, -.045, .03, -.05, .02, 0][i])]);
    const L = () => { g.beginPath(); g.moveTo(...P[0]); for (let i = 1; i < P.length; i++) { const m = (P[i - 1][0] + P[i][0]) / 2; g.bezierCurveTo(m, P[i - 1][1], m, P[i][1], ...P[i]); } }, c = light ? '37,99,235' : '84,143,255';
    g.lineCap = g.lineJoin = 'round'; for (const [w, a] of [[14, .1], [7, .2], [2.4, 1]]) { L(); g.lineWidth = w; g.strokeStyle = `rgba(${a === 1 ? (light ? c : '205,222,255') : c},${a})`; g.stroke(); } });
  const salto = (o, light, rayas) => lienzo(rayas ? 'vxe-rayas' : 'vxe-puntos', (g, W, H) => { // Espacial: estrellas que salen disparadas desde la miniatura
    const T = light ? ['109,40,217', '37,99,235', '79,91,213'] : ['255,255,255', '255,255,255', '196,181,253', '147,197,253'], M = Math.hypot(W, H), n = Math.round(Math.min(rayas ? 320 : 260, 130 + W * H / 5000)); g.lineCap = 'round';
    for (let i = 0; i < n; i++) { const A = Math.random() * 6.2832, d = 14 + Math.pow(Math.random(), .8) * M * .8, z = Math.random(), c = T[i % T.length], cx = Math.cos(A), cy = Math.sin(A);
      if (!rayas) { g.fillStyle = `rgba(${c},${(.35 + z * .65).toFixed(2)})`; g.beginPath(); g.arc(o.x + cx * d, o.y + cy * d, .5 + z * 1.1, 0, 6.2832); g.fill(); continue; }
      const l = d * (.12 + z * .3), x1 = o.x + cx * d, y1 = o.y + cy * d, x2 = o.x + cx * (d + l), y2 = o.y + cy * (d + l), q = g.createLinearGradient(x1, y1, x2, y2); q.addColorStop(0, `rgba(${c},0)`); q.addColorStop(1, `rgba(${c},${(.5 + z * .5).toFixed(2)})`); g.strokeStyle = q; g.lineWidth = .8 + z * 1.5; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); } });
  function style({el, to, light, paint}) {
    let done = false; const apply = () => { if (done) return; done = true; paint(); };
    if (cur) cur.end();
    let still = false; try { still = matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}
    if (still || document.hidden || !EST[to]) return apply();
    const o = from(el), W = innerWidth, H = innerHeight, lite = D.classList.contains('vx-lite'), R = Math.hypot(Math.max(o.x, W - o.x), Math.max(o.y, H - o.y)) + 24, dur = lite ? 640 : EST[to], b = el && el.getBoundingClientRect(), vis = b && b.width && b.bottom > 0 && b.top < H, w = vis ? b.width : 90, h = vis ? b.height : 118, px = v => v.toFixed(1) + 'px';
    for (const [k, v] of [['--vxc-x', px(o.x)], ['--vxc-y', px(o.y)], ['--vxc-r', px(R)], ['--vxc-k', (R / RING).toFixed(3)], ['--vxc-d', dur + 'ms'], ['--vxe-w', W + 'px'], ['--vxe-h', H + 'px'], ['--vxe-iz', px(o.x - w / 2)], ['--vxe-ar', px(o.y - h / 2)], ['--vxe-de', px(W - o.x - w / 2)], ['--vxe-ab', px(H - o.y - h / 2)]]) D.style.setProperty(k, v);
    try {
      if (!document.startViewTransition) return veil(light, dur, apply, to);
      clean(); D.classList.add('vxe', 'vxe-' + to); D.classList.toggle('vxe-dia', !!light);
      run(apply, () => to === 'clasico' ? [lite ? null : precio(light), layer('vxe-l vxe-filo')] : to === 'minimal' ? [layer('vxe-l vxe-r1'), layer('vxe-l vxe-r2')] : [layer('vxe-l vxe-aro'), lite ? null : layer('vxe-l vxe-orbita'), lite ? null : salto(o, light, false), lite ? null : salto(o, light, true)]);
    } catch (e) { clean(); apply(); }
  }
  window.CCTCielo = {go, style, busy: () => !!cur, quiet: () => !!calma && performance.now() - calma < 2500};
})();
