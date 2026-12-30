/* VORTEX · Novedad «Ecos»: ventana con una demostración que se puede tocar (mismo formato que la de Gravedad Cero, estilos .gz-nov de sim.css).
   Sale una sola vez por cuenta, con sesión iniciada y sin otra ventana abierta; con Gratis invita al plan Plus. Se vuelve a ver en Novedades («Ver la demostración»).
   Las velas son de ejemplo y los finales son distintos a propósito: Ecos enseña historia, no predice. Solo existe donde existe Ecos (CCTEco.on). */
(function () {
  'use strict';
  if (typeof window === 'undefined' || !window.CCTEco || !CCTEco.on) return;
  const KEY = 'cct_nov_eco', RED = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), ease = k => 1 - Math.pow(1 - clamp(k, 0, 1), 3);
  const seen = () => { try { return localStorage.getItem(KEY) === '1'; } catch { return true; } }, mark = () => { try { localStorage.setItem(KEY, '1'); } catch {} };
  const ic = p => `<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
  /* Forma de ejemplo: expansión bajista y rango. Cada eco tiene la misma forma con su propio detalle y un final distinto. */
  const NP = 30, NF = 15, SHAPE = i => (i < 10 ? 100 - i * 5.4 : 46 + Math.sin((i - 10) / 2.6) * 9 + Math.sin(i * 1.9) * 3), rnd = s => { let q = s * 7919 + 13; return () => (q = q * 16807 % 2147483647) / 2147483647; };
  const make = (seed, end, amp) => { const r = rnd(seed), cs = []; let p = SHAPE(0) + (r() - .5) * 6; for (let i = 0; i < NP + NF; i++) { const f = i - NP + 1, v = i < NP ? SHAPE(i) + (i === NP - 1 ? 0 : (r() - .5) * amp) : SHAPE(NP - 1) + end * ease(f / NF) + Math.sin(f / 1.7 + seed) * 5 + (r() - .5) * 5, o = p; p = v; cs.push({o, c: v, h: Math.max(o, v) + r() * 4, l: Math.min(o, v) - r() * 4}); } return cs; };
  const NOW = make(5, 0, 3).slice(0, NP), ECO = [make(11, 40, 9), make(23, -34, 9), make(37, 7, 9)];
  let box = null, raf = 0;

  function show() {
    if (box) return; const D = document, light = D.body.classList.contains('light'), c = window.CCTSim ? CCTSim.colors() : {up: '#20bf9f', down: '#f06b79', upT: '#fff', downT: '#fff'}, has = CCTEco.allowed();
    box = D.createElement('div'); box.className = 'gz-back gz-novb eco-nov'; box.innerHTML = `<div class="gz-dlg gz-nov" role="dialog" aria-modal="true" aria-labelledby="ecoNovT"><button type="button" class="gz-i gz-nx" data-no aria-label="Cerrar">${ic('<path d="M6 6l12 12M18 6 6 18"/>')}</button>
      <div class="gz-stage"><canvas aria-hidden="true"></canvas><div class="gz-ncap" role="status"></div><div class="vxe-chips" role="group" aria-label="Ecos de ejemplo">${['Eco 1', 'Eco 2', 'Eco 3', 'Todos'].map((t, i) => `<button type="button" data-e="${i}" aria-pressed="false">${t}</button>`).join('')}</div><small class="gz-nex">Velas de ejemplo</small></div>
      <div class="gz-ntx"><span class="gz-nw">Novedad · Plus e Infinity</span><h2 id="ecoNovT">¿Cuándo hizo esto antes?</h2><p>Ecos busca en años de historia los momentos con la misma forma que tu gráfico y te enseña qué pasó después de cada uno.</p>
      <ul><li>${ic('<path d="M7 7v10M4.500 10v4M12 5v14M17 8v8M19.500 11v2"/>')}<span>Las velas de aquella vez, encima de las de hoy</span></li><li>${ic('<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M4 10h16M9 3v4M15 3v4"/>')}<span>Viaja a cada fecha con un toque</span></li><li>${ic('<path d="M4 12c4 0 5-6 16-7M4 12c4 0 5 6 16 7"/><path d="M4 12h16"/>')}<span>Mira hasta dónde suele moverse</span></li></ul>
      <div class="gz-nact"><button type="button" class="gz-main" data-go>${has ? 'Abrir Ecos' : 'Ver el plan Plus'}</button><button type="button" class="gz-later" data-no>Ahora no</button></div></div></div>`;
    for (const [k, v] of [['--gu', c.up], ['--gd', c.down], ['--gut', c.upT], ['--gdt', c.downT]]) box.style.setProperty(k, v); D.body.appendChild(box); mark();
    const q = s => box.querySelector(s), cv = q('canvas'), g = cv.getContext('2d'), cap = q('.gz-ncap'), chips = [...box.querySelectorAll('[data-e]')], ink = light ? '20,26,40' : '255,255,255', ghost = light ? '#5b6fd6' : '#a9b8ff';
    let W = 0, Hh = 0, dpr = 1, cur = -1, t0 = 0, T = 0, last = 0, auto = !RED; const SHOW = 4.2, INTRO = 1.5;
    const size = () => { const r = cv.getBoundingClientRect(); dpr = Math.min(2, devicePixelRatio || 1); W = r.width; Hh = r.height; cv.width = Math.round(W * dpr); cv.height = Math.round(Hh * dpr); }, say = t => { if (cap._t !== t) { cap._t = t; cap.textContent = t; } };
    const pick = i => { cur = i; t0 = T; chips.forEach((b, k) => b.setAttribute('aria-pressed', String(k === i))); };
    const X = i => 18 + (i + .5) * (W - 36) / (NP + NF), Y = v => 46 + (108 - v) / 112 * (Hh - 46 - 58), bw = () => Math.max(2.5, (W - 36) / (NP + NF) * .62);
    const candle = (k, i, dx, col, al) => { const x = X(i) + dx, w = bw(), y = Y(Math.max(k.o, k.c)), h = Math.max(1.5, Math.abs(Y(k.o) - Y(k.c))); g.globalAlpha = al; g.fillStyle = col; g.fillRect(x - .6, Y(k.h), 1.2, Math.max(1, Y(k.l) - Y(k.h))); g.beginPath(); g.roundRect ? g.roundRect(x - w / 2, y, w, h, 1.5) : g.rect(x - w / 2, y, w, h); g.fill(); g.globalAlpha = 1; };
    function draw() {
      const e = RED ? 9 : T - t0, xm = X(NP - 1) + (X(1) - X(0)) / 2; g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, Hh);
      const vk = ease(T / .8); g.fillStyle = `rgba(${ink},.04)`; g.fillRect(12, 0, (xm - 12) * vk, Hh); g.strokeStyle = `rgba(${ink},.22)`; g.lineWidth = 1; g.beginPath(); g.moveTo(Math.round(xm) + .5, 0); g.lineTo(Math.round(xm) + .5, Hh); g.stroke();
      NOW.forEach((k, i) => candle(k, i, 0, k.c >= k.o ? c.up : c.down, clamp(T * 26 - i, 0, 1)));
      if (cur < 0) say('Esto hace el precio hoy');
      else if (cur < 3) { const L = ECO[cur], a = ease(e / .8), n = NP + clamp((e - .75) / 1.3, 0, 1) * NF; for (let i = 0; i < NP; i++) candle(L[i], i, -(1 - a) * W * .7, ghost, .5 * a); for (let i = NP; i < n; i++) candle(L[i], i, 0, L[i].c >= L[i].o ? c.up : c.down, .92 * clamp(n - i, 0, 1)); say(e < .8 ? 'La misma forma, en otra fecha' : ['Aquella vez subió', 'Aquella vez siguió bajando', 'Aquella vez casi no se movió'][cur]); }
      else { const k = clamp(e / 1.1, 0, 1) * NF, P = ECO.map(L => L.slice(NP - 1).map(z => z.c)), hi = i => Math.max(...P.map(p => p[i])), lo = i => Math.min(...P.map(p => p[i])), m = Math.floor(k); g.fillStyle = light ? 'rgba(47,107,255,.16)' : 'rgba(84,143,255,.22)'; g.beginPath(); for (let i = 0; i <= m; i++) g.lineTo(X(NP - 1 + i), Y(hi(i))); for (let i = m; i >= 0; i--) g.lineTo(X(NP - 1 + i), Y(lo(i))); g.fill(); g.lineJoin = 'round'; for (const p of P) { g.strokeStyle = `rgba(${ink},.5)`; g.lineWidth = 1.4; g.beginPath(); for (let i = 0; i <= m; i++) g.lineTo(X(NP - 1 + i), Y(p[i])); g.stroke(); } say('Todos juntos: historia, no una señal'); }
    }
    function tick(t) { raf = 0; if (!box) return; if (document.hidden) { last = 0; raf = requestAnimationFrame(tick); return; } T += last ? Math.min(.05, (t - last) / 1000) : .016; last = t; if (auto) { if (cur < 0 ? T > INTRO : T - t0 > SHOW) pick((cur + 1) % 4); } draw(); raf = requestAnimationFrame(tick); }
    const close = go => { if (!box) return; const b = box; box = null; cancelAnimationFrame(raf); removeEventListener('resize', size); D.removeEventListener('keydown', key, true); b.classList.add('bye'); setTimeout(() => { b.remove(); if (go) { if (window.CCT_switchView) CCT_switchView('chartView'); if (CCTEco.allowed()) { if (!CCTEco.isOpen()) CCTEco.open(); } else if (window.CCTPlans) { if (CCTPlans.user) CCTPlans.open('plus'); else CCTPlans.ask('eco'); } } }, 200); }, key = e => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
    box.addEventListener('click', e => { if (e.target === box || e.target.closest('[data-no]')) return close(); if (e.target.closest('[data-go]')) return close(true); const b = e.target.closest('[data-e]'); if (b) { auto = false; pick(+b.dataset.e); if (RED) draw(); } });
    size(); addEventListener('resize', size); D.addEventListener('keydown', key, true); if (RED) { T = 9; pick(3); draw(); } else raf = requestAnimationFrame(tick); setTimeout(() => { if (box) q('[data-go]').focus({preventScroll: true}); }, 60);
    window.CCTNovEco._t = {state: () => ({cur, auto, T}), box};
  }

  /* Cuándo sale: con sesión, sin otra ventana, y nunca el mismo día que la novedad de Gravedad Cero o el recorrido de bienvenida */
  const BUSY = '#vxSplash,.vw-ov,.cfg-overlay,.sheet.open,.sym-backdrop.open,.vxa-back,.gz-back,.acct-pop,iframe[src^="tour.html"],[role=dialog][aria-modal=true]:not([hidden]):not(.pl-ov):not(.sheet):not(.sym-modal)';
  let skip = false; try { skip = localStorage.getItem('vortex_tour_done') !== '1' || localStorage.getItem('cct_nov_gz') !== '1'; } catch {}
  function wait(n) { if (seen() || skip || n > 90) return; const pl = document.querySelector('.pl-ov'), P = window.CCTPlans, busy = !P || !P.user || document.hidden || document.querySelector(BUSY) || (pl && !pl.hidden) || CCTEco.isOpen() || (window.__cctReplay && (__cctReplay.rp.on() || __cctReplay.rp.picking())); if (busy) { setTimeout(() => wait(n + 1), 2500); return; } show(); }
  document.addEventListener('click', e => { if (e.target.closest && e.target.closest('[data-nov="eco"]')) show(); });
  window.CCTNovEco = {show, seen}; setTimeout(() => wait(0), 8000);
})();
