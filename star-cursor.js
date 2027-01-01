/* ───────── Cursores «Estrella» y «Órbita» de VORTEX ─────────
   Modos: 'Cruz' (por defecto, la retícula del gráfico), 'Flecha', 'Estrella' y 'Órbita'.
   Van en dos partes para que nunca se sientan lentos:
   1) El punto exacto (la estrella, o el punto de Órbita) es el cursor NATIVO del sistema (style.css, .cur-star y .cur-orbit): lo mueve la tarjeta
      gráfica y va pegado al mouse aunque la app esté ocupada dibujando.
   2) El adorno (halo y destello; anillo con su luna) vive en una capa chiquita que solo se mueve con transform.
   Antes todo se pintaba en un lienzo del tamaño de la pantalla que se borraba en cada cuadro: eso era lo que trababa. No regresar a un lienzo completo,
   ni a shadowBlur o degradados nuevos por cuadro. Con el mouse quieto no queda ningún ciclo de dibujo corriendo.
   «Estrella»: al arrastrar deja una estela corta con chispas (dorado → magenta → violeta). «Órbita»: el anillo sigue al punto con un poco de inercia;
   al presionar se cierra como un enfoque y suelta una onda. En pantallas táctiles no hay cursor nativo: la estrella sale en la capa mientras tocas. */
