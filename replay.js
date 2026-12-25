/* VORTEX · Repetición de mercado
   Un solo reloj (requestAnimationFrame) mueve todo: la vela se va formando, la cámara se desliza con ella y los botones, la línea de tiempo
   y el teclado solo cambian «a dónde» va ese reloj. Nada aparece de golpe: arranque, pausa, pasos y regreso llevan aceleración y frenado.
   pos = velas completas + avance de la que se está formando (120.4 → 120 cerradas y la 121 va al 40 %).
   Apertura, máximo, mínimo y cierre son los reales; el recorrido DENTRO de cada vela es estimado (ver walk).
   app.js pasa un «host» con las velas, la cámara y el dibujo: este archivo no toca nada más de la app. */
(function (root) {
  'use strict';
  const SPEEDS = [.5, 1, 2, 3, 5, 10, 25], MIN = 30; // velas por segundo · velas mínimas de historia antes del inicio
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), ease = x => .5 - Math.cos(Math.PI * clamp(x, 0, 1)) / 2;
  /* Acerca un valor a su objetivo con arranque y frenado suaves; conserva la velocidad si el objetivo cambia a medio camino. */
  function damp(cur, to, vel, time, dt) {
    const w = 2 / Math.max(.0001, time), x = w * dt, e = 1 / (1 + x + .48 * x * x + .235 * x * x * x), d = cur - to, t = (vel + w * d) * dt;
    let v = (vel - w * t) * e, r = to + (d + t) * e; if ((to - cur > 0) === (r > to)) { r = to; v = 0; } return [r, v];
  }
  /* Precio estimado dentro de la vela: alcista = apertura → mínimo → máximo → cierre; bajista = apertura → máximo → mínimo → cierre. */
  function walk(c, f) { // [precio, máximo y mínimo recorridos hasta ese momento]
    const P = c.c >= c.o ? [c.o, c.l, c.h, c.c] : [c.o, c.h, c.l, c.c], D = [0, 1, 2].map(i => Math.abs(P[i + 1] - P[i])), S = D[0] + D[1] + D[2]; if (!(S > 0)) return [c.c, c.h, c.l];
    let a = 0, p = c.o, h = c.o, l = c.o;
    for (let i = 0; i < 3; i++) { const w = D[i] / S * .7 + .1, u = clamp((f - a) / w, 0, 1); p = P[i] + (P[i + 1] - P[i]) * ease(u); if (p > h) h = p; if (p < l) l = p; if (u < 1) break; a += w; }
    return [p, h, l];
  }
  const path = (c, f) => f >= 1 ? c.c : f <= 0 ? c.o : walk(c, f)[0];
  function form(c, f) { // la vela tal como iría al f % de su tiempo; al 100 % es exactamente la real
    if (f >= 1) return c; const q = walk(c, Math.max(0, f)); return {t: c.t, o: c.o, h: q[1], l: q[2], c: q[0], v: (c.v || 0) * Math.max(0, f)};
  }
  const barOf = pos => { const k = Math.max(0, Math.ceil(pos - 1e-6) - 1); return {k, f: clamp(pos - k, 0, 1)}; };

  function create(H) {
    let R = null, picking = false, bar = null, cut = null, raf = 0, last = 0, hoverX = null, back = null, gone = null, aheadLast = 0, fadeIn = null;
    let sp = 1; try { const v = +localStorage.getItem('vx_replay_speed'); if (SPEEDS.includes(v)) sp = v; } catch {}
    const now = () => performance.now(), doc = root.document, area = H.area, RED = H.reduced;

    /* ───── Reloj ───── */
    const margin = () => { const g = H.geo(), gut = g && g.plotW > 0 ? g.gutter / g.plotW : 0; return gut > .1 ? 1.5 : clamp(H.visible * .18, 2.5, 60); }; // aire a la derecha para ver nacer la vela
    function wake() { if (!raf && R) { last = 0; raf = requestAnimationFrame(tick); } }
    function tick(t) {
      raf = 0; if (!R) return; const dt = last ? clamp((t - last) / 1000, .001, .05) : .016; last = t; let live = false;
      if (R.goal != null) { // paso, línea de tiempo o botón: viaja hasta ahí
        if (RED) { R.pos = R.goal; R.goal = null; } else {
          const far = Math.abs(R.goal - R.pos), r = damp(R.pos, R.goal, R.vel, far > 4 || R.fast ? .3 : .17, dt); R.pos = r[0]; R.vel = r[1]; if (far > 4) R.fast = true;
          if (Math.abs(R.goal - R.pos) < .004) { R.pos = R.goal; R.goal = null; R.vel = 0; R.fast = false; } }
        live = true;
      } else {
        const to = R.playing && t >= R.hold ? sp : 0; R.rate = RED ? to : R.rate + (to - R.rate) * (1 - Math.exp(-dt / (to ? .26 : R.rate > 4 ? .05 : .1))); if (!to && R.rate < .05) R.rate = 0; // acelera al reproducir y frena al pausar
        if (R.rate > 0) R.pos += R.rate * dt; if (R.rate > 0 || R.playing) live = true;
      }
      if (R.pos >= R.all.length) { R.pos = R.all.length; R.rate = R.vel = 0; if (R.goal != null && R.goal >= R.pos) R.goal = null; if (R.playing) { R.playing = false; } R.end = true; } else R.end = false;
      const m = margin(); if (RED) R.m = m; else R.m += (m - R.m) * (1 - Math.exp(-dt / .25)); if (Math.abs(m - R.m) > .01) live = true;
      if (R.follow && R.off) { if (RED) R.off = 0; else { const r = damp(R.off, 0, R.offV, R.intro ? .42 : .26, dt); R.off = r[0]; R.offV = r[1]; if (Math.abs(R.off) < .004) R.off = R.offV = 0; else live = true; } }
      if (R.ghosts && t - R.g0 > 1000) { R.ghosts = null; R.intro = false; } if (R.ghosts) live = true;
      put(t); paint(t); if (H.busy()) H.schedule(); else H.render();
      if (live) raf = requestAnimationFrame(tick); else { last = 0; settle(); }
    }
    function put(t) { // pone en el gráfico la vela que toca
      let {k, f} = barOf(R.pos); const q = R.all; k = Math.min(k, q.length - 1); if (RED) f = 1;
      const moved = k !== R.k;
      if (moved && k > R.k && R.cost > 12 && t - R.at < R.cost * 1.6 && (R.playing || R.goal != null)) { k = R.k; f = 1; } // indicadores pesados: las velas llegan en grupitos y la cámara no se detiene
      const c = form(q[k], f);
      if (k === R.k) { if (f === R.f) return; H.candles[k] = c; }
      else {
        const was = H.candles.length; if (k === R.k + 1) { H.candles[R.k] = q[R.k]; H.candles.push(c); } else { const a = q.slice(0, k); a.push(c); H.candles = a; }
        if (k < R.k) H.purge(k + 1); if (!R.follow) H.shift(k + 1 - was);
      }
      const nw = k !== R.k, gap = R.cost < 2.5 ? 0 : Math.max(33, R.cost * 6); R.k = k; R.f = f; R.dirty = true;
      if (nw || f === 1 || t - R.at >= gap) calc();
      if (H.sim) H.sim.feed(q, k, f); if (nw || t - R.hAt > 60) { R.hAt = t; H.header(); }
    }
    function calc() { const a = now(); H.recalc(); const d = now() - a; R.cost = R.cost ? R.cost * .7 + d * .3 : d; R.at = now(); R.dirty = false; }
    function settle() { if (R && R.dirty) { calc(); H.schedule(); } H.header(); paint(now(), true); }
    /* La cámara se calcula en cada dibujo, así acercar o alejar mientras corre no la descoloca. Si arrastras el gráfico te suelta y queda «Seguir». */
    function camera() {
      if (!R) return;
      if (R.follow && H.panning()) { R.follow = false; R.off = R.offV = 0; paint(now(), true); }
      if (R.follow) H.pan = H.candles.length - (Math.min(R.pos, RED ? R.k + 1 : R.pos) + R.m + R.off);
    }
    function follow() { if (!R) return; if (!R.follow) { R.off = H.candles.length - H.pan - R.pos - R.m; R.offV = 0; R.follow = true; } paint(now(), true); wake(); }

    /* ───── Acciones ───── */
    function start() {
      if (R) return exit(); if (picking) return cancel(); if (H.candles.length < 60) return H.toast('Espera a que carguen las velas');
      picking = true; hoverX = null; H.pickMode(true); build(); H.schedule();
    }
    function cancel() { picking = false; H.pickMode(false); dropCut(); const was = back; back = null; if (was) return begin(was.idx, was); build(); H.schedule(); }
    function begin(idx, keep) {
      picking = false; back = null; H.pickMode(false); H.stop();
      const all = H.candles.slice(); if (all.length < MIN + 2) { build(); return; }
      idx = clamp(Math.round(idx), MIN, all.length - 2); const end0 = Math.min(all.length - H.pan, idx + 1 + H.visible * .94), t = now(), gh = RED ? null : all.slice(idx + 1, Math.min(all.length, Math.ceil(end0) + 2)); fadeIn = null;
      R = {all, pos: idx + 1, start: keep ? keep.start : idx, k: idx, f: 1, playing: false, rate: 0, goal: null, vel: 0, follow: true, off: 0, offV: 0, m: 0, cost: 0, at: 0, hAt: 0, hold: 0, dirty: false, end: false, ghosts: gh && gh.length ? gh : null, g0: t, intro: true, fast: false, ah: aheadLast, ahAt: t};
      H.candles = all.slice(0, idx + 1); H.purge(0); R.m = margin(); R.off = RED ? 0 : end0 - R.pos - R.m; calc(); H.header(); if (H.sim) H.sim.start(all, idx);
      if (cut && !RED) { const c = cut; cut = null; gone = {c, idx}; place(c, idx); c.classList.add('go'); setTimeout(() => { c.remove(); if (gone && gone.c === c) gone = null; }, 700); } else dropCut();
      build(); wake();
    }
    function pickAt(x) { const g = H.geo(); if (!picking || !g || !g.step) return; begin(idxAt(x, g)); }
    const idxAt = (x, g) => clamp(Math.round(g.start + (x - g.left) / g.step - .5), Math.min(MIN, H.candles.length - 2), H.candles.length - 2);
    function quick(k) { const n = H.candles.length; if (k === 'rnd') { const lo = Math.max(MIN + 20, Math.floor(n * .12)), hi = Math.max(lo + 1, n - 60); begin(lo + Math.random() * (hi - lo)); } else begin(n - 1 - (+k)); }
    function play() { if (!R) return; if (R.playing) return pause(); if (R.pos >= R.all.length) return exit(); if (R.goal != null) { R.goal = null; R.vel = 0; R.fast = false; } R.playing = true; R.hold = R.ghosts ? R.g0 + 650 : 0; if (!R.follow) follow(); paint(now(), true); wake(); }
    function pause() { if (!R) return; R.playing = false; paint(now(), true); wake(); }
    function go(pos, keepPlay) { if (!R) return; if (!keepPlay) R.playing = false; R.rate = 0; R.goal = clamp(pos, MIN, R.all.length); if (!R.follow) follow(); paint(now(), true); wake(); }
    function step(n) { if (!R) return; const b = R.goal != null ? R.goal : R.pos; go(n > 0 ? Math.floor(b + 1e-6) + n : Math.ceil(b - 1e-6) + n); } // completa la vela a medias y avanza; si repites rápido, se acumulan
    function speed(v) { if (!SPEEDS.includes(v)) return; sp = v; try { localStorage.setItem('vx_replay_speed', String(v)); } catch {} paint(now(), true); }
    function nudge(d) { speed(SPEEDS[clamp(SPEEDS.indexOf(sp) + d, 0, SPEEDS.length - 1)]); }
    function live(k) { if (!R) return; const a = R.all, z = a[a.length - 1]; if (k.t === z.t) a[a.length - 1] = k; else if (k.t > z.t) a.push(k); paint(now()); } // el vivo se sigue guardando para cuando salgas
    function restore() { const end = H.candles.length - H.pan, all = R.all, st = {idx: R.k, start: R.start}; cancelAnimationFrame(raf); raf = 0; R = null; H.candles = all; H.recalc(); H.header(); H.pan = all.length - end; if (H.sim) H.sim.end(); return st; }
    function repick() { if (!R) return; back = restore(); picking = true; hoverX = null; H.pickMode(true); build(); H.schedule(); }
    function exit(fly = true) { // vuelve al presente recorriendo el tramo que faltaba
      if (picking) { picking = false; H.pickMode(false); dropCut(); if (back) back = null; build(); if (!fly) return; H.schedule(); H.reload(); return; }
      if (!R) return; const from = R.k + 1; restore(); build(); if (!fly) return;
      const max = H.visible * 3; if (H.pan > max) H.pan = max; fadeIn = RED ? null : {from, t0: now()};
      H.fly(0, clamp(520 + H.pan * 5, 520, 1200), () => H.reload());
    }

    /* ───── Dibujo dentro del gráfico ───── */
    function draw(g, C) { // las velas del «futuro» se recogen de derecha a izquierda al empezar; un punto de luz marca el precio mientras corre
      if (!R) return; const t = now();
      if (R.ghosts) { const G = R.ghosts, n = G.length, i0 = R.all.indexOf(G[0]);
        g.save(); for (let j = 0; j < n; j++) { const c = G[j], e = ease((t - R.g0 - (1 - j / n) * 380) / 400); if (e >= 1) continue; const x = C.X(i0 + j), o = C.Y(c.o), k = C.Y(c.c), mid = (o + k) / 2, s = 1 - e; if (!Number.isFinite(x)) continue;
          g.globalAlpha = .9 * s; g.fillStyle = c.c >= c.o ? C.up : C.down; const y = v => mid + (v - mid) * s; g.fillRect(x - .5, y(C.Y(c.h)), 1, Math.max(1, y(C.Y(c.l)) - y(C.Y(c.h)))); g.fillRect(x - C.w / 2, Math.min(y(o), y(k)), C.w, Math.max(1, Math.abs(o - k) * s)); }
        g.restore(); }
      if (!RED && (R.playing || R.rate > 0 || R.goal != null)) { const c = H.candles[R.k]; if (!c) return; const x = C.X(R.k), y = C.Y(c.c), p = t % 1300 / 1300, col = c.c >= c.o ? C.up : C.down;
        g.save(); g.fillStyle = col; g.globalAlpha = .26 * (1 - p); g.beginPath(); g.arc(x, y, 3 + 11 * ease(p), 0, 7); g.fill(); g.globalAlpha = 1; g.beginPath(); g.arc(x, y, 2.6, 0, 7); g.fill(); g.restore(); }
    }
    const fade = () => { if (!fadeIn) return null; const p = (now() - fadeIn.t0) / 700; if (p >= 1) { fadeIn = null; return null; } return {n: fadeIn.from, a: ease(p)}; }; // al volver al presente, las velas que faltaban aparecen con desvanecido
    /* Espacio a la derecha para lo que un indicador dibuja en barras futuras: se mantiene estable mientras el indicador se recalcula. */
    function ahead(m) { if (!R) { aheadLast = m; return m; } const t = now(); if (m >= R.ah - .5) { R.ah += (m - R.ah) * .2; R.ahAt = t; } else if (t - R.ahAt > 4000) R.ah += (m - R.ah) * .06; return R.ah < .05 ? 0 : R.ah; }

    /* ───── Elegir el punto de inicio ───── */
    function dropCut() { if (cut) cut.remove(); cut = null; }
    function place(el, idx) { const g = H.geo(); if (!g) return; const x = g.left + (idx - g.start + 1) * g.step; el.style.transform = `translate3d(${x}px,0,0)`; el.style.setProperty('--w', Math.max(0, g.w - g.right - x) + 'px'); el.style.height = (g.h - g.axisH) + 'px'; }
    function hover(x) { hoverX = x; if (picking) onRender(); }
    function onRender() { // la línea de corte sigue al ratón y también al gráfico si lo desplazas
      if (gone) place(gone.c, gone.idx); if (!picking) return; const g = H.geo(); if (hoverX == null || !g || hoverX < g.left || hoverX > g.w - g.right) { if (cut) cut.classList.remove('on'); return; }
      if (!cut) { cut = doc.createElement('div'); cut.className = 'rp-cut'; cut.innerHTML = '<i></i><b></b><span></span>'; area.appendChild(cut); void cut.offsetWidth; }
      const i = idxAt(hoverX, g), c = H.candles[i]; place(cut, i); cut.classList.add('on'); cut.classList.toggle('flip', hoverX > (g.w - g.right) * .72); if (c) cut.lastChild.textContent = H.when(c.t);
    }

    /* ───── Barra de control: se crea una vez y solo se actualiza lo que cambia ───── */
    const ic = (d, s = 17) => `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
    const IC = {x: ic('<path d="M6 6l12 12M18 6 6 18"/>'), cut: ic('<path d="M12 3v4M12 17v4M12 10v4"/><path d="M7 8 3 12l4 4M17 8l4 4-4 4"/>'), home: ic('<path d="M4 5v5h5"/><path d="M4.6 10A8 8 0 1 1 4 13.5"/>'), prev: ic('<path d="M7 6v12"/><path d="M18 6.5v11L10 12z" fill="currentColor"/>'), next: ic('<path d="M17 6v12"/><path d="M6 6.5v11L14 12z" fill="currentColor"/>'), ten: ic('<path d="M4 6.5v11L11 12z" fill="currentColor"/><path d="M12.5 6.5v11L19.5 12z" fill="currentColor"/>'), aim: ic('<circle cx="12" cy="12" r="3"/><path d="M12 3v4M12 17v4M3 12h4M17 12h4"/>'), rnd: ic('<path d="M4 7h3c5 0 5 10 10 10h3M4 17h3c1.7 0 2.8-1.1 3.7-2.600M13.3 9.600C14.2 8.1 15.3 7 17 7h3"/><path d="m17.5 4.5 2.5 2.5-2.5 2.500M17.5 14.5 20 17l-2.5 2.5"/>', 15)};
    const PP = '<svg class="rp-ic" viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path class="pl" d="M8.5 5.600v12.800c0 .8.9 1.3 1.6.8l9-6.400a1 1 0 0 0 0-1.600l-9-6.400c-.7-.5-1.6 0-1.6.8z"/><g class="pa"><rect x="6.5" y="5" width="4" height="14" rx="1.3"/><rect x="13.5" y="5" width="4" height="14" rx="1.3"/></g></svg>';
    const btn = (a, t, h, c = '') => `<button type="button" data-rp="${a}" class="${c}" title="${t}" aria-label="${t}">${h}</button>`;
    let E = {}, pt = 0, sc = false;
    function close(el) { el.id = ''; el.classList.add('out'); el.inert = true; setTimeout(() => el.remove(), RED ? 0 : 240); }
    function build() {
      H.button(!!(R || picking)); area.classList.toggle('rp-on', !!R); const kind = R ? 'run' : picking ? 'pick' : ''; if (bar && bar.dataset.kind === kind) { paint(now(), true); return; }
      if (bar) { close(bar); bar = null; E = {}; } if (!kind) return;
      bar = doc.createElement('div'); bar.id = 'rpBar'; bar.className = 'rp-bar rp-' + kind; bar.dataset.kind = kind; bar.setAttribute('role', 'group'); bar.setAttribute('aria-label', 'Repetición de mercado');
      if (kind === 'pick') { const n = H.candles.length;
        bar.innerHTML = `<div class="rp-row"><span class="rp-tag">Repetición</span><span class="rp-hint">Toca la vela donde quieres empezar</span>${btn('exit', 'Cancelar', IC.x, 'rp-x')}</div><div class="rp-row rp-quick"><small>O empieza hace</small>${[50, 100, 300].filter(v => n - v > MIN + 5).map(v => `<button type="button" data-q="${v}">${v} velas</button>`).join('')}<button type="button" data-q="rnd" title="Un punto al azar de la historia cargada">${IC.rnd}Al azar</button></div>`; }
      else bar.innerHTML = `<div class="rp-line"><i class="rp-mark"></i><i class="rp-knob"></i><input type="range" class="rp-seek" step="1" aria-label="Línea de tiempo de la repetición"></div>
        <div class="rp-row"><span class="rp-info" title="Apertura, máximo, mínimo y cierre son los reales. El recorrido dentro de cada vela es estimado."><b></b><small></small></span>
        <span class="rp-ctl">${btn('home', 'Volver al punto de inicio', IC.home, 'rp-wide')}${btn('prev', 'Retroceder una vela (Shift + ←)', IC.prev)}<button type="button" data-rp="play" class="rp-play">${PP}</button>${btn('next', 'Avanzar una vela (Shift + →)', IC.next)}${btn('ten', 'Avanzar 10 velas', IC.ten, 'rp-wide')}</span>
        <span class="rp-end"><button type="button" data-rp="speed" class="rp-spd" title="Velocidad (Shift + ↑ ↓)" aria-haspopup="true" aria-expanded="false"></button>${btn('follow', 'Seguir la vela', IC.aim, 'rp-fol')}${btn('pick', 'Elegir otro punto de inicio', IC.cut)}${btn('exit', 'Salir y volver al vivo', IC.x, 'rp-x')}</span></div>
        <div class="rp-speeds" role="group" aria-label="Velocidad" hidden>${SPEEDS.map(v => `<button type="button" data-sp="${v}">${v}×</button>`).join('')}</div>`;
      for (const ev of ['pointerdown', 'dblclick', 'wheel', 'contextmenu']) bar.addEventListener(ev, e => e.stopPropagation(), {passive: true});
      bar.addEventListener('click', onClick); area.appendChild(bar);
      if (kind === 'run') { const q = s => bar.querySelector(s); E = {line: q('.rp-line'), seek: q('.rp-seek'), when: q('.rp-info b'), info: q('.rp-info small'), play: q('.rp-play'), spd: q('.rp-spd'), fol: q('.rp-fol'), sps: q('.rp-speeds'), home: q('[data-rp=home]'), prev: q('[data-rp=prev]'), next: q('[data-rp=next]'), ten: q('[data-rp=ten]')};
        E.seek.addEventListener('input', () => { sc = true; go(+E.seek.value); }); E.seek.addEventListener('change', () => { sc = false; E.seek.blur(); }); }
      paint(now(), true);
    }
    const set = (el, k, v) => { if (el[k] !== v) el[k] = v; };
    function paint(t, force) {
      if (!R || !E.line) return; const N = R.all.length, a = MIN, frac = v => clamp((v - a) / Math.max(1, N - a), 0, 1);
      E.line.style.setProperty('--p', frac(sc && R.goal != null ? R.goal : R.pos).toFixed(4)); if (!force && t - pt < 80) return; pt = t; // los textos, unas 12 veces por segundo
      E.line.style.setProperty('--s', frac(R.start + 1).toFixed(4)); set(E.seek, 'min', String(a)); set(E.seek, 'max', String(N)); if (!sc) set(E.seek, 'value', String(Math.round(R.pos)));
      const k = barOf(R.pos).k, d = k - R.start, left = N - 1 - k; set(E.when, 'textContent', H.when(R.all[Math.min(k, N - 1)].t)); set(E.info, 'textContent', left ? `${d < 0 ? '−' : '+'}${Math.abs(d)} · faltan ${left}` : 'Llegaste al presente'); E.seek.setAttribute('aria-valuetext', E.when.textContent);
      const lab = R.playing ? 'Pausa (espacio)' : R.end ? 'Volver al vivo' : 'Reproducir (espacio)'; if (E.play.title !== lab) { E.play.title = lab; E.play.setAttribute('aria-label', lab); }
      E.play.classList.toggle('on', R.playing); set(E.spd, 'textContent', sp + '×'); E.fol.classList.toggle('on', R.follow); E.fol.setAttribute('aria-pressed', String(R.follow));
      set(E.prev, 'disabled', R.pos <= MIN); set(E.next, 'disabled', R.end); set(E.ten, 'disabled', R.end); set(E.home, 'disabled', Math.abs(R.pos - R.start - 1) < .01);
      for (const b of E.sps.children) b.classList.toggle('on', +b.dataset.sp === sp);
    }
    function speeds(on) { if (!E.sps) return; E.sps.hidden = !on; E.spd.setAttribute('aria-expanded', String(on)); }
    function onClick(e) {
      const b = e.target.closest('button'); if (!b) return; if (e.detail) b.blur(); if (b.dataset.q) return quick(b.dataset.q); if (b.dataset.sp) { speed(+b.dataset.sp); speeds(false); return; }
      const a = b.dataset.rp; if (a === 'speed') return speeds(E.sps.hidden); speeds(false);
      if (a === 'play') play(); else if (a === 'next') step(1); else if (a === 'ten') step(10); else if (a === 'prev') step(-1); else if (a === 'home') go(R.start + 1); else if (a === 'follow') follow(); else if (a === 'pick') repick(); else if (a === 'exit') { if (picking) cancel(); else exit(); }
    }
    if (doc) {
      doc.addEventListener('keydown', e => {
        if (!R && !picking) return; const g = e.target; if (/^(input|textarea|select)$/i.test(g.tagName || '') || g.isContentEditable || doc.querySelector('.cfg-overlay')) return;
        if (e.key === 'Escape') { if (picking) cancel(); else if (E.sps && !E.sps.hidden) speeds(false); else exit(); return; } if (!R) return;
        const f = e.key === ' ' ? play : !e.shiftKey ? null : {ArrowRight: () => step(1), ArrowLeft: () => step(-1), ArrowUp: () => nudge(1), ArrowDown: () => nudge(-1)}[e.key]; if (f) { e.preventDefault(); if (g.blur && g.tagName === 'BUTTON') g.blur(); f(); }
      });
      area.addEventListener('pointermove', e => { if (picking && e.pointerType === 'mouse') hover(e.target.closest('#rpBar,.chart-symhead') ? null : e.clientX - area.getBoundingClientRect().left); });
      area.addEventListener('pointerleave', () => { if (picking) hover(null); });
    }
    return {start, exit, cancel, fly: (to, ms) => H.fly(to, ms), pickAt, live, follow, camera, draw, fade, ahead, onRender, wake, play, step, go, speed,
      on: () => !!R, picking: () => picking, moving: () => !!(R && (R.playing || R.goal != null || R.rate > 0 || R.off)), playing: () => !!(R && (R.playing || R.goal != null)),
      left: iv => R && R.f < 1 && sp <= 3 && R.goal == null && iv > 0 ? iv * (1 - R.f) : null, state: () => R && {pos: R.pos, k: R.k, f: R.f, n: R.all.length, playing: R.playing, follow: R.follow, off: R.off, start: R.start, cost: R.cost, speed: sp}};
  }
  const api = {SPEEDS, MIN, damp, path, form, barOf, create};
  if (typeof module !== 'undefined' && module.exports) module.exports = api; root.CCTReplay = api;
})(typeof window !== 'undefined' ? window : globalThis);
