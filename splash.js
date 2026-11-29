/* VORTEX · animación de apertura (al abrir o recargar). Espacio con estrellas que viajan hacia ti,
   el logo que aparece con su órbita trazándose y, al terminar de cargar, un salto a velocidad luz.
   Se quita sola cuando el gráfico ya tiene velas (app.js llama a CCT_splashDone) o, como máximo, a los 8 s.

   Fluidez: mientras VORTEX carga, el navegador está ocupado con la app y una animación dibujada ahí se trababa.
   Ahora las estrellas se dibujan en un hilo aparte (OffscreenCanvas en un Worker), que no se detiene aunque la app esté cargando;
   el logo, la órbita y el texto son animaciones de CSS que corre la tarjeta gráfica. Si el navegador no tiene OffscreenCanvas,
   se dibuja como antes (más ligero). El logo ya no usa desenfoque: en Safari ese filtro dejaba ver un cuadro blanco detrás del logo. */
(function () {
  'use strict';
  var el = document.getElementById('vxSplash'); if (!el) return;
  if (/[?&]pane=/.test(location.search)) { el.remove(); return; } // paneles incrustados: sin animación
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var lite = document.documentElement.classList.contains('vx-lite'); // Modo ligero: menos estrellas y sin destellos
  var resume = 0; try { resume = +sessionStorage.getItem('vx_splash_resume') || 0; sessionStorage.removeItem('vx_splash_resume'); } catch (e) {}
  resume = Date.now() - resume < 10000; if (resume) el.classList.add('resume');
  var t0 = performance.now(), MIN = reduce || resume ? 500 : lite ? 1100 : 1500, done = false;
  var cv = el.querySelector('canvas'), dpr = Math.min(lite ? 1 : 2, window.devicePixelRatio || 1);

  /* Motor de estrellas (el mismo código corre en el Worker o, si no se puede, aquí). Estrellas en 3D que salen del centro;
     con «warp» se estiran en rayas de luz. El brillo de las cercanas es una sola imagen pre-dibujada. */
  function engine(cv, o) {
    var g = cv.getContext('2d', {alpha: false}), W = o.w, H = o.h, dpr = o.dpr, lite = o.lite, reduce = o.reduce, stars = [], warp = 0, last = 0, stop = false, raf = o.raf, caf = o.caf, id = 0;
    var glow = o.mk(64, 64), gc = glow.getContext('2d'), rg = gc.createRadialGradient(32, 32, 0, 32, 32, 32); rg.addColorStop(0, 'rgba(255,255,255,1)'); rg.addColorStop(1, 'rgba(255,255,255,0)'); gc.fillStyle = rg; gc.fillRect(0, 0, 64, 64);
    function size(w, h) { W = w; H = h; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.fillStyle = '#000'; g.fillRect(0, 0, W, H); }
    function star(z) { return {x: (Math.random() - .5) * 2, y: (Math.random() - .5) * 2, z: z == null ? .05 + Math.random() * .95 : z, b: !lite && Math.random() < .07, tw: Math.random() * 6.28}; }
    size(W, H);
    var N = Math.min(lite ? 200 : 520, Math.round(W * H / (lite ? 3800 : 1900))); for (var i = 0; i < N; i++) stars.push(star());
    function frame(now) {
      if (stop) return; if (!last) last = now; var dt = Math.min(34, now - last) / 1000; last = now; // pasos cortos: si se atrasa un cuadro, no da saltos
      var sp = reduce ? 0 : .11 + warp * 2.6, cx = W / 2, cy = H / 2, R = Math.max(W, H) * .62;
      g.globalAlpha = 1; g.fillStyle = warp > .05 ? 'rgba(0,0,0,.35)' : '#000'; g.fillRect(0, 0, W, H);
      g.fillStyle = g.strokeStyle = '#f0f4ff';
      for (var k = 0; k < stars.length; k++) {
        var s = stars[k], pz = s.z; s.z -= sp * dt; if (s.z <= .02) { stars[k] = star(1); continue; }
        var x = cx + s.x / s.z * R * .5, y = cy + s.y / s.z * R * .5; if (x < -20 || x > W + 20 || y < -20 || y > H + 20) { stars[k] = star(1); continue; }
        var near = 1 - s.z, a = Math.min(1, near * 1.5) * (.75 + .25 * Math.sin(now / 260 + s.tw)), r = Math.max(.35, near * near * 3.2 + near * .6);
        if (warp > .05) { var px = cx + s.x / pz * R * .5, py = cy + s.y / pz * R * .5; g.globalAlpha = a; g.lineWidth = r; g.beginPath(); g.moveTo(px, py); g.lineTo(x, y); g.stroke(); }
        else {
          if (near > .45 && !lite) { g.globalAlpha = a * .35; g.drawImage(glow, x - r * 4, y - r * 4, r * 8, r * 8); }
          g.globalAlpha = a; g.beginPath(); g.arc(x, y, r, 0, 6.283); g.fill();
          if (s.b && near > .3) { var L = r * 7 * a; g.lineWidth = .7; g.globalAlpha = a * .7; g.beginPath(); g.moveTo(x - L, y); g.lineTo(x + L, y); g.moveTo(x, y - L); g.lineTo(x, y + L); g.stroke(); }
        }
      }
      g.globalAlpha = 1;
      if (warp) warp = Math.min(1, warp + dt * 2.2);
      id = raf(frame);
    }
    id = raf(frame);
    return {size: size, warp: function () { warp = reduce ? 0 : .06; }, stop: function () { stop = true; caf(id); }};
  }

  var api = null, worker = null;
  cv.style.width = innerWidth + 'px'; cv.style.height = innerHeight + 'px';
  try {
    if (cv.transferControlToOffscreen && window.Worker && window.OffscreenCanvas && !reduce) {
      var src = 'var E=' + engine.toString() + ';var A=null;onmessage=function(e){var d=e.data;if(d.t==="init"){A=E(d.cv,{w:d.w,h:d.h,dpr:d.dpr,lite:d.lite,reduce:false,raf:function(f){return self.requestAnimationFrame?requestAnimationFrame(f):setTimeout(function(){f(performance.now())},16)},caf:function(i){self.cancelAnimationFrame?cancelAnimationFrame(i):clearTimeout(i)},mk:function(w,h){return new OffscreenCanvas(w,h)}})}else if(A&&d.t==="size")A.size(d.w,d.h);else if(A&&d.t==="warp")A.warp();else if(A&&d.t==="stop"){A.stop();close()}}';
      {
        var url = URL.createObjectURL(new Blob([src], {type: 'text/javascript'}));
        worker = new Worker(url); var off = cv.transferControlToOffscreen();
        worker.postMessage({t: 'init', cv: off, w: innerWidth, h: innerHeight, dpr: dpr, lite: lite}, [off]);
        setTimeout(function () { URL.revokeObjectURL(url); }, 3000);
        api = {size: function (w, h) { worker.postMessage({t: 'size', w: w, h: h}); }, warp: function () { worker.postMessage({t: 'warp'}); }, stop: function () { worker.postMessage({t: 'stop'}); }};
      }
    }
  } catch (e) { worker = null; api = null; }
  if (!api) { // sin Worker con OffscreenCanvas: aquí mismo (si el lienzo ya se pasó al Worker y falló, se usa uno nuevo)
    if (worker) { try { worker.terminate(); } catch (e) {} var c2 = document.createElement('canvas'); cv.replaceWith(c2); cv = c2; cv.style.width = innerWidth + 'px'; cv.style.height = innerHeight + 'px'; }
    api = engine(cv, {w: innerWidth, h: innerHeight, dpr: dpr, lite: lite, reduce: reduce, raf: function (f) { return requestAnimationFrame(f); }, caf: function (i) { cancelAnimationFrame(i); }, mk: function (w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }});
  }
  function onSize() { cv.style.width = innerWidth + 'px'; cv.style.height = innerHeight + 'px'; api.size(innerWidth, innerHeight); }
  addEventListener('resize', onSize);
  // el logo aparece cuando ya está listo (decodificado): nunca a medio cargar
  var logo = el.querySelector('.vxs-logo'); if (logo) { var show = function () { el.classList.add('logo-ok'); }; if (logo.complete && logo.naturalWidth) show(); else if (logo.decode) logo.decode().then(show, show); else logo.onload = logo.onerror = show; setTimeout(show, 900); }

  function finish() {
    if (done) return; done = true;
    var wait = Math.max(0, MIN - (performance.now() - t0));
    setTimeout(function () {
      api.warp(); el.classList.add('out');
      setTimeout(function () { try { api.stop(); } catch (e) {} removeEventListener('resize', onSize); el.remove(); }, reduce ? 350 : 900);
    }, wait);
  }
  window.CCT_splashDone = finish;
  setTimeout(finish, 8000); // nunca se queda atorada
  addEventListener('load', function () { setTimeout(finish, 3000); }); // si abres en otra pantalla que no es el gráfico
})();
