/* VORTEX · Ruleta de Mi seguimiento (solo celular).
   Con el gráfico abierto, el botón «Seguimiento» de la barra de abajo enseña la moneda que estás viendo. Al deslizar el dedo sobre él hacia
   arriba o hacia abajo sale una ruleta con tus monedas, en el mismo orden de tu lista; al soltar se abre la que quedó en medio.
   · Un toque sigue abriendo la lista.  · Dejarlo presionado deja la ruleta abierta: se gira con el dedo y se toca la moneda que quieras.
   Fluidez: en cada cuadro solo cambian `transform` y `opacity` de los renglones a la vista (unos 9). La moneda se cambia UNA vez, al terminar
   de girar y con la ruleta ya cerrándose: durante el gesto no se pide ni se dibuja ningún gráfico.
   app.js solo la conecta con window.CCT_wheelHost. */
(function (root) {
  'use strict';
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), STEP = 38, EDGE = 16; // px de dedo por moneda · orilla de la pantalla donde sigue girando sola
  /* ── Cálculo sin pantalla (tests/wl-wheel.test.js) ── */
  /* Mismo orden que se ve en Mi seguimiento: primero las que no tienen sección y luego sección por sección (también las plegadas) */
  function order(symbols, groups, symGroup) {
    const g = k => (symGroup && symGroup[k]) || '', L = symbols || [];
    return L.filter(s => !g(s)).concat(...(groups || []).map(x => L.filter(s => g(s) === x.id)));
  }
  /* Al pasarse de la primera o la última, la ruleta cede un poco y ya no avanza */
  const soft = o => .8 * (1 - 1 / (1 + o * .6)), band = (p, n) => (p < 0 ? -soft(-p) : p > n - 1 ? n - 1 + soft(p - n + 1) : p);
  /* Cuánto dedo pide cada moneda: hacia la orilla de la pantalla hay poco sitio (el botón está hasta abajo), así que ahí avanza con menos */
  const steps = (y, H) => ({up: clamp((y - EDGE) / 2, 12, STEP), dn: clamp((H - EDGE - y) / 2, 12, STEP)});
  /* Dónde cae al soltar: lo que ya giró más el impulso (v = monedas por ms). Un gesto corto y rápido avanza al menos una */
  function land(pos, v, from, n) {
    let t = Math.round(clamp(pos + clamp(v * 190, -14, 14), 0, n - 1));
    if (t === from && Math.abs(v) > .003 && (pos - from) * v >= 0) t = clamp(from + Math.sign(v), 0, n - 1);
    return t;
  }
  /* Con el dedo encima, cada moneda «jala» un poco al centro: se siente como una ruleta con topes */
  const detent = p => { const n = Math.round(p), d = p - n; return n + Math.sign(d) * Math.pow(Math.abs(2 * d), 1.6) / 2; };
  /* Resorte sin rebote: llega suave y conserva la velocidad del dedo */
  function spring(s, to, dt) { const W = .0185; for (let k = Math.max(1, Math.ceil(dt / 6)), h = dt / k; k--;) { s.v += (W * W * (to - s.pos) - 2 * W * s.v) * h; s.pos += s.v * h; } return Math.abs(to - s.pos) < .012 && Math.abs(s.v) < .0006; }
  const pure = {order, band, detent, steps, land, spring, STEP, EDGE};
  if (typeof module !== 'undefined' && module.exports) { module.exports = pure; return; }

  const doc = document, html = doc.documentElement, R = 118, TH = 20 * Math.PI / 180, SEE = 4; // radio y ángulo de cada renglón del cilindro
  const calm = () => html.classList.contains('vx-lite') || (root.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  let nav, btn, face, W = null, shown = '', on = null, tapAt = 0, rollAt = 0, raf = 0, last = 0, tick = 0;
  const host = () => root.CCT_wheelHost, buzz = () => { try { navigator.vibrate && navigator.vibrate(6); } catch {} };

  /* ── Botón de la barra: la moneda abierta ── */
  function coin(k, dir) { // la moneda nueva entra girando y la anterior sale; si va rápido, solo se cambia
    if (k === shown) return; const old = face.lastElementChild, now = performance.now(), c = doc.createElement('i'); c.className = 'wlw-c'; c.innerHTML = host().row(k).badge.replace('loading="lazy"', '');
    const roll = shown && dir && on && !calm() && now - rollAt > 130 && c.animate; rollAt = now; shown = k;
    if (!roll) { face.replaceChildren(c); return; }
    while (face.children.length > 1) face.firstElementChild.remove(); face.appendChild(c);
    const o = {duration: 230, easing: 'cubic-bezier(.2,.9,.3,1)'}, y = dir > 0 ? 15 : -15;
    c.animate([{transform: `translateY(${y}px) scale(.6)`, opacity: 0}, {transform: 'none', opacity: 1}], o);
    if (old) { const a = old.animate([{transform: 'none', opacity: 1}, {transform: `translateY(${-y}px) scale(.6)`, opacity: 0}], Object.assign({fill: 'forwards'}, o)); a.onfinish = a.oncancel = () => old.remove(); }
  }
  function sync() { // la llama app.js con cada precio: si no cambió la moneda ni la pantalla, sale enseguida
    const h = host(); if (!btn || !h) return; const k = h.cur(), v = h.view() === 'chartView' && !!k;
    if (!W && k && k !== shown) coin(k, 1);
    if (v !== on) { on = v; btn.classList.toggle('wlw-on', v); if (!v) close(); }
    const t = v ? `Seguimiento. ${h.row(k, true).n} abierta: desliza arriba o abajo para cambiar de moneda` : 'Seguimiento'; if (btn.getAttribute('aria-label') !== t) btn.setAttribute('aria-label', t);
  }

  /* ── Ruleta ── */
  function open() {
    const h = host(), cur = h.cur(); let list = h.list(); if (!list.includes(cur)) list = [cur].concat(list); // la abierta no está en tu lista: sale primero para poder regresar a ella
    if (list.length < 2) return null;
    const el = doc.createElement('div'); el.className = 'wlw'; el.setAttribute('role', 'listbox'); el.setAttribute('aria-label', 'Mi seguimiento'); el.innerHTML = '<div class="wlw-d"></div>'; doc.body.appendChild(el);
    const n = nav.getBoundingClientRect(), b = btn.getBoundingClientRect(), side = n.height > n.width, H = Math.min(232, innerHeight - (side ? 16 : innerHeight - n.top + 16)), w = Math.min(236, innerWidth - 20);
    const rt = side && n.left > innerWidth / 2, x = side ? (rt ? n.left - w - 8 : n.right + 8) : clamp(b.left - 14, 10, innerWidth - w - 10), y = side ? clamp(b.top + b.height / 2 - H / 2, 8, innerHeight - H - 8) : n.top - H - 8; // celular acostado: la barra va de pie a un lado y la ruleta sale junto a ella
    el.style.cssText = `left:${x}px;top:${y}px;width:${w}px;height:${H}px;transform-origin:${side ? (rt ? w : 0) + 'px ' + (b.top + b.height / 2 - y) + 'px' : (b.left + b.width / 2 - x) + 'px 100%'}`;
    const i = list.indexOf(cur); W = {el, box: el.firstElementChild, list, i0: i, c: i, pos: i, v: 0, rows: new Map(), mode: 'drag', stay: false, H};
    paint(); void el.offsetWidth; el.classList.add('in');
    el.addEventListener('pointerdown', e => down(e, el)); el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', cancel); el.addEventListener('contextmenu', e => e.preventDefault());
    clearInterval(tick); tick = setInterval(prices, 1000); return W;
  }
  function row(i) {
    const k = W.list[i], d = host().row(k), r = doc.createElement('div'); r.className = 'wlw-r'; r.dataset.i = i; r.setAttribute('role', 'option');
    r.innerHTML = `<i class="wlw-t"></i>${d.badge.replace('loading="lazy"', '')}<span class="wlw-n"><b></b><small></small></span><span class="wlw-p"><b></b><small></small></span>`;
    const q = s => r.querySelector(s); q('.wlw-n b').textContent = d.n; q('.wlw-n small').textContent = d.sub; if (d.tag) q('.wlw-t').style.background = d.tag; // textContent: el nombre de una sección lo escribe la persona
    r._p = q('.wlw-p b'); r._c = q('.wlw-p small'); quote(r, d); W.box.appendChild(r); return r;
  }
  function quote(r, d) { if (r._p.textContent !== d.price) r._p.textContent = d.price; if (r._c.textContent !== d.pct) { r._c.textContent = d.pct; r._c.className = d.up == null ? '' : d.up ? 'positive' : 'negative'; } }
  function prices() { if (W) W.rows.forEach((r, i) => quote(r, host().row(W.list[i]))); }
  function paint() {
    const b = band(W.pos, W.list.length), p = W.mode === 'drag' && !W.edge && b === W.pos ? detent(b) : b, a = Math.max(0, Math.ceil(p - SEE)), z = Math.min(W.list.length - 1, Math.floor(p + SEE)), flat = calm();
    W.rows.forEach((r, i) => { if (i < a || i > z) { r.remove(); W.rows.delete(i); } });
    for (let i = a; i <= z; i++) {
      let r = W.rows.get(i); if (!r) W.rows.set(i, r = row(i));
      const d = i - p, g = d * TH, c = Math.cos(g); r.style.transform = flat ? `translate3d(0,${(d * 40).toFixed(1)}px,0)` : `translate3d(0,${(R * Math.sin(g)).toFixed(2)}px,${(R * (c - 1)).toFixed(2)}px) rotateX(${(-g * 57.2958).toFixed(2)}deg)`;
      r.style.opacity = clamp(1.12 - Math.abs(d) * .27, 0, 1).toFixed(3);
    }
    const c = clamp(Math.round(p), 0, W.list.length - 1), m = W.rows.get(c);
    if (c !== W.c) { const dir = c - W.c; W.c = c; buzz(); coin(W.list[c], dir); }
    if (m !== W.m) { if (W.m) W.m.classList.remove('on'); W.m = m; if (m) m.classList.add('on'); }
  }
  function frame(t) {
    raf = 0; if (!W) return; const dt = clamp(t - last, 1, 40); last = t; let go = false;
    if (W.mode === 'drag' && W.edge) { W.spin = Math.min(.016, (W.spin || .003) + dt * 7e-6); const q = clamp(W.pos + W.edge * W.spin * dt, -.6, W.list.length - .4); W.p0 += q - W.pos; W.pos = q; W.v = 0; go = true; } // el dedo llegó a la orilla: sigue girando sola, cada vez un poco más rápido
    else if (W.mode === 'fling') { if (spring(W, W.to, dt)) { W.pos = W.to; W.v = 0; W.mode = 'rest'; paint(); rest(); return; } go = true; }
    paint(); if (go) run();
  }
  function run() { if (!raf) { if (performance.now() - last > 60) last = performance.now() - 16; raf = requestAnimationFrame(frame); } }
  function rest() { if (!W.pick) return; const w = W, k = w.list[w.to]; w.el.classList.add('ok'); w.end = setTimeout(() => { if (W === w) finish(k); }, 110); }
  function finish(k) { close(true); if (k === host().cur()) return; requestAnimationFrame(() => requestAnimationFrame(() => { try { host().pick(k); } finally { sync(); } })); } // primero arranca el cierre (tarjeta gráfica) y luego se cambia el gráfico
  function close(ok) {
    if (!W) return; const w = W; W = null; clearTimeout(w.end); clearInterval(tick); cancelAnimationFrame(raf); raf = 0; btn.classList.remove('wlw-drag');
    w.el.classList.remove('in'); w.el.classList.add('out'); setTimeout(() => w.el.remove(), 240); if (ok !== true) sync(); // sin elegir: el botón regresa a la moneda abierta
  }

  /* ── Dedo ── */
  let G = null; // gesto en curso
  function down(e, el) {
    if (G || !e.isPrimary || (e.pointerType === 'mouse' && e.button)) return; if (el === btn && (!on || !host())) return;
    const S = el === btn ? steps(e.clientY, innerHeight) : {up: STEP, dn: STEP}; G = {id: e.pointerId, el, y: e.clientY, S, moved: false, t: [[performance.now(), e.clientY]], hold: 0}; try { el.setPointerCapture(e.pointerId); } catch {}
    if (W) { clearTimeout(W.end); W.el.classList.remove('ok'); W.mode = 'hold'; W.v = 0; } // la agarras a medio giro: se queda donde va
    else G.hold = setTimeout(() => { if (G && !G.moved && open()) { G.held = true; W.stay = true; W.mode = 'hold'; buzz(); } }, 300);
  }
  function move(e) {
    if (!G || e.pointerId !== G.id) return; const y = e.clientY;
    if (!G.moved) { if (Math.abs(y - G.y) < 8) return; clearTimeout(G.hold); if (!W && !open()) { G.dead = G.moved = true; return; } G.moved = true; G.y += Math.sign(y - G.y) * 8; if (G.el === btn) { W.stay = false; btn.classList.add('wlw-drag'); } W.p0 = clamp(W.pos, 0, W.list.length - 1); W.mode = 'drag'; W.edge = 0; W.pick = false; }
    if (G.dead || !W) return; const dy = G.y - y, now = performance.now(); // el renglón sigue al dedo: subir el dedo trae las de abajo
    W.pos = W.p0 + dy / (dy > 0 ? G.S.up : G.S.dn);
    const dn = G.el === btn && dy < -4 && y > innerHeight - EDGE, ab = G.el === btn && dy > 4 && y < EDGE; W.edge = dn ? -1 : ab ? 1 : 0; if (!W.edge) W.spin = 0;
    G.t.push([now, y]); while (G.t.length > 2 && now - G.t[0][0] > 90) G.t.shift();
    run(); e.preventDefault();
  }
  function up(e) {
    if (!G || e.pointerId !== G.id) return; const g = G; G = null; clearTimeout(g.hold); if (g.el === btn && (g.moved || g.held)) tapAt = Date.now(); // ese toque ya no abre la lista
    btn.classList.remove('wlw-drag'); if (!W || g.dead) return;
    const n = W.list.length, a = g.t[0], z = g.t[g.t.length - 1];
    if (g.moved) { const p0 = band(W.pos, n), p1 = p0 === W.pos && !W.edge ? detent(p0) : p0, late = performance.now() - z[0] > 70, dy = a[1] - z[1], v = late || W.edge ? 0 : dy / Math.max(8, z[0] - a[0]) / (dy > 0 ? g.S.up : g.S.dn); W.edge = 0; W.pos = p1; W.to = land(W.pos, v, clamp(Math.round(W.p0), 0, n - 1), n); W.v = clamp(v, -.04, .04); W.pick = !W.stay; }
    else if (g.held) return; // se queda abierta
    else { const r = g.el !== btn && doc.elementFromPoint(e.clientX, e.clientY), k = r && r.closest && r.closest('.wlw-r'); if (g.el === btn) { close(); return; } W.pos = band(W.pos, n); W.to = k ? +k.dataset.i : clamp(Math.round(W.pos), 0, n - 1); W.pick = !!k; }
    W.mode = 'fling'; if (calm()) { W.pos = W.to; W.v = 0; } run();
  }
  function cancel(e) { if (!G || e.pointerId !== G.id) return; clearTimeout(G.hold); G = null; close(); } // el sistema se quedó con el dedo: no se cambia nada

  function init() {
    if (html.classList.contains('vx-tab') || doc.body.classList.contains('pane')) return; // la tablet tiene su lista al lado del gráfico
    nav = doc.querySelector('.bottom-nav'); btn = nav && nav.querySelector('[data-view="watchView"]'); const ic = btn && btn.querySelector('span'); if (!ic || !host()) return;
    face = doc.createElement('i'); face.className = 'wlw-f'; face.setAttribute('aria-hidden', 'true'); ic.appendChild(face);
    btn.addEventListener('pointerdown', e => down(e, btn)); btn.addEventListener('pointermove', move); btn.addEventListener('pointerup', up); btn.addEventListener('pointercancel', cancel);
    btn.addEventListener('contextmenu', e => { if (on) e.preventDefault(); });
    nav.addEventListener('click', e => { if (Date.now() - tapAt < 450 && btn.contains(e.target)) { e.stopPropagation(); e.preventDefault(); } }, true);
    doc.addEventListener('pointerdown', e => { if (W && !G && !W.el.contains(e.target) && !btn.contains(e.target)) close(); }, true); // tocar fuera la cierra sin cambiar nada
    doc.addEventListener('visibilitychange', () => { if (doc.hidden) { if (G) { clearTimeout(G.hold); G = null; } close(); } }); addEventListener('resize', () => close()); doc.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
    doc.addEventListener('vx:view', sync); sync();
  }
  root.CCTWheel = Object.assign({sync, close, state: () => W && {mode: W.mode, pos: W.pos, c: W.c, n: W.list.length, k: W.list[W.c]}}, pure);
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', () => setTimeout(init, 0)); else setTimeout(init, 0);
})(typeof window !== 'undefined' ? window : globalThis);
