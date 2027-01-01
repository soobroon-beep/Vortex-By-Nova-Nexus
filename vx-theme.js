/* VORTEX · Estilos de la app (estilo elegible): «clasico», «minimal» y «espacial».
   - Pone html.vx-min o html.vx-space lo antes posible (se carga en <head>) para que no parpadee.
   - Espacial: dibuja un fondo de estrellas que se mueven muy despacio y cambia los iconos
     de las barras por iconos espaciales (al salir del tema se restauran los originales).
   - Se elige en Configuración → Personalización → Estilo de la app, o con ?estilo=clasico|minimal|espacial.
   - Se guarda en tu cuenta (prefs-sync.js, clave vx-style) y se aplica igual en todos tus dispositivos.
   Quitarlo: borrar este archivo, vx-min.css, vx-space.css y sus líneas en index.html. */
(function () {
  var KEY = 'vx-style', D = document.documentElement, STYLES = ['clasico', 'minimal', 'espacial'];
  function read() {
    try {
      var q = (new URLSearchParams(location.search).get('estilo') || '').toLowerCase().replace('á', 'a');
      if (STYLES.indexOf(q) >= 0) localStorage.setItem(KEY, q);
      var v = localStorage.getItem(KEY);
      return STYLES.indexOf(v) >= 0 ? v : 'clasico'; // sin elegir: el estilo de siempre
    } catch (e) { return 'clasico'; }
  }
  var cur = read();
  /* ───── Rendimiento: «Completo» (todas las animaciones y el cristal) o «Ligero» (para equipos o celulares lentos) ───── */
  var PKEY = 'vx-perf';
  function readPerf() { try { var q = (new URLSearchParams(location.search).get('rendimiento') || '').toLowerCase(); if (q === 'ligero') localStorage.setItem(PKEY, 'lite'); if (q === 'completo') localStorage.setItem(PKEY, 'full'); return localStorage.getItem(PKEY) === 'lite' ? 'lite' : 'full'; } catch (e) { return 'full'; } }
  var perf = readPerf(); D.classList.toggle('vx-lite', perf === 'lite');
  function isLite() { return perf === 'lite'; }
  function classes(s) { D.classList.toggle('vx-min', s === 'minimal'); D.classList.toggle('vx-space', s === 'espacial'); D.setAttribute('data-vx-style', s); }
  classes(cur);

  /* ───── Cielo de estrellas, sin principio ni fin ─────
     El cielo es un cuadro más grande que la pantalla que da la vuelta sobre sí mismo: cada estrella sale por un lado y vuelve a entrar por el otro, siempre
     fuera de la vista. Su lugar depende solo del reloj del cielo (sky), que nunca regresa a cero: cambiar el tamaño de la ventana, girar el celular, cambiar de
     diseño o volver a abrir la app no lo reinicia. No vuelvas a sortear las estrellas en «resize». */
  var cv, ctx, stars = [], raf = 0, last = 0, W = 0, H = 0, DPR = 1, still = false, S = 0, sky = 0, pace = 0, SKY = 'vx-sky';
  function mk() {
    if (cv) return;
    cv = document.createElement('canvas'); cv.id = 'vxStars'; cv.setAttribute('aria-hidden', 'true');
    document.body.insertBefore(cv, document.body.firstChild);
    ctx = cv.getContext('2d', { alpha: true });
    try { still = matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}
    try { sky = Math.max(0, +localStorage.getItem(SKY) || 0); } catch (e) {} // sigue donde iba la última vez (de este aparato)
    addEventListener('resize', function () { if (cur === 'espacial' && fit()) draw(0); });
    addEventListener('pagehide', keep);
    document.addEventListener('visibilitychange', function () { if (document.hidden) { stop(); keep(); } else if (cur === 'espacial') go(); });
  }
  function keep() { try { if (cv && window === window.top) localStorage.setItem(SKY, sky.toFixed(1)); } catch (e) {} }
  /* Ajusta el lienzo a la ventana. Las estrellas no se tocan, salvo que la ventana ya no quepa en el cielo (otro monitor más grande) */
  function fit() {
    // las estrellas son puntitos: con 1–1.25 píxeles por punto se ven igual y la tarjeta gráfica mueve 2–4 veces menos píxeles
    var d = Math.min(window.devicePixelRatio || 1, 1.25), w = innerWidth, h = innerHeight;
    if (w === W && h === H && d === DPR && stars.length) return false;
    DPR = d; W = w; H = h; cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR); cv.style.width = W + 'px'; cv.style.height = H + 'px';
    if (!stars.length || Math.max(W, H) + 48 > S) seed();
    return true;
  }
  function seed() {
    var sw = Math.max(W, (window.screen && screen.width) || 0), sh = Math.max(H, (window.screen && screen.height) || 0), rnd = 20261231;
    function R() { rnd = (rnd + 0x6D2B79F5) | 0; var t = Math.imul(rnd ^ (rnd >>> 15), 1 | rnd); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; } // siempre el mismo cielo
    S = Math.ceil((Math.max(sw, sh) + 48) / 64) * 64; stars = [];
    var n = Math.round(S * S * Math.min(1 / 3600, 340 / (sw * sh)));
    for (var i = 0; i < n; i++) {
      var z = R(), c = R(), tint = c < .68 ? 0 : c < .8 ? 1 : c < .9 ? 2 : 3; // z = profundidad: las lejanas son más chicas, tenues y lentas; blancas y algunas moradas, azules y rosas
      stars.push({ x: R() * S, y: R() * S, r: .45 + z * z * 1.15, a: .3 + z * .6, v: 1.2 + z * 5.5, t: R() * 6.28, f: .4 + R() * 1.2, c: tint });
    }
  }
  var TINT_D = ['255,255,255', '196,181,253', '147,197,253', '249,168,212'], TINT_L = ['40,50,110', '109,40,217', '37,99,235', '219,39,119'];
  /* Cada estrella se pinta copiando una «calcomanía» ya dibujada en vez de trazar círculos en cada cuadro. Las chicas van con orilla suave: así se deslizan entre
     un pixel y otro sin brincos */
  var sprites = {};
  function sprite(light, c, big) {
    var k = (light ? 'l' : 'd') + c + (big ? 'b' : 's'); if (sprites[k]) return sprites[k];
    var Z = big ? 48 : 16, o = document.createElement('canvas'); o.width = o.height = Z; var x = o.getContext('2d'), T = (light ? TINT_L : TINT_D)[c], h = Z / 2, gr = x.createRadialGradient(h, h, 0, h, h, h);
    if (big) { gr.addColorStop(0, 'rgba(' + T + ',1)'); gr.addColorStop(.1, 'rgba(' + T + ',1)'); gr.addColorStop(.18, 'rgba(' + T + ',.16)'); gr.addColorStop(1, 'rgba(' + T + ',0)'); }
    else { gr.addColorStop(0, 'rgba(' + T + ',1)'); gr.addColorStop(.4, 'rgba(' + T + ',.85)'); gr.addColorStop(1, 'rgba(' + T + ',0)'); }
    x.fillStyle = gr; x.fillRect(0, 0, Z, Z); return (sprites[k] = o);
  }
  function wrap(v) { return ((v % S) + S) % S - 24; } // −24…S−24: la vuelta pasa siempre fuera de la pantalla (el halo más grande mide 12)
  var shoot = null, nextShoot = 4;
  function draw(dt) {
    var light = document.body.classList.contains('light'), T = light ? TINT_L : TINT_D, k = light ? .6 : 1;
    sky += dt; ctx.setTransform(DPR, 0, 0, DPR, 0, 0); ctx.clearRect(0, 0, W, H);
    for (var i = 0; i < stars.length; i++) {
      var s = stars[i], x = wrap(s.x - s.v * sky), y = wrap(s.y + s.v * .18 * sky), big = s.r > 1.15 && !light, R = big ? s.r / .14 : s.r * 1.6;
      if (x - R > W || y - R > H) continue;
      // dos ondas de distinto ritmo: el brillo sube y baja sin que se note una repetición
      ctx.globalAlpha = s.a * k * (.66 + .24 * Math.sin(s.t + s.f * sky) + .1 * Math.sin(s.t * 2.3 + s.f * 1.618 * sky));
      ctx.drawImage(sprite(light, s.c, big), x - R, y - R, R * 2, R * 2);
    }
    ctx.globalAlpha = 1;
    // estrella fugaz de vez en cuando (cada 7–16 s), muy sutil
    if (dt) {
      nextShoot -= dt;
      if (!shoot && nextShoot <= 0) { shoot = { x: W * (.3 + Math.random() * .7), y: H * Math.random() * .45, l: 0, d: .9 + Math.random() * .5, c: 1 + Math.floor(Math.random() * 3) }; nextShoot = 7 + Math.random() * 9; }
      if (shoot) {
        shoot.l += dt; var p = shoot.l / shoot.d, len = 120, sx = shoot.x - p * 340, sy = shoot.y + p * 150, f = Math.sin(Math.min(1, p) * Math.PI) * (light ? .35 : .55);
        var g = ctx.createLinearGradient(sx, sy, sx + len * .92, sy - len * .4); g.addColorStop(0, 'rgba(' + T[0] + ',' + f.toFixed(3) + ')'); g.addColorStop(.25, 'rgba(' + T[shoot.c] + ',' + (f * .6).toFixed(3) + ')'); g.addColorStop(1, 'rgba(' + T[shoot.c] + ',0)');
        ctx.strokeStyle = g; ctx.lineWidth = 1.2; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + len * .92, sy - len * .4); ctx.stroke();
        if (p >= 1) shoot = null;
      }
    }
  }
  var busyUntil = 0; // mientras mueves o haces zoom al gráfico el fondo se queda quieto: así el gráfico tiene toda la potencia
  /* Las estrellas se mueven MUY despacio (1–7 px por segundo): con 20 cuadros por segundo se ven idénticas (menos de medio punto por cuadro) y así el gráfico, los menús y
     el desplazamiento corren a la frecuencia completa de tu pantalla (60, 90, 120 o 144 Hz) sin competir con el fondo.
     Entre cuadro y cuadro espera con un reloj, no con requestAnimationFrame: así el navegador descansa de verdad.
     Solo la estrella fugaz, que cruza rápido, va a la frecuencia completa mientras dura (cerca de 1 s). Al reanudar, el cielo toma velocidad poco a poco. */
  var tmr = 0;
  function next(ms) { if (!ms) { raf = requestAnimationFrame(loop); return; } raf = 0; tmr = setTimeout(function () { tmr = 0; raf = requestAnimationFrame(loop); }, ms); }
  function loop(t) {
    next(shoot ? 0 : 42);
    if (t < busyUntil || (window.CCTCielo && CCTCielo.quiet())) { last = 0; pace = 0; return; }
    if (last && t - last < (shoot ? 7 : 40)) return;
    var dt = last ? Math.min(.1, (t - last) / 1000) : 0; last = t; pace = Math.min(1, pace + dt / .7); draw(dt * pace * (2 - pace)); gal(dt);
  }
  /* El color de los botones activos «respira» (vxGal en vx-space.css): avanza aquí, en el mismo cuadro del cielo, para no pedir cuadros extra */
  var galT = 0;
  function gal(dt) {
    if ((galT += dt) < .14 || !document.getAnimations) return; var ms = galT * 1000; galT = 0;
    document.getAnimations().forEach(function (a) { if (a.animationName === 'vxGal') a.currentTime = (+a.currentTime || 0) + ms; });
  }
  function go() { mk(); fit(); draw(0); if (still || isLite()) { stop(); return; } if (!raf && !tmr) { last = 0; pace = 0; next(0); } }
  function stop() { if (raf) cancelAnimationFrame(raf); if (tmr) clearTimeout(tmr); raf = tmr = 0; }

  /* ───── Iconos espaciales ───── */
  var A = 'fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"';
  var ICONS = {
    watchView: '<circle cx="5" cy="17.5" r="1.5"/><circle cx="10" cy="8.5" r="1.5"/><circle cx="17" cy="12.5" r="1.5"/><circle cx="19.5" cy="4.5" r="1.1"/><path d="m5.8 16.1 3.4-6.2M11.4 9.2l4.3 2.6M17.4 11l1.6-5"/>',
    chartView: '<path d="M12 2.8c3.1 2.1 4.6 5.6 4.3 9.7L14.2 16H9.8l-2.1-3.5C7.4 8.4 8.9 4.9 12 2.8z"/><circle cx="12" cy="9.2" r="1.7"/><path d="M7.8 12.4 5.2 15l2.9 1M16.2 12.4l2.6 2.6-2.9 1M10.4 18.6 12 21.4l1.6-2.8"/>',
    newsView: '<path d="m11.3 7.1 5.6 5.6-2.8 2.8-5.6-5.6z"/><path d="m3.1 9.6 3.2-3.2 2.4 2.4-3.2 3.2zM15.2 15.3l2.4 2.4 3.2-3.2-2.4-2.4"/><path d="M6.5 18.8a4.4 4.4 0 0 0-1.3-3.1M9.4 20.2a7.3 7.3 0 0 0-5.6-5.6"/>',
    alertsView: '<circle cx="16.3" cy="7.7" r="3.3"/><path d="M13.9 10.1 4 20M12.6 8.1l-5.8 5.8M16.1 11.3l-5.6 5.6"/>',
    screenerView: '<path d="m3.2 12.8 11.2-5.7 2 4-11.2 5.7z"/><path d="m14.4 7.1 3.4-1.7 2 4-3.4 1.7"/><path d="m9.6 14.6-2.3 6.1M10.8 14l3.2 6.7"/>',
    botLabView: '<ellipse cx="12" cy="13.2" rx="9.2" ry="3.2"/><path d="M7.4 11.6a4.6 4.6 0 0 1 9.2 0"/><path d="m7.6 17.2-1.4 3M16.4 17.2l1.4 3M12 16.6v3.8"/><circle cx="12" cy="8.6" r=".5"/>',
    lensView: '<circle cx="12" cy="12" r="5"/><path d="M6.6 14.3c-3 1.8-4.4 3.5-3.7 4.3 1.1 1.3 6.6-.8 12.2-4.7s9.3-8.4 8.2-9.7c-.6-.8-2.8-.4-5.5.9"/>',
    aiView: '<path d="M12 12c0-1.4 1.9-1.9 2.9-.9 1.6 1.6.1 4.4-2.9 4.4-3.4 0-5-3.4-3.4-6.4 1.7-3.2 6.3-4 9-1.7 3.1 2.6 2.6 8-1 10.5-3.6 2.5-9.2 2-11.3-2"/><circle cx="19.4" cy="4.6" r=".6"/><circle cx="4.6" cy="6.8" r=".6"/>',
    settingsView: '<circle cx="12" cy="12" r="1.9"/><ellipse cx="12" cy="12" rx="9.2" ry="3.6"/><ellipse cx="12" cy="12" rx="9.2" ry="3.6" transform="rotate(60 12 12)"/><ellipse cx="12" cy="12" rx="9.2" ry="3.6" transform="rotate(120 12 12)"/>',
    account: '<circle cx="12" cy="10.2" r="6.8"/><rect x="7.8" y="7.6" width="8.4" height="5.4" rx="2.7"/><path d="M7.6 16.4 6.8 21h10.4l-.8-4.6"/>'
  };
  var TARGETS = [
    ['.right-rail .rr-btn[data-side="%"] > svg', null], ['.bottom-nav button[data-view="%"] svg', null],
    ['#rrAccount > svg', 'account'], ['#settingsBtn > svg', 'settingsView'], ['#topAlertsBtn > svg', 'alertsView']
  ];
  function eachIcon(fn) {
    TARGETS.forEach(function (t) {
      if (t[1]) { document.querySelectorAll(t[0]).forEach(function (el) { fn(el, t[1]); }); return; }
      Object.keys(ICONS).forEach(function (k) { document.querySelectorAll(t[0].replace('%', k)).forEach(function (el) { fn(el, k); }); });
    });
  }
  function icons(on) {
    eachIcon(function (svg, k) {
      if (on) {
        if (svg.getAttribute('data-vx-ic') === k) return;
        if (!svg.hasAttribute('data-vx-orig')) svg.setAttribute('data-vx-orig', svg.innerHTML);
        svg.innerHTML = ICONS[k]; svg.setAttribute('data-vx-ic', k);
        ['fill', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin'].forEach(function (a) { if (!svg.hasAttribute('data-vx-' + a)) svg.setAttribute('data-vx-' + a, svg.getAttribute(a) || ''); });
        A.replace(/(\S+)="([^"]*)"/g, function (_, a, v) { svg.setAttribute(a, v); });
      } else if (svg.hasAttribute('data-vx-orig')) {
        svg.innerHTML = svg.getAttribute('data-vx-orig'); svg.removeAttribute('data-vx-orig'); svg.removeAttribute('data-vx-ic');
        ['fill', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin'].forEach(function (a) { var v = svg.getAttribute('data-vx-' + a); if (v) svg.setAttribute(a, v); else svg.removeAttribute(a); svg.removeAttribute('data-vx-' + a); });
      }
    });
  }

  /* ───── Cursor «Estrella» del gráfico: se enciende solo en el tema Espacial ───── */
  var prevCur = null, wrapped = false;
  function picked() { try { return !!(window.CCT_cursorPicked && window.CCT_cursorPicked()); } catch (e) { return false; } }
  function starCursor(on) {
    var C = window.CCTStarCursor; if (!C || !C.setMode) return;
    if (!wrapped) { // si la app vuelve a poner «Cruz» mientras está el tema Espacial, se queda la estrella
      var orig = C.setMode; wrapped = true;
      // la estrella es solo el cursor POR DEFECTO del tema: si elegiste otro (incluso «Cruz») se respeta
      C.setMode = function (m) { prevCur = m; return orig.call(C, cur === 'espacial' && m === 'Cruz' && !picked() ? 'Estrella' : m); };
      C._vxOrig = orig;
    }
    if (prevCur === null) prevCur = C.mode || 'Cruz';
    C._vxOrig.call(C, on && prevCur === 'Cruz' && !picked() ? 'Estrella' : prevCur);
  }

  /* ───── Selector en Configuración → Personalización ───── */
  var NAMES = { clasico: 'Clásico', minimal: 'Minimal', espacial: 'Espacial' };
  function paint() {
    document.querySelectorAll('[data-vx-pick]').forEach(function (b) { var on = b.getAttribute('data-vx-pick') === cur; b.classList.toggle('on', on); b.setAttribute('aria-checked', on ? 'true' : 'false'); });
    var ex = document.getElementById('cuStyleEx'); if (ex) ex.textContent = NAMES[cur] + (cur === 'clasico' ? ' · el estilo de siempre' : cur === 'minimal' ? ' · limpio y plano' : ' · galaxia y estrellas');
  }
  function apply(s) {
    cur = s; classes(s);
    if (!document.body) return;
    if (s === 'espacial') go(); else { stop(); keep(); }
    icons(s === 'espacial'); paint();
    if (window.CCTStarCursor) starCursor(s === 'espacial');
  }
  /* Modo ligero: quita el desenfoque de cristal (lo más pesado para la tarjeta gráfica) y en su lugar hace los fondos casi opacos
     para que todo se siga leyendo bien. Se genera a partir de las reglas de la app, así cubre todos los paneles y menús. */
  var liteEl = null;
  function boost(bg) { // rgba(…, .55) → rgba(…, .94): mismo color, casi opaco
    // los tintes muy suaves (resaltes de 4–25 %) se quedan igual; las capas negras que oscurecen detrás de una ventana solo un poco más
    // (así se sigue viendo la vista previa en vivo); los paneles de cristal pasan a casi opacos
    return bg.replace(/rgba\(([^()]*?),\s*([\d.]+)\)/g, function (m, rgb, a) {
      a = +a; if (a >= .9 || a < .3) return m;
      var c = rgb.split(',').map(Number); if (c[0] < 12 && c[1] < 12 && c[2] < 12) return 'rgba(' + rgb + ',' + Math.min(.75, a + .15).toFixed(2) + ')';
      return 'rgba(' + rgb + ',.94)';
    });
  }
  function liteCss() {
    var out = [];
    function walk(rules) {
      for (var i = 0; i < rules.length; i++) {
        var r = rules[i];
        if (r.cssRules && !r.selectorText) { // @media / @supports: se respeta la condición
          var inner = []; var save = out; out = inner; walk(r.cssRules); out = save;
          var at = r.type === 4 ? '@media ' : r.type === 12 ? '@supports ' : /Container/.test(r.constructor && r.constructor.name) ? '@container ' : '';
          if (inner.length && at && r.conditionText != null) out.push(at + r.conditionText + '{' + inner.join('') + '}');
          else if (inner.length) out.push.apply(out, inner);
          continue;
        }
        if (!r.style || !r.selectorText) continue;
        var bf = r.style.getPropertyValue('backdrop-filter') || r.style.getPropertyValue('-webkit-backdrop-filter');
        if (!bf || bf === 'none') continue;
        var bg = r.style.getPropertyValue('background-color') || r.style.getPropertyValue('background'), extra = '';
        if (bg && /rgba\(/.test(bg) && !/url\(|gradient/.test(bg)) extra = 'background-color:' + boost(bg) + '!important;';
        out.push(r.selectorText + '{-webkit-backdrop-filter:none!important;backdrop-filter:none!important;' + extra + '}');
      }
    }
    for (var i = 0; i < document.styleSheets.length; i++) { var sh = document.styleSheets[i]; if (sh.ownerNode && sh.ownerNode.id === 'vxLiteCss') continue; try { walk(sh.cssRules); } catch (e) {} }
    return out.join('\n');
  }
  function applyPerf() {
    D.classList.toggle('vx-lite', isLite());
    if (isLite()) {
      if (!liteEl) { liteEl = document.createElement('style'); liteEl.id = 'vxLiteCss'; }
      if (!liteEl.textContent) liteEl.textContent = liteCss();
      if (!liteEl.isConnected) document.head.appendChild(liteEl); // al final: gana sobre las reglas originales
    } else if (liteEl && liteEl.isConnected) liteEl.remove();
    if (cur === 'espacial') go();
    paintPerf();
  }
  var PNAMES = { full: 'Completo · cristal, fondo animado y todo a la frecuencia de tu pantalla (hasta 120 Hz)', lite: 'Ligero · sin cristal ni fondo animado, igual de fluido (hasta 120 Hz)' };
  function paintPerf() {
    document.querySelectorAll('[data-vx-perf]').forEach(function (b) { var on = b.getAttribute('data-vx-perf') === perf; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
    var ex = document.getElementById('cuPerfEx'); if (ex) ex.textContent = PNAMES[perf];
  }

  var want = ''; // el último que tocaste, aunque todavía no se aplique
  window.VXTheme = {
    lite: isLite,
    busy: function (ms) { busyUntil = performance.now() + (ms || 350); },
    setPerf: function (p) { if (p !== 'lite' && p !== 'full') return; perf = p; try { localStorage.setItem(PKEY, p); } catch (e) {} applyPerf(); dispatchEvent(new Event('vx-perf')); },
    refreshPerf: function () { var p = readPerf(); if (p !== perf) { perf = p; applyPerf(); dispatchEvent(new Event('vx-perf')); } },
    get: function () { return cur; },
    set: function (s) { if (STYLES.indexOf(s) < 0) return; try { localStorage.setItem(KEY, s); } catch (e) {} apply(s); dispatchEvent(new Event('resize')); },
    // lo eliges tú (o Nexus Pixel): entra con la animación de ese estilo (vx-cielo.js), que nace en su miniatura
    pick: function (s, el) { if (STYLES.indexOf(s) < 0 || s === (want || cur)) return; want = s; var go = function () { if (want === s) want = ''; VXTheme.set(s); dispatchEvent(new Event('vx-style')); }; if (window.CCTCielo && CCTCielo.style) CCTCielo.style({ el: el, to: s, light: document.body.classList.contains('light'), paint: go }); else go(); },
    // lo llama prefs-sync.js cuando llega de tu cuenta un estilo elegido en otro dispositivo: se aplica al momento, sin recargar
    refresh: function () { var v; try { v = localStorage.getItem(KEY); } catch (e) {} if (STYLES.indexOf(v) >= 0 && v !== cur) { apply(v); dispatchEvent(new Event('resize')); } }
  };
  function init() {
    apply(cur); applyPerf();
    if (isLite()) addEventListener('load', function () { if (liteEl) { liteEl.textContent = liteCss(); } }); // por si alguna hoja de estilos terminó de cargar después
    document.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('[data-vx-perf]'); if (b) { e.preventDefault(); window.VXTheme.setPerf(b.getAttribute('data-vx-perf')); } });
    addEventListener('load', function () { setTimeout(function () { starCursor(cur === 'espacial'); }, 400); });
    document.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('[data-vx-pick]'); if (b) { e.preventDefault(); window.VXTheme.pick(b.getAttribute('data-vx-pick'), b.querySelector('.stv-p')); } });
    // al cambiar claro/oscuro las estrellas cambian de tinta sin esperar al siguiente cuadro
    new MutationObserver(function () { if (cur === 'espacial' && cv) draw(0); }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
    // si la app vuelve a pintar un botón (p. ej. al iniciar sesión), se le pone otra vez su icono espacial
    var pend = 0, mo = new MutationObserver(function () { if (cur !== 'espacial' || pend) return; pend = setTimeout(function () { pend = 0; icons(true); }, 120); });
    document.querySelectorAll('.right-rail, .bottom-nav, .topbar').forEach(function (el) { mo.observe(el, { childList: true, subtree: true }); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