(() => {
  'use strict';
  const BOX = {Estrella: 300, 'Órbita': 72}, LIFE = 420, REST = 5000; // lado de la capa (px), vida de la estela y cuándo descansa la luna (ms)
  let mode = 'Cruz', root = null, mv = null, cv = null, g = null, ping = null, dpr = 1, side = 0, raf = 0, lastT = 0, still = false, inked = false, shown = '';
  const P = {x: 0, y: 0, on: false, down: false, t: 0}; // puntero
  const O = {x: 0, y: 0, vx: 0, vy: 0, a: 0, q: 1, sp: 1, ok: false}; // anillo: lugar, velocidad, ángulo de la luna, qué tan cerrado y qué tan rápido gira
  let trail = [], sparks = [], art = null;
  const COLS = [[255, 214, 102], [255, 122, 69], [255, 79, 216], [139, 92, 255]]; // dorado, naranja, magenta, violeta (colores del logo)
  const TONES = Array.from({length: 24}, (_, n) => { const f = Math.min(.999, n / 23) * 3, i = Math.floor(f), k = f - i; return COLS[i].map((v, j) => Math.round(v + (COLS[i + 1][j] - v) * k)).join(','); });
  const tone = f => TONES[Math.max(0, Math.min(23, Math.round(f * 23)))];
  const FX = () => mode === 'Estrella' || mode === 'Órbita';

  function ensure() {
    if (root) return;
    try { const q = matchMedia('(prefers-reduced-motion: reduce)'); still = q.matches; q.addEventListener('change', e => { still = e.matches; kick(); }); } catch {}
    root = document.createElement('div'); root.id = 'starCursor'; root.setAttribute('aria-hidden', 'true');
    root.innerHTML = '<i class="sc-ping"></i><div class="sc-mv"><i class="sc-halo"></i><i class="sc-glint"></i><canvas></canvas><i class="sc-core"></i></div>';
    document.body.appendChild(root); ping = root.firstChild; mv = root.lastChild; cv = mv.querySelector('canvas'); g = cv.getContext('2d');
    addEventListener('resize', size);
  }
  function size() { // el lienzo mide solo lo que ocupa el adorno
    if (!cv || !FX()) return; const d = Math.min(2, devicePixelRatio || 1), s = BOX[mode]; if (d === dpr && s === side) return;
    dpr = d; side = s; cv.width = cv.height = Math.round(s * d); cv.style.cssText = `width:${s}px;height:${s}px;left:${-s / 2}px;top:${-s / 2}px`; inked = false; art = null;
  }
  const lay = on => { const k = (on ? 'on ' : '') + (mode === 'Órbita' ? 'orb' : 'star') + (P.touch ? ' touch' : '') + (P.down ? ' dn' : ''); if (k !== shown) { shown = k; root.className = k; } };

  // ¿El puntero está sobre el gráfico «limpio» (lienzo), sin herramienta de dibujo ni otro cursor especial?
  function overChart(e) {
    const t = e.target; if (!t || !t.closest) return null;
    const area = t.closest('.chart-area'); if (!area) return null;
    if (t !== area && t.tagName !== 'CANVAS') return null; // botones, leyenda, barras… conservan su cursor normal
    if (area.classList.contains('drawing') || area.style.cursor) return null; // dibujando o sobre una línea de alerta
    return area;
  }
  function onMove(e) {
    if (!FX() || !root) return;
    const was = P.on; P.on = !!overChart(e) || (P.down && e.pointerType !== 'mouse'); if (!P.on && !was) return;
    if (P.down && e.pointerType === 'mouse' && !(e.buttons & 1)) P.down = false;
    const nx = e.clientX, ny = e.clientY; P.touch = e.pointerType === 'touch';
    if (P.down && P.on && !still && mode === 'Estrella') addTrail(was ? P.x : nx, was ? P.y : ny, nx, ny);
    if (!was) O.ok = false; // al entrar al gráfico el anillo aparece en su lugar, no llega volando
    P.x = nx; P.y = ny; P.t = performance.now(); kick();
  }
  function onDown(e) {
    if (!FX() || !root || !overChart(e)) return;
    if (!P.on) O.ok = false; P.down = true; P.on = true; P.touch = e.pointerType === 'touch'; P.x = e.clientX; P.y = e.clientY; P.t = performance.now();
    if (still) { kick(); return; }
    if (mode === 'Órbita') { const at = `translate(${P.x}px,${P.y}px) `; ping.getAnimations().forEach(a => a.cancel()); ping.animate([{transform: at + 'scale(.19)', opacity: .6}, {transform: at + 'scale(1)', opacity: 0}], {duration: 700, easing: 'cubic-bezier(.2,.6,.3,1)'}); }
    else for (let i = 0; i < 9; i++) spark(P.x, P.y, 1.6); // pequeño destello al presionar
    kick();
  }
  function onUp(e) { if (!P.down && !P.on) return; P.down = false; if (e.pointerType !== 'mouse') P.on = false; P.t = performance.now(); kick(); }
  function onLeave() { if (!P.on && !P.down) return; P.on = false; P.down = false; kick(); }

  function addTrail(x0, y0, x1, y1) {
    const d = Math.hypot(x1 - x0, y1 - y0), steps = Math.max(1, Math.min(16, Math.ceil(d / 9))), now = performance.now();
    for (let i = 1; i <= steps; i++) { const k = i / steps; trail.push({x: x0 + (x1 - x0) * k, y: y0 + (y1 - y0) * k, t: now}); }
    if (trail.length > 64) trail.splice(0, trail.length - 64);
    for (let i = Math.min(3, 1 + Math.floor(d / 12)); i--;) spark(x1, y1, 1);
  }
  function spark(x, y, power) {
    if (sparks.length > 55) return; const a = Math.random() * 6.2832, v = (.15 + Math.random() * .6) * power;
    sparks.push({x: x + (Math.random() - .5) * 6, y: y + (Math.random() - .5) * 6, vx: Math.cos(a) * v, vy: Math.sin(a) * v - .08, life: 1, dec: .016 + Math.random() * .024, s: 1.2 + Math.random() * 2.4, c: Math.random(), rot: Math.random() * 3});
  }
  function star4(x, y, R, r, rot) { // estrella de 4 puntas con lados curvos (como la del logo)
    g.beginPath();
    for (let i = 0; i < 4; i++) { const a = rot + i * 1.5708, b = a + .7854, c = a + 1.5708; if (!i) g.moveTo(x + Math.cos(a) * R, y + Math.sin(a) * R); g.quadraticCurveTo(x + Math.cos(b) * r, y + Math.sin(b) * r, x + Math.cos(c) * R, y + Math.sin(c) * R); }
    g.closePath();
  }

  function frame(now) {
    raf = 0; if (!root || !FX()) return;
    const dt = Math.min(48, now - (lastT || now)) || 8; lastT = now; lay(P.on);
    const more = mode === 'Órbita' ? orbit(now, dt) : star(now, dt);
    if (more) kick(); else lastT = 0;
  }
  const wipe = () => { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height); };
  const put = (x, y) => { mv.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`; };

  /* ── «Estrella» ── el halo y el destello los anima el navegador solo (style.css); aquí se dibuja únicamente mientras hay estela o chispas */
  function star(now, dt) {
    if (P.on) put(P.x, P.y);
    if (P.down && P.on && !still && Math.random() < .022 * dt) spark(P.x, P.y, .7); // chispas suaves mientras se mantiene presionado
    while (trail.length && now - trail[0].t >= LIFE) trail.shift();
    if (!trail.length && !sparks.length) { if (inked) { wipe(); inked = false; } return P.down && P.on && !still; }
    const H = side / 2, k = dt / 16; wipe(); inked = true; g.setTransform(dpr, 0, 0, dpr, (H - P.x) * dpr, (H - P.y) * dpr); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
    const edge = (x, y) => Math.max(0, 1 - Math.hypot(x - P.x, y - P.y) / (H - 8)); // se apaga antes de llegar a la orilla de la capa
    for (let i = 1; i < trail.length; i++) {
      const a = trail[i - 1], b = trail[i], age = (now - b.t) / LIFE, f = (1 - age) * edge(a.x, a.y); if (f <= .02) continue;
      g.strokeStyle = `rgb(${tone(age)})`; g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y);
      g.globalAlpha = .16 * f; g.lineWidth = 14 * f + 2; g.stroke(); g.globalAlpha = .75 * f; g.lineWidth = 3.6 * f + .6; g.stroke();
    }
    for (const s of sparks) { // estrellitas que flotan y titilan
      s.x += s.vx * k; s.y += s.vy * k; s.life -= s.dec * k; s.rot += .05 * k; const f = s.life * (.6 + .4 * Math.sin(now / 70 + s.rot * 9)) * edge(s.x, s.y); if (f <= .02) continue;
      g.globalAlpha = Math.min(1, f); g.fillStyle = `rgb(${tone(s.c * .6 + (1 - s.life) * .4)})`; star4(s.x, s.y, s.s * 1.9, s.s * .38, s.rot); g.fill();
    }
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; sparks = sparks.filter(s => s.life > 0);
    return true;
  }

  /* ── «Órbita» ── */
  function pieces() { // lo que no cambia se dibuja una sola vez: el brillo de la luna y el color del anillo
    const light = document.body.classList.contains('light'); if (art && art.light === light) return art;
    const m = document.createElement('canvas'), n = 24 * dpr; m.width = m.height = Math.ceil(n); const x = m.getContext('2d'), h = m.width / 2, r = x.createRadialGradient(h, h, 0, h, h, h), c = light ? '79,91,213' : '122,231,255';
    r.addColorStop(0, `rgba(${c},.75)`); r.addColorStop(.35, `rgba(${c},.28)`); r.addColorStop(1, `rgba(${c},0)`); x.fillStyle = r; x.fillRect(0, 0, m.width, m.width);
    const ring = g.createLinearGradient(-15, 0, 15, 0); ring.addColorStop(0, light ? '#0ea5c6' : 'rgba(122,231,255,.95)'); ring.addColorStop(.5, light ? '#7c5cf0' : 'rgba(167,139,250,.95)'); ring.addColorStop(1, light ? '#db4fae' : 'rgba(255,122,214,.9)');
    return (art = {light, glow: m, ring, back: light ? 'rgba(79,91,213,.4)' : 'rgba(159,180,255,.38)', mark: light ? 'rgba(50,60,120,.55)' : 'rgba(220,230,255,.55)', moon: light ? '#4f5bd5' : '#fff', far: light ? 'rgba(79,91,213,.55)' : 'rgba(220,230,255,.55)'});
  }
  function orbit(now, dt) {
    if (!P.on) { if (inked && !raf) setTimeout(() => { if (!P.on && mode === 'Órbita') { wipe(); inked = false; } }, 180); return false; } // se desvanece por CSS y luego se limpia
    if (!O.ok || still) { O.x = P.x; O.y = P.y; O.vx = O.vy = 0; O.ok = true; }
    const e = 1 - Math.exp(-dt / 34), px = O.x, py = O.y; O.x += (P.x - O.x) * e; O.y += (P.y - O.y) * e; // mismo paso a 60, 120 o 165 Hz
    if (Math.abs(P.x - O.x) + Math.abs(P.y - O.y) < .15) { O.x = P.x; O.y = P.y; }
    const f = 1 - Math.exp(-dt / 72); O.vx += ((O.x - px) * 16 / dt - O.vx) * f; O.vy += ((O.y - py) * 16 / dt - O.vy) * f; O.q += ((P.down ? .62 : 1) - O.q) * (1 - Math.exp(-dt / 55));
    const rest = now - P.t > REST && !P.down; O.sp += ((rest || still ? 0 : 1) - O.sp) * (1 - Math.exp(-dt / 420)); // tras unos segundos quieto la luna frena suave y deja de gastar
    O.a += (.0021 + Math.min(1, Math.hypot(O.vx, O.vy) / 14) * .006) * dt * O.sp;
    put(O.x, O.y);
    const A = pieces(), H = side / 2, tilt = -.42 + Math.max(-.35, Math.min(.35, O.vx * .02)), RX = 15 * O.q, RY = 5.4 * O.q; wipe(); inked = true;
    g.setTransform(dpr, 0, 0, dpr, H * dpr, H * dpr); g.strokeStyle = A.mark; g.lineWidth = 1; g.beginPath(); // marcas finas de precisión
    g.moveTo(0, -21); g.lineTo(0, -26); g.moveTo(0, 21); g.lineTo(0, 26); g.moveTo(-21, 0); g.lineTo(-26, 0); g.moveTo(21, 0); g.lineTo(26, 0); g.stroke();
    g.rotate(tilt); // anillo inclinado: la mitad de atrás más tenue, la de adelante más brillante (efecto planeta)
    g.lineWidth = 1.3; g.strokeStyle = A.back; g.beginPath(); g.ellipse(0, 0, RX, RY, 0, Math.PI, Math.PI * 2); g.stroke();
    g.lineWidth = 1.7; g.strokeStyle = A.ring; g.beginPath(); g.ellipse(0, 0, RX, RY, 0, 0, Math.PI); g.stroke();
    g.fillStyle = A.light ? '#7c5cf0' : '#a78bfa'; for (let i = 9; i > 0; i--) { const b = O.a - i * .075 * (.4 + .6 * O.sp), z = 1 - i / 10; g.globalAlpha = .42 * z; g.beginPath(); g.arc(Math.cos(b) * RX, Math.sin(b) * RY, .5 + 1.5 * z, 0, 6.2832); g.fill(); } // cola de cometa, sobre la órbita
    const mx = Math.cos(O.a) * RX, my = Math.sin(O.a) * RY, front = Math.sin(O.a) > 0, w = front ? 10 : 6; g.globalAlpha = front ? 1 : .6; g.drawImage(A.glow, mx - w, my - w, w * 2, w * 2);
    g.globalAlpha = 1; g.fillStyle = front ? A.moon : A.far; g.beginPath(); g.arc(mx, my, front ? 2.3 : 1.7, 0, 6.2832); g.fill();
    return !still && (O.sp > .01 || Math.abs(O.x - P.x) + Math.abs(O.y - P.y) > .1 || P.down);
  }
  function kick() { if (!raf && root && FX()) raf = requestAnimationFrame(frame); }

  function setMode(m) {
    m = ['Cruz', 'Flecha', 'Estrella', 'Órbita'].includes(m) ? m : 'Cruz';
    document.querySelectorAll('.chart-area').forEach(a => { a.classList.toggle('cur-arrow', m === 'Flecha'); a.classList.toggle('cur-star', m === 'Estrella'); a.classList.toggle('cur-orbit', m === 'Órbita'); });
    if (m === mode) return; mode = m; O.ok = false; trail = []; sparks = []; P.on = false; P.down = false;
    if (FX()) { ensure(); size(); wipe(); inked = false; lay(false); } else if (root) { if (raf) cancelAnimationFrame(raf); raf = 0; lastT = 0; root.className = shown = ''; }
  }
  addEventListener('pointermove', onMove, {passive: true, capture: true});
  addEventListener('pointerdown', onDown, {passive: true, capture: true});
  addEventListener('pointerup', onUp, {passive: true, capture: true});
  addEventListener('pointercancel', onUp, {passive: true, capture: true});
  document.addEventListener('pointerleave', onLeave);
  addEventListener('blur', onLeave);
  window.CCTStarCursor = {setMode, get mode() { return mode; }, get busy() { return !!raf; }};
})();
