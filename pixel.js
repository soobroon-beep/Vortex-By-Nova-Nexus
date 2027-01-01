/* NEXUS PIXEL · tu asistente en TODA la app (PC y celular): se asoma escondido en cualquier sección y, al tocarlo, sale volando.
   En el gráfico dibuja; en Noticias resume; en el Screener elige las mejores entradas; en Alertas las crea; en Lens y en todo lo demás
   te explica y te enseña dónde está cada cosa («no encuentro Fibonacci»). Lo de abajo describe la parte del gráfico:
   Toca el botón del robot (abajo a la derecha del gráfico): sale volando desde un lado y te saluda. Pídele en español
   «dibújame el canal», «marca soportes y resistencias», «el rango», «tendencia», «fibonacci», «línea en 65000» o «borra lo tuyo»:
   calcula los niveles con las velas que ves y vuela hasta el gráfico a trazarlos con su lápiz. Los dibujos quedan como los tuyos
   (se guardan en tu cuenta, los puedes mover o borrar; Ctrl+Z también funciona). Las preguntas libres las responde la IA de VORTEX
   (llm.js); si la IA no responde, igual dibuja lo que entiende. Arrastra al robot de lado a lado para girarlo 360°, tócalo para
   que salude y arrastra la barra de su globo para cambiarlo de lugar. El modelo 3D (pixel-model.js + three.js) solo se descarga al abrirlo. */
(function () {
  'use strict';
  if (/[?&]pane=/.test(location.search)) return;
  const D = window.NexusPixelDraw, area = document.getElementById('chartArea'); if (!D || !area) return;
  const H = () => window.CCT_pixel, LLM = () => window.CCTLLM, CMD = window.NexusPixelCmd; // CMD: entiende lo que le pides a la APP (pixel-cmd.js)
  const CFG = () => { try { return (window.CCT_pixel && window.CCT_pixel.cfg && window.CCT_pixel.cfg()) || {}; } catch { return {}; } }; // tu personalización (tarjeta de Pixel en la IA)
  const KEY = 'cct_pixel_v1', ls = (() => { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch { return {}; } })(), store = () => { try { localStorage.setItem(KEY, JSON.stringify(ls)); } catch {} };
  window.addEventListener('cct-prefs', e => { if (!e.detail || !e.detail.includes(KEY)) return; let o = {}; try { o = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch {} for (const k of Object.keys(ls)) delete ls[k]; Object.assign(ls, o, {open: !!(open && !hiding)}); }); // cambió en otro de tus aparatos: se toma aquí sin recargar (si está abierto o escondido no cambia de golpe)
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const sleep = ms => new Promise(r => setTimeout(r, ms)), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mobile = () => window.__vxDev !== 'pc';
  const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* Cabeza de Nexus Pixel en SVG (ligera, sin 3D): se usa asomándose en el gráfico y en el botón de la IA */
  let hid = 0;
  function headSVG(mode) {
    const i = ++hid, face = mode === 'v'
      ? `<g class="nph-face" filter="url(#npg${i})"><path d="M47 49h7l6 13.5 6-13.5h7l-11 23h-4z" fill="#f3ecff"/><ellipse cx="60" cy="61" rx="23" ry="6.2" transform="rotate(-14 60 61)" fill="none" stroke="#f3ecff" stroke-width="2.2" stroke-dasharray="40 6 60"/><path d="M78 45l1.3 3 3 1.3-3 1.3-1.3 3-1.3-3-3-1.3 3-1.3z" fill="#fff"/></g>`
      : `<g class="nph-face" filter="url(#npg${i})"><g class="nph-eyes"><rect x="41" y="55" width="11" height="15" rx="5.5" fill="#efe6ff"/><rect x="68" y="55" width="11" height="15" rx="5.5" fill="#efe6ff"/></g></g>`;
    return `<svg class="nph" viewBox="0 0 120 110" aria-hidden="true"><defs><linearGradient id="nph${i}" x1="0" y1="0" x2=".3" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#c9cce3"/></linearGradient><radialGradient id="npv${i}" cx=".35" cy=".25" r=".95"><stop offset="0" stop-color="#2b2f4d"/><stop offset=".55" stop-color="#07080f"/></radialGradient><filter id="npg${i}" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="1.8" result="b"/><feFlood flood-color="#b46bff"/><feComposite in2="b" operator="in"/><feMerge><feMergeNode/><feMergeNode/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>
      <g class="nph-ant l"><path d="M40 30L27 5" stroke="url(#nph${i})" stroke-width="8" stroke-linecap="round"/><path d="M36 22L29 9" stroke="#b46bff" stroke-width="2.4" stroke-linecap="round"/></g><g class="nph-ant r"><path d="M80 30L93 5" stroke="url(#nph${i})" stroke-width="8" stroke-linecap="round"/><path d="M84 22L91 9" stroke="#b46bff" stroke-width="2.4" stroke-linecap="round"/></g>
      <ellipse cx="60" cy="63" rx="47" ry="43" fill="url(#nph${i})"/><circle cx="13" cy="66" r="11" fill="#eceef8"/><circle cx="13" cy="66" r="7" fill="#1b1e38" stroke="#b46bff" stroke-width="2.6"/><circle cx="107" cy="66" r="11" fill="#eceef8"/><circle cx="107" cy="66" r="7" fill="#1b1e38" stroke="#b46bff" stroke-width="2.6"/>
      <rect x="22" y="40" width="76" height="48" rx="24" fill="url(#npv${i})"/><ellipse cx="42" cy="47" rx="11" ry="3.6" fill="#fff" opacity=".18"/>${face}</svg>`;
  }
  window.NexusPixelHead = headSVG;
  document.querySelectorAll('.aivp-bot').forEach(el => { if (!el.querySelector('.nph')) el.insertAdjacentHTML('afterbegin', headSVG('v')); });

  /* ── DOM ── */
  const fab = document.createElement('button'); fab.type = 'button'; fab.className = 'px-peek'; fab.title = 'Nexus Pixel · tócalo para que salga'; fab.setAttribute('aria-label', 'Llamar a Nexus Pixel');
  fab.innerHTML = `<span class="px-peek-in">${headSVG('eyes')}</span>`; // escondido: solo se asoman media cabeza y las antenas
  const ink = document.createElement('canvas'); ink.className = 'px-ink'; ink.setAttribute('aria-hidden', 'true');
  const av = document.createElement('div'); av.className = 'px-av'; av.hidden = true; av.innerHTML = '<canvas class="px-cv" aria-label="Nexus Pixel: arrástralo de lado a lado para girarlo; tócalo para que salude"></canvas><span class="px-spin" aria-hidden="true"></span>';
  const bub = document.createElement('div'); bub.className = 'px-bub'; bub.hidden = true; bub.setAttribute('role', 'dialog'); bub.setAttribute('aria-label', 'Nexus Pixel');
  bub.innerHTML = `<div class="px-hd" title="Arrastra para moverlo"><span class="px-dot"></span><b>Nexus Pixel</b><small class="px-st">IA de VORTEX</small><button type="button" class="px-x px-tipsw" data-px="tips" aria-pressed="true" aria-label="Recomendaciones de Nexus Pixel" title="Recomendaciones: activadas"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.4 1 1.1 1 1.9V16h5v-.2c0-.8.4-1.5 1-1.9A6 6 0 0 0 12 3z"/></svg></button><button type="button" class="px-x" data-px="close" aria-label="Despedir a Nexus Pixel">&times;</button></div>
    <div class="px-msg" aria-live="polite"></div>
    <div class="px-chips">${[['¿Cómo lo ves?', '¿Cómo ves mi gráfico? Léeme mis indicadores'], ['¿Long o short?', '¿Debería entrar en long, en short o esperar?'], ['Canal', 'Dibújame el canal'], ['Fibonacci', 'Pon Fibonacci']].map(([t, q]) => `<button type="button" data-q="${esc(q)}">${t}</button>`).join('')}</div>
    <form class="px-in"><input type="text" placeholder="Pídeme algo: «dibuja el canal»…" autocomplete="off" enterkeyhint="send" aria-label="Escríbele a Nexus Pixel"><button type="button" class="px-mic" aria-label="Hablarle a Nexus Pixel" title="Háblale"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg></button><button type="submit" aria-label="Enviar"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h13M13 6l6 6-6 6"/></svg></button></form>`;
  const layer = document.createElement('div'); layer.className = 'px-layer'; layer.append(av, bub, fab); (document.getElementById('app') || document.body).appendChild(layer); area.appendChild(ink); // capa sobre toda la app; la tinta sigue dentro del gráfico
  const tip = document.createElement('button'); tip.type = 'button'; tip.className = 'px-tip'; tip.hidden = true; layer.appendChild(tip);
  const setTip = t => { tip.innerHTML = `<span class="px-tip-t">${esc(t)}</span><span class="px-tip-x" role="button" aria-label="Cerrar mensaje" title="Cerrar">&times;</span>`; tip.classList.remove('px-closing'); };
  function closeTip(now) { clearTimeout(tipTimer); clearTimeout(watchHide); fab.classList.remove('peek-up'); if (tip.hidden) return; if (now || REDUCED) { tip.hidden = true; tip.classList.remove('px-watch', 'px-closing'); return; } tip.classList.add('px-closing'); setTimeout(() => { if (tip.classList.contains('px-closing')) { tip.hidden = true; tip.classList.remove('px-watch', 'px-closing'); } }, 190); }
  const cv = av.querySelector('.px-cv'), msg = bub.querySelector('.px-msg'), input = bub.querySelector('input'), st = bub.querySelector('.px-st');

  /* ── estado ── */
  let M = null, loading = null, open = false, busy = false, gen = 0, hiding = false, flyTok = 0, closeT = 0, pos = {x: 0, y: 0}, lastAct = Date.now(), hist = [], typer = 0;
  const AV = () => mobile() ? {w: 112, h: 132} : {w: 150, h: 176};
  const AW = () => layer.clientWidth || innerWidth, AH = () => layer.clientHeight || innerHeight;
  const ao = () => { const r = area.getBoundingClientRect(), l = layer.getBoundingClientRect(); return {x: r.left - l.left, y: r.top - l.top, w: r.width, h: r.height}; }; // gráfico → capa
  const IW = () => area.clientWidth, IH = () => area.clientHeight; // tamaño del lienzo de tinta (dentro del gráfico)
  const V2 = q => { const o = ao(); return {x: q.x + o.x, y: q.y + o.y}; };
  const onChart = () => !!(H() && (H().desktop() || H().view() === 'chartView'));
  const section = () => { const h = H(); if (!h) return 'chartView'; return h.desktop() ? h.side() : h.view(); }; // lo que tienes abierto (en PC: el panel derecho; el gráfico siempre se ve)
  const navH = () => { const n = document.querySelector('.bottom-nav'); return n && n.offsetParent ? n.getBoundingClientRect().height : 0; };
  const railW = () => { const n = document.getElementById('tabDock'); return n ? n.offsetWidth : 0; }, tabChart = () => railW() > 0 && area.offsetWidth > 0; // tablet: barra de secciones a la derecha y gráfico a la vista (también con la pantalla dividida)
  function home() {
    const s = AV(), h = ls.home2; if (h && Number.isFinite(h.rx) && Number.isFinite(h.by)) return {x: clamp(AW() - h.rx - s.w, 0, AW() - s.w), y: clamp(AH() - h.by - s.h, 0, AH() - s.h)};
    if ((onChart() || tabChart()) && area.offsetWidth) { const o = ao(), p = H() && H().plot(), right = p ? p.right + o.x : o.x + o.w - 60, bottom = p ? p.top + p.h + o.y : o.y + o.h - 40; return {x: clamp(right - s.w - 6, 0, AW() - s.w), y: clamp(bottom - s.h - (mobile() ? 10 : 18), 0, AH() - s.h)}; }
    return {x: AW() - railW() - s.w - 8, y: clamp(AH() - navH() - s.h - 10, 0, AH() - s.h)}; // otras secciones del celular: abajo a la derecha, sobre el dock
  }
  function placePeek() { // escondido: en el gráfico (PC y tablet) o sobre el dock (celular)
    const w = fab.offsetWidth || 54, hgt = fab.offsetHeight || 40;
    if (((H() && H().desktop()) || tabChart()) && area.offsetWidth) { const o = ao(); fab.style.left = (o.x + o.w - 132 - w) + 'px'; fab.style.top = (o.y + o.h - hgt) + 'px'; }
    else { fab.style.left = (AW() - railW() - 70 - w) + 'px'; fab.style.top = (AH() - navH() - hgt) + 'px'; }
  }
  function peekSpot() { const r = fab.getBoundingClientRect(), l = layer.getBoundingClientRect(); return r.width ? {x: r.left - l.left + r.width / 2, y: r.top - l.top} : {x: AW() - 90, y: AH() - 40}; }
  function place(x, y) { const s = AV(); pos = {x, y}; av.style.width = s.w + 'px'; av.style.height = s.h + 'px'; av.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`; if (!bub.hidden) placeBubble(); }
  function placeBubble() { // a la izquierda del robot; si no cabe, a la derecha; si tampoco, arriba (o abajo)
    const s = AV(), lg = bub.classList.contains('long'), bw = Math.min(lg ? (mobile() ? 380 : 400) : (mobile() ? 260 : 300), AW() - 16); bub.style.width = bw + 'px'; const bh = bub.offsetHeight || 180;
    let x, y, side;
    if (pos.x - bw + 14 >= 8) { x = pos.x - bw + 14; y = pos.y + s.h * .1; side = 'l'; }
    else if (pos.x + s.w - 10 + bw <= AW() - 8) { x = pos.x + s.w - 10; y = pos.y + s.h * .1; side = 'r'; }
    else { x = pos.x + s.w / 2 - bw / 2; y = pos.y - bh + 4; side = 't'; if (y < 6) { y = pos.y + s.h - 4; side = 'b'; } }
    bub.style.transform = `translate3d(${clamp(x, 8, AW() - bw - 8).toFixed(0)}px,${clamp(y, 6, AH() - navH() - bh - 6).toFixed(0)}px,0)`; bub.dataset.side = side; // nunca encima del dock
  }
  const ease = k => k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
  function flyTo(x, y, ms) {
    if (!open && !hiding) return Promise.resolve(); const tk = ++flyTok;
    const s = AV(); x = clamp(x, -s.w * .25, AW() - s.w * .75); y = clamp(y, -s.h * .2, AH() - s.h * .2);
    const x0 = pos.x, y0 = pos.y, dist = Math.hypot(x - x0, y - y0); ms = ms || clamp(dist * 1.6, 260, 1100); if (REDUCED) ms = 1;
    const far = dist > 90, prev = M ? M.pose : 'idle'; if (M && far) { M.setPose('fly'); M.setYaw(x > x0 ? .55 : -.55); }
    return new Promise(res => { const t0 = performance.now(); let lx = x0, ly = y0;
      const step = now => { if (tk !== flyTok) { res(); return; } const k = Math.min(1, (now - t0) / ms), e = ease(k), nx = x0 + (x - x0) * e, ny = y0 + (y - y0) * e - Math.sin(k * Math.PI) * Math.min(60, dist * .12); if (M) M.setVel((nx - lx) * 12, (ny - ly) * 12); lx = nx; ly = ny; place(nx, ny);
        if (k < 1) requestAnimationFrame(step); else { if (M) { M.setVel(0, 0); M.setYaw(0); if (far) M.setPose(prev === 'fly' ? 'idle' : prev); } res(); } };
      requestAnimationFrame(step); });
  }

  /* ── globo de texto ── */
  function say(text, opts = {}) {
    clearInterval(typer); if (!open || hiding) return; clearTimeout(closeT); bub.classList.remove('px-closing'); bub.hidden = false; placeBubble(); bub.classList.toggle('busy', !!opts.busy);
    if (REDUCED || opts.instant) { msg.textContent = text; placeBubble(); return; }
    let i = 0; msg.textContent = ''; typer = setInterval(() => { i += 2; msg.textContent = text.slice(0, i); if (i % 12 === 0) placeBubble(); if (i >= text.length) { clearInterval(typer); placeBubble(); } }, 16);
  }
  const status = t => { st.textContent = t; };
  const mood = (e, p) => { if (!M) return; if (e) M.setExpr(e); if (p) M.setPose(p); };

  /* ── tinta: el trazo que sale de su lápiz ── */
  let inkCtx = null;
  function sizeInk() { const d = Math.min(2, devicePixelRatio || 1); ink.width = Math.round(IW() * d); ink.height = Math.round(IH() * d); inkCtx = ink.getContext('2d'); inkCtx.setTransform(d, 0, 0, d, 0, 0); }
  function segsOf(d) { // el dibujo como tramos de pantalla (funciones: si mueves el gráfico mientras dibuja, el trazo lo sigue)
    const S = pt => () => H().toScreen(pt), pl = () => H().plot();
    if (d.type === 'horizontal') return [[() => ({x: pl().left, y: H().toScreen(d.a).y}), () => ({x: pl().right, y: H().toScreen(d.a).y})]];
    if (d.type === 'trend') return [[S(d.a), S(d.b)]];
    if (d.type === 'rect') { const c1 = {t: d.b.t, p: d.a.p}, c2 = {t: d.a.t, p: d.b.p}; return [[S(d.a), S(c1)], [S(c1), S(d.b)], [S(d.b), S(c2)], [S(c2), S(d.a)]]; }
    if (d.type === 'channel') { const off = d.c.p - (d.a.p + (d.b.p - d.a.p) * (d.c.t - d.a.t) / ((d.b.t - d.a.t) || 1)); return [[S(d.a), S(d.b)], [S({t: d.a.t, p: d.a.p + off}), S({t: d.b.t, p: d.b.p + off})]]; }
    if (d.type === 'fib') { const out = [[S(d.a), S(d.b)]]; for (const lv of [0, .236, .382, .5, .618, .786, 1]) { const p = d.b.p - (d.b.p - d.a.p) * lv, t = Math.min(d.a.t, d.b.t); out.push([() => ({x: H().toScreen({t, p}).x, y: H().toScreen({t, p}).y}), () => ({x: pl().right, y: H().toScreen({t, p}).y})]); } return out; }
    if (d.type === 'long' || d.type === 'short') { const t1 = d.a.t, t2 = d.b.t, row = p => [S({t: t1, p}), S({t: t2, p})]; return [row(d.a.p), row(d.b.p), row(d.sp), [S({t: t1, p: d.sp}), S({t: t1, p: d.b.p})]]; }
    if (d.type === 'hray') return [[S(d.a), () => ({x: pl().right, y: H().toScreen(d.a).y})]];
    if (d.type === 'vertical') return [[() => ({x: H().toScreen(d.a).x, y: pl().top}), () => ({x: H().toScreen(d.a).x, y: pl().top + pl().h})]];
    if (d.type === 'ellipse') { const out = [], k = 18; for (let i = 0; i < k; i++) { const f = j => () => { const A = H().toScreen(d.a), B = H().toScreen(d.b), cx = (A.x + B.x) / 2, cy = (A.y + B.y) / 2, rx = Math.abs(B.x - A.x) / 2, ry = Math.abs(B.y - A.y) / 2, an = j / k * Math.PI * 2; return {x: cx + rx * Math.cos(an), y: cy + ry * Math.sin(an)}; }; out.push([f(i), f(i + 1)]); } return out; }
    { const P = (d.pts || [d.a, d.b, d.c]).filter(Boolean); if (P.length >= 2) { const out = []; for (let i = 1; i < P.length; i++) out.push([S(P[i - 1]), S(P[i])]); if (['triangle'].includes(d.type)) out.push([S(P[P.length - 1]), S(P[0])]); return out; } }
    return [];
  }
  async function drawAnimated(d) {
    if (!H()) return; const segs = segsOf(d);
    if (!segs.length) { if (open && d.a) { const q = H().toScreen(d.a); if (q) { const s = AV(), f = V2(q), hd = M ? M.handScreen() : {x: s.w * .8, y: s.h * .55}; mood('focused', 'point'); await flyTo(f.x - hd.x, f.y - hd.y); } } H().add([d]); await sleep(REDUCED ? 0 : 220); return; }
    const col = d.col || '#a78bfa', s = AV(); sizeInk(); if (!open) { H().add([d]); return; }
    const first = segs[0][0](), hand0 = M ? M.handScreen() : {x: s.w * .8, y: s.h * .55};
    mood('focused', 'point'); { const f = V2(first); await flyTo(f.x - hand0.x, f.y - hand0.y); } mood('focused', 'draw');
    const done = [];
    for (const [fa, fb] of segs) {
      const a0 = fa(), b0 = fb(), len = Math.hypot(b0.x - a0.x, b0.y - a0.y), ms = REDUCED ? 1 : clamp(len * 1.15, 220, 900), t0 = performance.now();
      await new Promise(res => { const step = now => {
        const k = Math.min(1, (now - t0) / ms), e = k < 1 ? 1 - Math.pow(1 - k, 2) : 1, a = fa(), b = fb(), tip = {x: a.x + (b.x - a.x) * e, y: a.y + (b.y - a.y) * e};
        inkCtx.clearRect(0, 0, IW(), IH()); inkCtx.save(); { const pl = H().plot(); inkCtx.beginPath(); inkCtx.rect(pl.left, pl.top, pl.right - pl.left, pl.h); inkCtx.clip(); } inkCtx.lineCap = 'round'; inkCtx.strokeStyle = col; inkCtx.shadowColor = col; inkCtx.shadowBlur = 14; inkCtx.lineWidth = 2.4;
        for (const [ga, gb] of done) { const p = ga(), q = gb(); inkCtx.beginPath(); inkCtx.moveTo(p.x, p.y); inkCtx.lineTo(q.x, q.y); inkCtx.stroke(); }
        inkCtx.beginPath(); inkCtx.moveTo(a.x, a.y); inkCtx.lineTo(tip.x, tip.y); inkCtx.stroke();
        inkCtx.shadowBlur = 22; inkCtx.fillStyle = '#fff'; inkCtx.beginPath(); inkCtx.arc(tip.x, tip.y, 3.2, 0, 7); inkCtx.fill(); // chispa en la punta del lápiz
        inkCtx.restore();
        if (open && !hiding) { const h = M ? M.handScreen() : hand0, tv = V2(tip); place(tv.x - h.x, tv.y - h.y); } if (M) M.setVel((b.x - a.x) / ms * 30, (b.y - a.y) / ms * 30);
        if (k < 1) requestAnimationFrame(step); else res(); };
        requestAnimationFrame(step); });
      done.push([fa, fb]);
    }
    H().add([d]); // queda como dibujo real del gráfico
    ink.classList.add('fade'); await sleep(260); inkCtx.clearRect(0, 0, IW(), IH()); ink.classList.remove('fade'); if (M) M.setVel(0, 0);
  }

  /* ── acciones ── */
  async function perform(acts, intro) {
    let h = H(); if (h && !onChart()) { say('Vamos al gráfico…', {busy: true}); h.go('chartView'); await sleep(900); const hm = home(); await flyTo(hm.x, hm.y, 500); }
    h = H(); if (!h || !h.ready()) { say('Abre el gráfico y espera a que carguen las velas; luego te dibujo lo que quieras.'); return; }
    if (acts.some(a => ['style', 'remove', 'move'].includes(a.do))) { await editDrawings(acts.filter(a => ['style', 'remove', 'move'].includes(a.do)), intro); return; }
    if (acts.some(a => a.do === 'clear')) { mood('wink', 'fly'); bub.hidden = true; const p = h.plot(); await flyTo(V2({x: p.left, y: 0}).x, pos.y, 700); const n = h.clearMine(); acts = acts.filter(a => a.do !== 'clear'); if (!acts.length) { await flyTo(home().x, home().y); mood('happy', 'thumbs'); say(n ? `Listo, borré ${n} dibujo${n === 1 ? '' : 's'} mío${n === 1 ? '' : 's'}. Los tuyos siguen ahí.` : 'No tenía dibujos míos en este gráfico.'); setTimeout(() => mood('neutral', 'idle'), 1800); return; } } // «borra lo tuyo y dibuja…»: sigue con lo demás
    const cs = h.visible(); if (cs.length < 20 && !acts.every(a => a.do === 'draw')) { mood('thinking', 'think'); say('Veo muy pocas velas en pantalla. Aleja un poco el gráfico (pellizca o usa la rueda) y vuelvo a intentarlo.'); return; }
    mood('analyzing', 'think'); say(intro ? intro : 'Analizando tus velas…', {busy: true}); await sleep(REDUCED ? 0 : 750);
    bub.hidden = true; const texts = [];
    const C = CFG(); acts = acts.flatMap(a => a.do === 'full' ? (C.completo && C.completo.length ? C.completo : ['sr', 'trend', 'channel']).map(k => ({do: k})) : [a]);
    const all = (H().candles && H().candles()) || cs, snap = BR && all.length >= 30 ? BR.snapshot(all, {visible: cs}) : null, errs = [];
    for (const a of acts.filter(a => a.do === 'draw').slice(0, 8)) { const r = BR.toDrawings(a, all, snap && snap.st), grp = 'draw:' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5); if (!r.drawings.length) { errs.push(r.err); continue; } for (const d of r.drawings) { d.grp = grp; await drawAnimated(d); } }
    if (errs.length && !acts.some(a => a.do !== 'draw')) texts.push(acts.filter(a => a.do === 'draw').length === errs.length ? `No pude dibujar eso (${errs[0]}). Dime los precios o en qué velas y lo intento otra vez.` : '');
    for (const a of acts.filter(a => a.do !== 'draw').slice(0, 5)) { const r = D.build(a.do, cs, a.price, {sr: C.sr}), grp = a.do + ':' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5); texts.push(r.text); for (const d of r.drawings) { d.grp = grp; const sup = /^Soporte/.test(d.label || ''), res = /^Resistencia/.test(d.label || '');
        if (sup && C.colSup) d.col = C.colSup; if (res && C.colRes) d.col = C.colRes; { const ca = sup ? C.opSup : res ? C.opRes : 100; if (ca < 100) d.o = {...(d.o || {}), ca}; }
        if (a.col) d.col = a.col; if (sup && a.colSup) d.col = a.colSup; if (res && a.colRes) d.col = a.colRes; // el color que pediste al dibujar
        await drawAnimated(d); }
      if (a.do === 'sr' && (a.col || a.colSup || a.colRes)) setCfgSafe(Object.assign({}, (a.colSup || a.col) ? {colSup: a.colSup || a.col} : {}, (a.colRes || a.col) ? {colRes: a.colRes || a.col} : {})); }
    const hm = home(); await flyTo(hm.x, hm.y); mood('happy', 'thumbs');
    say(((intro ? intro + ' ' : '') + texts.filter(Boolean).join(' ')).trim() || 'Listo.'); setTimeout(() => { if (!busy) mood('neutral', 'idle'); }, 2200);
  }

  /* ── editar lo que ya está dibujado: color, grosor, estilo, borrar o mover una pieza ── */
  const TNAME = {channel: ['el canal', 'los canales'], sup: ['el soporte', 'los soportes'], res: ['la resistencia', 'las resistencias'], trend: ['la tendencia', 'las tendencias'], fib: ['el Fibonacci', 'los Fibonacci'], range: ['el rango', 'los rangos'], hline: ['el nivel', 'los niveles'], line: ['la línea', 'las líneas'], last: ['el último dibujo', 'el último dibujo'], all: ['mis dibujos', 'mis dibujos']};
  const CNAME = c => (D.colorName && D.colorName(c)) || (() => { for (const [k, v] of Object.entries(D.COLORS)) if (v === c) return k; return c; })();
  const DRAWABLE = {channel: 'channel', sup: 'sr', res: 'sr', trend: 'trend', fib: 'fib', range: 'range'};
  async function editDrawings(acts, intro) {
    const h = H(), out = [], missing = []; let any = false;
    for (const a of acts.slice(0, 4)) {
      const list = h.list(), ids = D.pickTargets(list, a.target, a.do === 'move' ? a.price : undefined), nm = TNAME[a.target] || ['eso', 'eso'], pl = ids.length > 1 ? nm[1] : nm[0];
      if (a.do === 'style' && a.col) { if (a.target === 'sup') setCfgSafe({colSup: a.col}); if (a.target === 'res') setCfgSafe({colRes: a.col}); } // los próximos que dibuje salen de ese color aunque ahorita no haya
      if (!ids.length) { const mk = DRAWABLE[a.target]; if (a.do === 'style' && mk) { missing.push(Object.assign({do: mk}, a.target === 'sup' ? {colSup: a.col} : a.target === 'res' ? {colRes: a.col} : {col: a.col})); continue; } // «pon el canal en morado» sin canal: te lo dibujo ya en morado
        out.push(list.length ? `No encontré ${nm[0]} en el gráfico. ¿Quieres que lo dibuje primero?` : 'Todavía no hay dibujos en este gráfico. Pídeme uno y luego lo cambiamos.'); continue; }
      const d0 = list.find(d => d.id === ids[0]); if (d0 && d0.pts && d0.pts[0]) { const q = h.toScreen(d0.pts[0]); if (q) { const s = AV(), f = V2(q), hd = M ? M.handScreen() : {x: s.w * .8, y: s.h * .55}; bub.hidden = true; mood('focused', 'point'); await flyTo(clamp(f.x - hd.x, 0, AW() - s.w), clamp(f.y - hd.y, 0, AH() - s.h), 650); await sleep(REDUCED ? 0 : 250); } }
      any = true;
      if (a.do === 'remove') { const n = h.remove(ids); out.push(`Listo, quité ${pl}${n > 1 ? ` (${n})` : ''}.`); }
      else if (a.do === 'move') { h.patch(ids, {price: a.price}); out.push(`Moví ${nm[0]} a ${h.fmt ? h.fmt(a.price) : a.price}.`); }
      else { const f = {}; if (a.col) f.col = a.col; if (a.lw) f.lw = a.lw; if (a.ds !== undefined) f.ds = a.ds;
        if (a.col) { if (a.target === 'sup') setCfgSafe({colSup: a.col}); if (a.target === 'res') setCfgSafe({colRes: a.col}); }
        h.patch(ids, f); const bits = [a.col && `en ${CNAME(a.col)}`, a.lw === 3 && 'más gruesa', a.lw === 1 && 'más delgada', a.ds === 'dot' && 'punteada', a.ds === 'dash' && 'discontinua', a.ds === '' && 'sólida'].filter(Boolean);
        out.push(`Listo, puse ${pl} ${bits.join(' y ')}.`); }
    }
    if (missing.length) { const m = []; for (const x of missing) { const y = m.find(z => z.do === x.do); if (y) Object.assign(y, Object.fromEntries(Object.entries(x).filter(([, v]) => v))); else m.push(x); } // soporte + resistencia = un solo «sr»
      if (any) { say(out.join(' '), {busy: true}); await sleep(REDUCED ? 0 : 900); }
      await perform(m, (intro ? intro + ' ' : '') + (out.length ? out.join(' ') + ' ' : '') + 'No lo tenías dibujado, así que te lo dibujo con ese color.'); return; }
    if (any) { mood('happy', 'thumbs'); await sleep(REDUCED ? 0 : 300); const hm = home(); await flyTo(hm.x, hm.y, 600); } else mood('thinking', 'idle');
    say(((intro ? intro + ' ' : '') + out.join(' ')).trim()); setTimeout(() => { if (!busy) mood('neutral', 'idle'); }, 2000);
  }
  function setCfgSafe(o) { try { const h = H(); if (h && h.setCfg) h.setCfg({...CFG(), ...o}); } catch {} } // que los próximos soportes/resistencias salgan del color que pediste
  const BR = window.NexusPixelBrain;
  const SYS_OLD = `Eres NEXUS PIXEL, el avatar asistente de trading de VORTEX (by Nova Nexus): un robot amable que flota sobre el gráfico del usuario y puede dibujar en él.
Habla en español, breve (máximo 3 frases), claro y con buena onda, sin prometer ganancias (no es asesoría financiera).
Responde SOLO con un objeto JSON: {"reply":"tu respuesta","actions":[...]}
Acciones posibles (úsalas cuando el usuario pida dibujar o cuando un dibujo ayude a explicar): {"do":"channel"} canal, {"do":"range"} rango/consolidación, {"do":"sr"} soportes y resistencias, {"do":"trend"} línea de tendencia, {"do":"fib"} Fibonacci, {"do":"hline","price":NUMERO} línea horizontal en un precio, {"do":"clear"} borrar tus dibujos.
Para EDITAR lo que ya está dibujado (ver DIBUJOS en los datos) usa: {"do":"style","target":T,"col":"#rrggbb","lw":1|2|3,"ds":"dot"|"dash"|""} (color, grosor, punteada/discontinua/sólida), {"do":"remove","target":T} quitar uno, {"do":"move","target":T,"price":NUMERO} mover un nivel. T es uno de: channel, sup, res, trend, fib, range, hline, line, last.
MUY IMPORTANTE: si el usuario pide cambiar color, grosor o estilo de algo que YA existe, NUNCA dibujes algo nuevo: usa "style". Si no está claro a qué dibujo se refiere, pregúntale cuál (usa los nombres de DIBUJOS) y deja "actions":[].
El usuario ya está viendo su gráfico (en computadora el gráfico está siempre a la izquierda y el panel a la derecha): responde sobre el gráfico.
Los niveles los calcula la app con las velas reales: no inventes precios. Si no hace falta dibujar, deja "actions":[].`;
  function context() {
    const h = H(); if (!h) return {}; const cs = h.visible(), o = {simbolo: h.symbol(), temporalidad: h.interval(), ultimo: h.last(), velasEnPantalla: cs.length};
    if (cs.length) { o.maximoVisible = Math.max(...cs.map(c => c.h)); o.minimoVisible = Math.min(...cs.map(c => c.l)); o.cambioVisiblePct = +((cs[cs.length - 1].c / cs[0].o - 1) * 100).toFixed(2); }
    try { if (h.desktop() && section() !== 'chartView') o.panelDerechoAbierto = (NAMES[section()] || section()) + ': ' + screenText(section()).slice(0, 500); } catch {}
    try { o.dibujos = h.list().slice(-14).map(d => ({tipo: d.type, nombre: d.label || '', color: d.col, mio: d.pix, precio: d.p && d.p.map(v => +(+v).toPrecision(6))})); } catch {}
    try { const c = window.CCT_getAIContext && window.CCT_getAIContext(); if (c) o.indicadores = JSON.stringify(c).slice(0, 1800); } catch {}
    return o;
  }
  const VL = () => window.VozLimpia || {clean: t => String(t || '').trim(), merge: (a, b) => (a + ' ' + b).trim(), fromResults: r => { let t = ''; for (let i = 0; i < r.length; i++) t += r[i][0].transcript; return t; }, HINT: '', TRANSCRIBE: ''};
  const VOZ = () => VL().HINT || ''; // pista: entiende la intención aunque el dictado traiga muletillas o repeticiones
  function profile() { // lo que el usuario configuró en la tarjeta de Pixel
    const c = CFG(), out = [];
    if (c.nombre) out.push(`El usuario se llama ${c.nombre}: llámalo así.`);
    if (c.estilo) out.push(`Opera ${c.estilo}${c.tfs && c.tfs.length ? ' en ' + c.tfs.join(', ') : ''}, con riesgo ${c.riesgo}.`);
    if (c.reglas) out.push('SUS REGLAS DE TRADING (respétalas y avísale si algo las rompe): ' + c.reglas);
    if (c.notas) out.push('RECUERDA SIEMPRE: ' + c.notas);
    if (c.tono) out.push(`Háblale ${c.tono === 'corto y directo' ? 'corto y directo (máximo 3 frases)' : 'explicando paso a paso (máximo 6 frases)'}, en tono ${c.trato}.`);
    return out.length ? '\nPERFIL DEL USUARIO:\n' + out.join('\n') : '';
  }
  /* Todo lo que Pixel «ve»: velas, estructura, niveles, TUS indicadores, tu posición y tus dibujos (pixel-brain.js) */
  function posSrc() {
    const o = {real: [], demo: [], draws: []};
    try { const x = window.CCTExchange && CCTExchange.connected() && CCTExchange.snap(); if (x && Array.isArray(x.positions)) o.real = x.positions; } catch {}
    try { if (window.CCTSim) o.demo = CCTSim.positions(); } catch {}
    try { o.draws = H().list(); } catch {}
    return o;
  }
  function brainData(seen) {
    const h = H(); if (!h || !BR) return {text: JSON.stringify(context()), snap: null};
    const all = (h.candles && h.candles()) || [], vis = h.visible(); let ind = null; try { ind = window.CCT_getAIContext && window.CCT_getAIContext(); } catch {}
    const snap = all.length >= 30 ? BR.snapshot(all, {visible: vis}) : null, src = posSrc();
    let chg24 = null; try { chg24 = ind && ind.change24h; } catch {}
    const extra = {sym: h.symbol(), tf: h.interval(), exchange: h.exchange ? h.exchange() : '', chg24, ind, pos: snap ? BR.positions(src, h.symbol(), snap.px) : [], draws: src.draws.filter(d => !d.hide), seen};
    let text = BR.brief(snap, extra);
    try { const mx = window.CCT_marketExtra && window.CCT_marketExtra(); if (mx) text += '\n' + mx; } catch {}
    try { if (h.desktop() && section() !== 'chartView') text += '\nPANEL DERECHO ABIERTO: ' + (NAMES[section()] || section()) + ': ' + screenText(section()).slice(0, 400); } catch {}
    return {text, snap, pos: extra.pos};
  }
  /* Sus ojos: un modelo con visión describe la captura del gráfico (lo que tú ves: dibujos, figuras, nubes…) y luego el que razona decide */
  async function look() {
    const L = LLM(); if (!L || !L.pixelChat) return ''; let cap = null; try { cap = window.CCT_ai && window.CCT_ai.capture(1000); } catch {} if (!cap || !cap.url) return '';
    try { const r = await L.pixelChat([{role: 'system', content: BR.SEE}, L.imageMessage(`Gráfico de ${cap.symbol} en ${cap.interval}. Describe lo que se ve.`, cap.url)], {task: 'see', maxTokens: 450, timeout: 30000}); return r && r.image !== false ? String(r.text || '').slice(0, 1400) : ''; } catch { return ''; }
  }
  const OK_ACTS = ['channel', 'range', 'sr', 'trend', 'fib', 'hline', 'clear', 'style', 'remove', 'move', 'draw', 'tf', 'symbol', 'ind', 'look', 'ctype', 'cursor', 'theme'], TG = ['channel', 'sup', 'res', 'trend', 'fib', 'range', 'hline', 'line', 'last'];
  function cleanActs(list) {
    const hx = c => /^#[0-9a-f]{6}$/i.test(c) ? c.toLowerCase() : (D.COLORS[String(c || '').toLowerCase()] || undefined);
    return (list || []).filter(a => a && OK_ACTS.includes(a.do) && ((a.do !== 'hline' && a.do !== 'move') || (Number.isFinite(+a.price) && +a.price > 0)) && (!['style', 'remove', 'move'].includes(a.do) || TG.includes(a.target)))
      .map(a => a.do === 'tf' ? (H() && H().intervals().includes(a.value) ? {do: 'tf', value: a.value} : null) : a.do === 'symbol' ? (/^[A-Za-z0-9.]{2,12}$/.test(String(a.value || '')) ? {do: 'symbol', value: String(a.value).toUpperCase().replace(/USDT$/, '')} : null)
        : a.do === 'ind' ? (/^[a-z0-9]{2,12}$/.test(String(a.key || '')) ? {do: 'ind', key: a.key, on: a.on !== false} : null) : a.do === 'look' ? (['up', 'down', 'bg', 'grid', 'cross'].includes(a.key) && hx(a.col) ? {do: 'look', key: a.key, col: hx(a.col)} : null)
        : a.do === 'ctype' ? {do: 'ctype', value: String(a.value || '')} : a.do === 'cursor' ? {do: 'cursor', value: String(a.value || '')} : a.do === 'theme' ? {do: 'theme', value: a.value === 'light' ? 'light' : 'dark'} : a)
      .filter(Boolean).map(a => a.do === 'draw' || APP_ACTS.includes(a.do) ? a : a.do === 'hline' ? {do: 'hline', price: +a.price} : a.do === 'move' ? {do: 'move', target: a.target, price: +a.price} : a.do === 'remove' ? {do: 'remove', target: a.target} : a.do === 'style' ? {do: 'style', target: a.target, col: hx(a.col), lw: [1, 2, 3].includes(+a.lw) ? +a.lw : undefined, ds: ['dot', 'dash', ''].includes(a.ds) ? a.ds : undefined} : {do: a.do})
      .filter(a => a.do !== 'style' || a.col || a.lw || a.ds !== undefined);
  }
  async function llmAsk(text, it) {
    const L = LLM(); if (!L || !L.chat) throw new Error('sin IA'); it = it || (BR ? BR.intent(text) : {});
    let seen = ''; if (it.see && BR) { status('mirando tu gráfico…'); say('Déjame mirar tu gráfico…', {busy: true}); seen = await look(); }
    status('pensando…'); if (it.decide) say('Revisando tu posición, tus indicadores y la estructura…', {busy: true}); else if (!it.see) say('Déjame pensarlo…', {busy: true});
    const data = brainData(seen), sys = (BR ? BR.SYS : SYS_OLD) + profile() + VOZ() + (it.draw ? '\nEl usuario SÍ pidió dibujar: incluye las acciones necesarias.' : '\nEl usuario NO pidió dibujar: "actions" debe ir vacío salvo que edite dibujos existentes.');
    let cols = []; try { cols = D.colorsIn ? D.colorsIn(text) : []; } catch {}
    const colHint = cols.length ? '\nCOLORES QUE PIDIÓ (úsalos EXACTOS en "col"): ' + cols.map(c => `${c.name} = ${c.col}`).join(' · ') : '';
    const msgs = [{role: 'system', content: sys}, ...hist.slice(-6), {role: 'user', content: `${text}${colHint}\n\nDATOS DEL GRÁFICO (en vivo):\n${data.text}`}];
    const call = L.pixelChat ? L.pixelChat(msgs, {json: true, maxTokens: 1800}) : L.chat(msgs, {purpose: 'text', maxTokens: 900, noOwn: true});
    const r = await Promise.race([call, sleep(90000).then(() => { throw new Error('La IA tardó demasiado'); })]);
    const pr = BR ? BR.parseReply(r && r.text) : {reply: String(r && r.text || ''), actions: []};
    let actions = cleanActs(pr.actions); if (!it.draw && !it.edit) actions = actions.filter(a => ['style', 'remove', 'move', 'clear'].includes(a.do) || APP_ACTS.includes(a.do)); // solo preguntaste: no dibuja, pero sí aplica lo que pediste cambiar // solo preguntaste: no te llena el gráfico de dibujos
    const reply = tidyReply(pr.reply || '', text).slice(0, 1400);
    hist.push({role: 'user', content: text}, {role: 'assistant', content: reply + (actions.length ? '\n[dibujé: ' + actions.map(a => a.shape || a.do).join(', ') + ']' : '')}); if (hist.length > 12) hist.splice(0, hist.length - 12);
    try { status(String(r && r.model || 'IA gratis').replace(/ · .*$/, '').slice(0, 26)); } catch {}
    return {reply, actions, data};
  }
  /* ── órdenes para la app (pixel-cmd.js): temporalidad, moneda, indicadores, colores, cursor, tema ── */
  const CN = hex => { if (CMD) for (const [k, v] of Object.entries(CMD.COLORS)) if (v === hex) return k; return hex; }; // primer nombre del color (rojo, azul, negro…)
  const APP_ACTS = ['tf', 'symbol', 'ind', 'look', 'ctype', 'cursor', 'theme', 'appstyle', 'fit', 'undo', 'askColor'];
  async function runCmds(cmds, intro) {
    const h = H(); if (!h) return false; const out = []; let chips = null, ok = 0;
    const needChart = cmds.some(c => ['tf', 'symbol', 'ind', 'look', 'ctype', 'fit', 'undo'].includes(c.do));
    if (needChart && !h.desktop() && !onChart()) { h.go('chartView'); await sleep(500); }
    mood('focused', 'point');
    for (const c of cmds.slice(0, 6)) {
      if (c.do === 'tf') { if (h.setTf(c.value)) { out.push(`Listo, cambié a ${c.value}.`); ok++; } }
      else if (c.do === 'symbol') { const k = h.symKey(c.value); if (k) { h.openSymbol(k); out.push(`Abrí ${c.value}.`); ok++; } else out.push(`No encontré ${c.value}.`); }
      else if (c.do === 'ind') { const r = h.setInd(c.key, c.on, c.len), nm = h.indName(c.key) + (c.len ? ` (${c.len})` : ''); if (r === 'ok') { out.push(c.on ? `Listo, puse ${nm} en tu gráfico.` : `Listo, quité ${nm}.`); ok++; } else if (r === 'plan') out.push(`${nm} es parte de los planes de pago. Ábrelo desde Indicadores para ver cómo desbloquearlo.`); else out.push('Ese indicador no lo tengo.'); }
      else if (c.do === 'look') { const nm = CMD ? CMD.TNAME[c.key] : c.key; if (h.look(c.key, c.col !== undefined ? c.col : c.on)) { out.push(c.on === false ? `Listo, quité ${nm}.` : c.on === true ? `Listo, puse ${nm}.` : `Listo, puse ${nm} en ${CN(c.col)}.`); ok++; } }
      else if (c.do === 'ctype') { const n = h.setCtype(c.value); if (n) { out.push(`Listo, ahora ves el gráfico en ${n}.`); ok++; } }
      else if (c.do === 'cursor') { if (h.setCursor(c.value)) { out.push(`Listo, tu cursor ahora es ${c.value}.`); ok++; } }
      else if (c.do === 'theme') { h.setTheme(c.value === 'light'); out.push(c.value === 'light' ? 'Listo, tema claro.' : 'Listo, tema oscuro.'); ok++; }
      else if (c.do === 'appstyle') { if (h.setAppStyle(c.value)) { out.push(`Listo, estilo ${c.value.charAt(0).toUpperCase() + c.value.slice(1)}.`); ok++; } }
      else if (c.do === 'fit') { if (h.fit()) { out.push('Listo, restablecí el gráfico.'); ok++; } }
      else if (c.do === 'undo') { if (h.undo()) { out.push('Listo, deshice lo último.'); ok++; } }
      else if (c.do === 'askColor') {
        const nm = CMD ? CMD.TNAME[c.target] || 'eso' : 'eso';
        if (c.target === 'candles' && c.col) { out.push(`¿Qué velas pongo en ${CN(c.col)}?`); chips = [['Las alcistas', `__paint:up:${c.col}`], ['Las bajistas', `__paint:down:${c.col}`], ['Ambas', `__paint:candles:${c.col}`]]; }
        else { out.push(`¿De qué color pongo ${nm}?`); chips = (CMD ? CMD.COLOR_CHIPS : []).map(([n, hx]) => [n, `__paint:${c.target}:${hx}`]); }
      }
    }
    say(((intro ? intro + ' ' : '') + out.join(' ')).trim() || 'Listo.');
    mood(ok ? 'happy' : 'thinking', ok ? 'thumbs' : 'idle'); setTimeout(() => { if (!busy) mood('neutral', 'idle'); }, 2000);
    if (chips) setChipsCustom(chips); else setChips();
    return true;
  }
  async function paint(target, hex) { // respuesta a «¿de qué color?»
    const h = H(); if (!h || !/^#[0-9a-f]{6}$/i.test(hex)) return;
    if (['up', 'down', 'bg', 'grid', 'cross'].includes(target)) { await runCmds([{do: 'look', key: target, col: hex}]); return; }
    if (target === 'candles') { await runCmds([{do: 'look', key: 'up', col: hex}, {do: 'look', key: 'down', col: hex}]); return; }
    const tg = target === 'sr' ? ['sup', 'res'] : [target];
    await perform(tg.map(t => ({do: 'style', target: t, col: hex})));
  }
  async function ask(text) {
    text = String(text || '').trim(); if (!text || busy) return; busy = true; if (window.CCTRecap) CCTRecap.add('ia'); wake(); input.value = ''; bub.classList.add('working'); big(false);
    try {
      if (text.startsWith('__')) { await routeApp(text); return; }
      /* 0) órdenes para la APP («ponme el RSI», «cámbiate a 4h», «fondo negro», «cambia los colores de los soportes»…): al instante, sin IA */
      { const cm = CMD ? CMD.parse(text, {symbols: (H() && H().symbols()) || []}) : []; if (cm.length) { await runCmds(cm); return; } }
      if (await routeApp(text)) return;
      const it = BR ? BR.intent(text) : {draw: true}, edits = D.parseEdit(text).length ? D.parse(text) : [], h = H();
      if (/^\s*(si|sí|dale|va|ok|claro|hazlo|adelante)\b/i.test(text) && hist.length && /dibuj/i.test(hist[hist.length - 1].content || '')) it.draw = true; // «sí» a «¿te lo dibujo?»
      it.edit = !!edits.length;
      /* 1) editar lo que ya está dibujado (color, grosor, borrar, mover): al instante */
      if (edits.length && !it.ask) { await perform(edits); setChips(); return; }
      /* 2) zona/rectángulo con precios («caja entre 64 000 y 65 000»): al instante */
      if (BR && it.draw && !it.decide && h && h.ready()) { const cs = h.visible(), z = cs.length ? BR.parseZone(text, {lo: Math.min(...cs.map(c => c.l)), hi: Math.max(...cs.map(c => c.h)), visN: cs.length}) : null; if (z) { await perform(z, 'Te marco esa zona.'); setChips(); return; } }
      /* 3) órdenes de dibujo sencillas («dibuja el canal», «pon Fibonacci», «línea en 65000»): el motor local, sin esperar a la IA */
      const local = D.parse(text);
      if (local.length && (it.draw || !it.ask) && !it.decide && !(BR && BR.needsAI(text))) { await perform(local); setChips(); return; }
      /* 4) todo lo demás (preguntas, decisiones, dibujos libres): la IA lee tu gráfico completo */
      mood('thinking', 'think');
      try {
        const r = await llmAsk(text, it); big(r.reply.length > 220);
        const appA = r.actions.filter(a => APP_ACTS.includes(a.do)), drawA = r.actions.filter(a => !APP_ACTS.includes(a.do));
        if (appA.length) await runCmds(appA, drawA.length ? '' : r.reply);
        if (drawA.length) await perform(drawA, r.reply);
        else if (appA.length) {}
        else { mood(it.decide ? 'focused' : 'happy', 'idle'); say(r.reply || 'Mmm, no tengo una respuesta clara. ¿Quieres que te marque los niveles clave?'); setTimeout(() => { if (!busy) mood('neutral', 'idle'); }, 2600); }
        if (!it.decide && !it.ask) setChips(); else setChipsCustom([['Dibújame el plan', 'Sí, dibújame en el gráfico el plan que me dijiste: zona de entrada o salida, stop e invalidación y objetivos'], ['¿Por qué?', 'Explícame más a detalle por qué, indicador por indicador'], ['¿Y en otra temporalidad?', '¿Qué cambiaría si lo veo en una temporalidad mayor?']]);
      } catch (e) {
        console.warn('Nexus Pixel IA', e); status('sin conexión a la IA');
        if (local.length && !it.decide) { await perform(local, 'La IA no respondió, pero esto sí te lo dibujo:'); return; }
        mood('surprised', 'idle'); say(it.decide || it.ask ? localRead() : 'No pude hablar con la IA ahorita, pero sí puedo dibujarte: canal, rango, soportes y resistencias, tendencia, Fibonacci, una zona «entre X y Y» o una línea en el precio que me digas.');
      }
    } catch (e) { console.warn('Nexus Pixel', e); try { inkCtx && inkCtx.clearRect(0, 0, IW(), IH()); } catch {} mood('surprised', 'idle'); const h = home(); place(h.x, h.y); say('Uy, algo falló mientras dibujaba. Inténtalo otra vez.'); } finally { busy = false; bub.classList.remove('working'); lastAct = Date.now(); }
  }
  /* Sin IA: una lectura rápida con los números (para no dejarte sin respuesta) */
  function localRead() {
    try { const d = brainData(''), s = d.snap; if (!s) throw 0; big(true);
      const e = s.emas.find(x => x.name === 'EMA 200') || s.emas[s.emas.length - 1], r = s.levels.res[0], sp = s.levels.sup[0], p = d.pos && d.pos[0];
      return `La IA no respondió, te dejo mi lectura rápida con los números:\n· Estructura ${s.st.bias}.\n· ${e ? `Precio ${e.dist >= 0 ? 'arriba' : 'abajo'} de la ${e.name} (${Math.abs(e.dist).toFixed(2)}%).` : ''} RSI ${Math.round(s.rsi.v)}.\n· Resistencia cercana ${r ? H().fmt(r.p) + ' (' + r.d.toFixed(2) + '%)' : '—'}, soporte ${sp ? H().fmt(sp.p) + ' (' + sp.d.toFixed(2) + '%)' : '—'}.${p ? `\n· Tu ${p.side} va ${p.move >= 0 ? '+' : ''}${(p.move || 0).toFixed(2)}%${p.sl ? '' : ' y no tiene stop: ponle uno'}.` : ''}\nNo es asesoría financiera.`; }
    catch { return 'No pude hablar con la IA ahorita. Inténtalo en un momento.'; }
  }

  /* ════════ Pixel en toda la app: habilidades por sección ════════ */
  const NAMES = {chartView: 'Gráfico', watchView: 'Mi seguimiento', newsView: 'Noticias', screenerView: 'Screener', alertsView: 'Alertas', aiView: 'IA', lensView: 'Nexus Lens', botLabView: 'Nova Bot Lab', discordView: 'Discord', settingsView: 'Configuración'};
  const nrm = t => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const CHIPS = {
    chartView: [['¿Cómo lo ves?', '¿Cómo ves mi gráfico? Léeme mis indicadores'], ['¿Long o short?', '¿Debería entrar en long, en short o esperar?'], ['¿Cierro mi posición?', '¿Debería cerrar mi posición o la mantengo?'], ['Zona clave', 'Dibuja con un rectángulo la zona más importante donde podría reaccionar el precio'], ['Soportes y resistencias', 'Marca soportes y resistencias'], ['Canal', 'Dibújame el canal'], ['Fibonacci', 'Pon Fibonacci'], ['Borrar lo mío', 'Borra lo que dibujaste']],
    newsView: [['Resume las noticias', 'Resume las noticias'], ['¿Qué mueve al mercado?', '¿Qué está moviendo al mercado hoy?'], ['¿Algo de BTC?', '¿Hay noticias importantes de Bitcoin?']],
    screenerView: [['Mejor entrada', '¿Cuál tiene la mejor entrada del screener?'], ['Mejores LONG', '¿Cuáles son las mejores señales LONG del screener?'], ['Mejores SHORT', '¿Cuáles son las mejores señales SHORT del screener?'], ['Más confluencias', '¿Cuál tiene más confluencias para entrar?']],
    alertsView: [['Crear una alerta', 'Quiero crear una alerta'], ['Mis alertas', '¿Qué alertas tengo activas?'], ['¿Cómo funcionan?', '¿Cómo funcionan las alertas?']],
    lensView: [['¿Cómo voy?', '¿Cómo voy con mis trades este mes?'], ['¿Qué mejoro?', '¿Qué es lo que más debo mejorar según mis operaciones?'], ['¿Es seguro?', '¿Es seguro conectar mi exchange aquí?']],
    botLabView: [['Ayúdame a crear un bot', 'Ayúdame a crear un bot'], ['Consejos', 'Dame consejos para mejorar mis bots'], ['¿Cómo empiezo?', '¿Cómo empiezo con Nova Bot Lab?']],
    watchView: [['¿Cuál se mueve más?', '¿Cuál de mi seguimiento se está moviendo más?'], ['Añadir una cripto', '¿Cómo añado una criptomoneda?'], ['Ordenar mi lista', '¿Cómo ordeno mi lista en secciones?']],
    aiView: [['¿Qué puedes hacer?', '¿Qué puedes hacer en cada sección?'], ['Analiza mi gráfico', 'Análisis completo']],
    settingsView: [['¿Dónde cambio el tema?', '¿Dónde cambio el tema?'], ['Instalar la app', '¿Cómo instalo la app en mi celular?'], ['Avisos con app cerrada', '¿Dónde activo los avisos con la app cerrada?']],
    discordView: [['¿Cómo conecto mi canal?', '¿Cómo conecto mi canal de Discord?']]
  };
  const GENERIC = [['¿Dónde está…?', '¿Dónde encuentro la herramienta de Fibonacci?'], ['¿Qué puedes hacer?', '¿Qué puedes hacer aquí?']];
  function setChips() { const sec0 = section(), dk = !!(H() && H().desktop()); input.placeholder = sec0 === 'chartView' || dk ? 'Pídeme algo: «dibuja el canal»…' : sec0 === 'alertsView' ? 'Ej.: avísame si BTC pasa 70 mil…' : sec0 === 'screenerView' ? '¿Cuál tiene la mejor entrada?…' : 'Pregúntame o pídeme algo…';
    const sec = sec0, c = dk && sec !== 'chartView' ? [...CHIPS.chartView.slice(0, 5), ...(CHIPS[sec] || []).slice(0, 2)] : (CHIPS[sec] || GENERIC); bub.querySelector('.px-chips').innerHTML = c.map(([t, q]) => `<button type="button" data-q="${esc(q)}">${esc(t)}</button>`).join(''); }
  function screenText(sec) { const el = document.getElementById(sec); if (!el) return ''; return el.innerText.replace(/\n{2,}/g, '\n').slice(0, 2600); }

  /* ── señalar en pantalla (buscar herramientas y botones) ── */
  function spot(el, ms = 4200) { if (!el) return; el.classList.add('px-spot'); try { el.scrollIntoView({block: 'center', behavior: REDUCED ? 'auto' : 'smooth'}); } catch {} setTimeout(() => el.classList.remove('px-spot'), ms); }
  async function pointAt(el) {
    if (!el) return; await sleep(350); const r = el.getBoundingClientRect(), l = layer.getBoundingClientRect(), s = AV(); if (!r.width) return;
    const tx = r.left - l.left + r.width / 2, ty = r.top - l.top + r.height / 2, left = tx > AW() / 2, x = clamp(left ? tx - s.w - 16 : tx + 16, 0, AW() - s.w), y = clamp(ty - s.h * .45, 0, AH() - s.h);
    mood('excited', 'point'); M && M.setYaw(left ? .5 : -.5); await flyTo(x, y, 700); spot(el); setTimeout(() => { if (M) M.setYaw(0); }, 2400);
  }
  const PLACES = [ // [palabras, nombre, sección, selector PC, selector celular, explicación]
    [/indicador/, 'Indicadores', 'chartView', '[data-panel="indicators"]', '[data-panel="indicators"]', 'Ahí agregas EMA, RSI, Bollinger, tus scripts Pine y Nova Nexus.'],
    [/plantilla|diseno guardad/, 'Plantillas', 'chartView', '#designsBtn', '#designsBtn', 'Guarda y aplica la configuración completa de tu gráfico.'],
    ...(window.CCTEco && CCTEco.on ? [[/\becos?\b|patron(es)? parecid|mismo patron|momentos? parecid/, 'Ecos', 'chartView', '#ecoBtn', '#moreBtn', 'Busca en la historia de este activo momentos con la misma forma y te enseña qué pasó después. Es historia, no una señal.']] : []),
    [/temporalidad|marco de tiempo|timeframe|1h|4h/, 'Temporalidades', 'chartView', '#timeframes', '#tfBtn', 'Cambia entre 1m, 5m, 1h, 4h, 1D…'],
    [/tipo de vela|velas heikin|heikin|linea de precio/, 'Tipo de vela', 'chartView', '#ctypeBtn', '#moreBtn', 'Velas, Heikin Ashi, línea y más.'],
    [/dividir|varios graficos|2 graficos|layout/, 'Dividir el gráfico', 'chartView', '#layoutBtn', '#moreBtn', 'Hasta 5 gráficos a la vez.'],
    [/deshacer/, 'Deshacer', 'chartView', '#undoDraw', '#undoDraw', 'Deshace tu último cambio: dibujos, indicadores, Mi seguimiento, alertas o ajustes.'],
    [/cambiar (de )?(moneda|cripto)|buscar (una )?(moneda|cripto)|(cambiar|elegir) (de )?exchange|otro exchange/, 'Buscar activo', 'chartView', '#symbolButton', '#symbolButton', 'Busca cualquier cripto y elige el exchange.'],
    [/anadir|agregar (una )?(cripto|moneda)|seguimiento/, 'Añadir a Mi seguimiento', 'watchView', '#addAsset', '#addAsset', 'Agrega criptos de cualquier exchange.'],
    [/crear (una )?alerta|nueva alerta/, 'Crear alerta', 'alertsView', '#alAdd', '#alAdd', 'O dímelo a mí: «avísame si BTC pasa 70 mil».'],
    [/alerta/, 'Alertas', 'alertsView', '.right-rail [data-side="alertsView"]', '#topAlertsBtn', 'Tus alertas de precio y de indicador.'],
    [/avisos con la app cerrada|app cerrada|notificacion/, 'Avisos con la app cerrada', 'notifView', '#pushOn', '#pushOn', 'En Configuración › Avisos: enciende «Activar notificaciones».'],
    [/calendario/, 'Calendario económico', 'newsView', '[data-nw-tab="cal"]', '[data-nw-tab="cal"]', 'Eventos pasados, de hoy y futuros.'],
    [/noticia/, 'Noticias', 'newsView', '.right-rail [data-side="newsView"]', '.bottom-nav [data-view="newsView"]', 'Cripto y bolsa en español.'],
    [/screener|senales/, 'Screener', 'screenerView', '.right-rail [data-side="screenerView"]', '.bottom-nav [data-view="screenerView"]', 'Señales de Nova Nexus en el top de criptos.'],
    [/lens|mi cuenta de bingx|mi cuenta del exchange|mis operaciones/, 'Nexus Lens', 'lensView', '.right-rail [data-side="lensView"]', '.bottom-nav [data-view="lensView"]', 'Tu cuenta, trades abiertos y operaciones.'],
    [/bot lab|crear (un )?bot|backtest|paper/, 'Nova Bot Lab', 'botLabView', '#rrBotLab', null, 'Crea, prueba y simula bots (versión de PC).'],
    [/discord/, 'Discord', 'discordView', '#rrDiscord', '#dcOpenFromSettings', 'Únete a Nova Nexus y manda tus avisos a tu canal.'],
    [/tema|modo oscuro|modo claro/, 'Tema claro/oscuro', null, '#rrTheme', '#themeBtn', 'Cambia entre claro y oscuro.'],
    [/preferencia|zona horaria|formato|decimales/, 'Hora, fecha y formato', 'customView', '#cuFmt', '#cuFmt', 'En Personalización › Apariencia.'],
    [/instalar|icono de la app/, 'Instalar la app', 'customView', '#appInstall', '#appInstall', 'Elige el ícono e instálala en tu celular.'],
    [/iniciar sesion|cuenta de google|login/, 'Iniciar sesión', null, '#rrAccount', '#accountBtn', 'Con Google: tu configuración viaja a todos tus dispositivos.'],
    [/saldo/, 'Saldo de la cuenta', null, '[data-acct-open]', '[data-acct-open]', 'La barra que te anima a usar stop loss.'],
    [/configuracion|ajustes/, 'Configuración', 'settingsView', '.right-rail [data-side="settingsView"]', '#settingsBtn', 'Cuenta, avisos, preferencias, app y datos.'],
    [/\bia\b|briefing|laboratorio/, 'IA', 'aiView', '.right-rail [data-side="aiView"]', '.bottom-nav [data-view="aiView"]', 'Analizar gráfico, Briefing del día y Laboratorio de indicadores.']
  ];
  async function findThing(t) {
    const h = H(), q = nrm(t), tools = h.tools(), desk = h.desktop();
    const tool = tools.find(x => q.includes(nrm(x.t)) || (/fibo/.test(q) && /fibonacci/i.test(x.t) && !/tiempo|abanico|circul|extension|canal|espiral|cuña/i.test(x.t)) || (/pincel|dibujar a mano/.test(q) && x.k === 'brush') || (/long|short/.test(q) && x.k === (q.includes('short') ? 'short' : 'long')) || (/texto/.test(q) && x.k === 'text'));
    if (tool) {
      h.go('chartView'); await sleep(desk ? 250 : 600); let el = null;
      if (desk) el = document.querySelector(`#toolRail [data-group="${tool.gid}"]`); // solo la señala: no la activa hasta que digas «Sí, actívala»
      else { const b = document.querySelector('[data-panel="tools"]'); if (b) { b.click(); await sleep(450); el = document.querySelector(`.sheet-item[data-tool="${tool.k}"]`); } }
      await pointAt(el); mood('happy', 'point');
      say(`¡Aquí está «${tool.t}»! Está en el grupo ${tool.g}${desk ? ' de la barra de la izquierda (el botón que brilla; toca su flechita para ver todo el grupo)' : ', dentro de «Dibujar»'}. ${tool.d}. ¿La activo?`); setChipsCustom([['Sí, actívala', '__tool:' + tool.k], ['Gracias', 'gracias']]); return true;
    }
    const pl = PLACES.find(x => x[0].test(q)); if (!pl) return false;
    const [, name, sec, selD, selM, why] = pl, sel = desk ? selD : selM;
    if (!sel) { say(`${name} está en la versión de PC: ${why}`); return true; }
    if (sec && !(desk && sec === 'chartView')) { const host = sec === 'chartView' ? 'chartView' : sec; if (!document.querySelector(sel) || !document.querySelector(sel).offsetParent) { h.go(host); await sleep(650); } }
    let el = document.querySelector(sel); if (el && !el.offsetParent && !desk && sel === '#moreBtn') el = document.querySelector('#moreBtn');
    await pointAt(el); mood('happy', 'point'); say(`Aquí está: ${name}. ${why}`); return true;
  }
  function setChipsCustom(list) { bub.querySelector('.px-chips').innerHTML = list.map(([t, q]) => `<button type="button" data-q="${esc(q)}">${esc(t)}</button>`).join(''); }

  /* Pixel nunca te sale con «tu API no tiene créditos», «conecta tu BingX», claves o la APK si tú no preguntaste por eso:
     esas frases se quitan de la respuesta (si no queda nada útil, se usa el respaldo). Es lo que pasaba cuando la IA repetía
     textos del panel abierto o avisos de otras partes de la app en vez de hacer lo que le pediste. */
  const OFFTOPIC = /cr[eé]dito|sin saldo|saldo insuficiente|pollen|top ?up|insufficient|quota|cuota|\bapi\b|\bapk\b|api ?key|secret ?key|clave (de )?(api|la ia)|tu ia\b|conect\w* (tu |el |la |una? )?(cuenta|exchange|bingx|api)|(api|cuenta|llaves?|claves?) (de |del )?(tu )?bingx|vincul\w* (tu |el )?(exchange|cuenta)/i;
  function tidyReply(t, asked) {
    t = String(t || '').trim(); if (!t) return '';
    if (OFFTOPIC.test(nrm(asked || ''))) return t; // sí preguntaste por eso
    const parts = t.split(/(?<=[.!?¡¿\n])\s+|\n+/); const keep = parts.filter(p => !OFFTOPIC.test(p));
    return keep.length === parts.length ? t : keep.join(' ').replace(/\s{2,}/g, ' ').trim();
  }
  /* ── IA con el contexto de la sección ── */
  const SYS_APP = `Eres NEXUS PIXEL, el copiloto de VORTEX (by Nova Nexus), una terminal de trading cripto profesional. Vives en toda la app; eres experto en trading y conoces la app de memoria.
QUÉ HAY EN VORTEX: Gráfico (velas, indicadores, Nova Nexus, dibujos; tú puedes dibujar), caja Long/Short con botón «Caja inteligente» (sugiere stop y objetivo y mueve el stop a tu favor), mapa de calor de liquidaciones, ${window.CCTEco && CCTEco.on ? 'Ecos (botón en la barra del gráfico o clic derecho; plan Plus: busca en años de historia momentos con la misma forma que el gráfico y enseña qué pasó después; NO predice la dirección, solo describe), ' : ''}Radar del mercado (mapa de cuadros de criptos), Mi seguimiento, Noticias + Calendario económico, Macro (miedo y codicia, dominancia), Screener (señales LONG/SHORT de Nova Nexus; «edad» = velas desde la señal), Alertas, IA (Analizar gráfico, Briefing, Laboratorio de indicadores), Nexus Lens (cuenta del exchange: estadísticas, diario de cada operación y Coach), Nova Bot Lab (bots, backtest, paper trading), Repetición, Calculadora de riesgo.
CÓMO PIENSAS: primero entiende QUÉ quiere exactamente (una respuesta, un dato, que hagas algo, o que le enseñes dónde está algo). Luego responde a eso y nada más.
REGLAS:
- Español de México, directo, claro y con buena onda. Sin relleno, sin repetir la pregunta, sin despedidas largas. Máximo 8 renglones salvo que pida detalle.
- Usa los DATOS que te paso; cita números concretos. Nunca inventes precios, noticias ni funciones que no existen. Si falta un dato, dilo en una frase.
- NUNCA hables de conectar el exchange, API keys, BingX ni de cuentas a menos que el usuario pregunte justo por eso.
- Si pregunta algo de trading general (conceptos, gestión de riesgo, psicología), responde como un trader experto con ejemplos prácticos.
- Si no queda claro, haz UNA pregunta concreta con 2-3 opciones.
- No prometas ganancias; si das una opinión de mercado, al final una nota muy breve de que no es asesoría financiera.`;
  async function llmText(sys, user, maxTokens = 650) { // SIEMPRE la IA propia de Pixel (pixelChat), nunca «Tu IA» ni rutas de pago
    const L = LLM(); if (!L || !(L.pixelChat || L.chat)) throw new Error('sin IA');
    const msgs = [{role: 'system', content: sys + profile() + VOZ()}, ...hist.slice(-4), {role: 'user', content: user}];
    const r = await Promise.race([L.pixelChat ? L.pixelChat(msgs, {maxTokens}) : L.chat(msgs, {purpose: 'text', maxTokens, noOwn: true}), sleep(90000).then(() => { throw new Error('tarde'); })]);
    const t = tidyReply(String(r && r.text || '').replace(/```[\s\S]*?```/g, '').replace(/^\s*\{\s*"reply"\s*:\s*"([\s\S]*?)"\s*(,\s*"actions"[\s\S]*)?\}\s*$/, (m, x) => { try { return JSON.parse('"' + x + '"'); } catch { return x; } }).trim(), user);
    if (!t) throw new Error('respuesta vacía'); hist.push({role: 'user', content: user.slice(0, 300)}, {role: 'assistant', content: t.slice(0, 600)}); if (hist.length > 12) hist.splice(0, hist.length - 12); return t;
  }
  const big = on => { bub.classList.toggle('long', !!on); if (!bub.hidden) placeBubble(); };

  async function skillNews(t) {
    const items = (window.CCTNews && CCTNews.items() || []).filter(n => n && n.title).sort((a, b) => (b.t || 0) - (a.t || 0)).slice(0, 30);
    if (!items.length) { H().go('newsView'); say('Aún no cargan las noticias. Dame unos segundos y vuelve a pedírmelo.'); return; }
    mood('analyzing', 'think'); say('Leyendo las noticias…', {busy: true});
    const list = items.map(n => `- [${n.t ? new Date(n.t).toLocaleString('es', {hour: '2-digit', minute: '2-digit', day: '2-digit', month: 'short'}) : ''}] ${n.title}${n.src ? ' (' + n.src + ')' : ''}${n.desc ? ' — ' + String(n.desc).slice(0, 140) : ''}`).join('\n');
    try { const r = await llmText(SYS_APP + '\nTAREA: resume las noticias que te paso. Máximo 8 viñetas cortas con lo más importante para cripto y bolsa, indicando si es positivo o negativo para el mercado, y al final 1 frase con el sentimiento general.', `${t}\n\nNOTICIAS RECIENTES:\n${list}`, 750); big(true); mood('happy', 'idle'); say(r); }
    catch { big(true); mood('surprised', 'idle'); say('No pude hablar con la IA, pero estos son los titulares más nuevos:\n' + items.slice(0, 6).map(n => '• ' + n.title).join('\n')); }
  }
  async function skillScreener(t) {
    const S = window.CCTScreener; if (S && S.useNova) S.useNova(); let rows = S ? S.rows() : []; if (section() !== 'screenerView') { H().go('screenerView'); await sleep(700); }
    if (!rows.filter(r => r.sig).length) { if (S && S.open) S.open(); mood('analyzing', 'think'); say('Estoy escaneando las criptos del Screener…', {busy: true}); for (let i = 0; i < 30 && !(S.rows().filter(r => r.sig).length && !S.busy()); i++) await sleep(1000); rows = S.rows(); }
    const sig = rows.filter(r => r.sig); if (!sig.length) { mood('thinking', 'idle'); say('Ahorita ninguna moneda del Screener tiene señal en esta temporalidad. Prueba otra (por ejemplo 15m o 4h) y te digo.'); return; }
    const q = nrm(t), want = /short|venta/.test(q) ? 'sell' : /long|compra/.test(q) ? 'buy' : '';
    const rank = sig.filter(r => !want || r.sig.side === want).map(r => ({r, sc: r.sig.score * 2 + (r.sig.div ? 2 : 0) - r.sig.ago * .6 + (r.sig.range ? -1.5 : 0)})).sort((a, b) => b.sc - a.sc).slice(0, 8);
    if (!rank.length) { say(`No hay señales ${want === 'sell' ? 'SHORT' : 'LONG'} ahorita en el Screener.`); return; }
    const tf = S.tf() || '1h', rowsTxt = rank.map(({r}) => `${r.symbol}: ${r.sig.range ? 'RANGO' : r.sig.side === 'buy' ? 'LONG' : 'SHORT'}, puntaje ${r.sig.score}/5${r.sig.div ? ', con divergencia' : ''}, salió hace ${r.sig.ago} velas (vigente ${r.sig.left} más), cambio 24h ${r.chg != null ? (+r.chg).toFixed(2) + '%' : '—'}, precio ${r.price}`).join('\n');
    mood('analyzing', 'think'); say('Comparando las señales…', {busy: true});
    const best = rank[0].r;
    try { const r = await llmText(SYS_APP + '\nTAREA: eres analista del Screener de Nova Nexus. Con las señales que te paso (ya ordenadas por calidad: puntaje alto, divergencia y señal reciente = mejor), elige la(s) mejor(es) entrada(s) para lo que pide el usuario, explica en 1 línea cada una por qué (confluencias: puntaje, divergencia, qué tan reciente, momentum de 24h) y menciona riesgos. Máximo 6 viñetas. Recomienda confirmar en el gráfico.', `${t}\n\nSEÑALES DEL SCREENER (${tf}):\n${rowsTxt}`, 650); big(true); mood('happy', 'thumbs'); say(r); }
    catch { big(true); mood('happy', 'thumbs'); say('Las mejores señales ahorita (por puntaje, divergencia y qué tan recientes):\n' + rank.slice(0, 5).map(({r}, i) => `${i + 1}. ${r.symbol.replace(/USDT$/, '')} · ${r.sig.side === 'buy' ? 'LONG' : 'SHORT'} · ${r.sig.score}/5${r.sig.div ? ' · div' : ''} · hace ${r.sig.ago} velas`).join('\n')); }
    setChipsCustom([[`Ver ${best.symbol.replace(/USDT$/, '')} en el gráfico`, '__open:' + best.symbol + ':' + tf], ...CHIPS.screenerView.slice(1, 3)]);
  }
  const COINS = {bitcoin: 'BTC', btc: 'BTC', ethereum: 'ETH', eth: 'ETH', ether: 'ETH', solana: 'SOL', sol: 'SOL', xrp: 'XRP', ripple: 'XRP', bnb: 'BNB', doge: 'DOGE', dogecoin: 'DOGE', ada: 'ADA', cardano: 'ADA', pepe: 'PEPE', sui: 'SUI', link: 'LINK', avax: 'AVAX', ton: 'TON', trx: 'TRX', shib: 'SHIB', ltc: 'LTC', dot: 'DOT', near: 'NEAR', apt: 'APT', arb: 'ARB', op: 'OP', wif: 'WIF', bonk: 'BONK', qnt: 'QNT'};
  function numIn(s) { const m = s.match(/(\d[\d.,]*)\s*(k|mil|m\b|millones?)?/); if (!m) return null; let raw = m[1].replace(/[.,]$/, ''); let v = /^\d{1,3}([.,]\d{3})+$/.test(raw) ? +raw.replace(/[.,]/g, '') : +raw.replace(',', '.'); if (m[2] === 'k' || m[2] === 'mil') v *= 1000; else if (m[2] === 'm' || /^millon/.test(m[2] || '')) v *= 1e6; return Number.isFinite(v) && v > 0 ? v : null; }
  async function skillAlert(t) {
    const h = H(), q = nrm(t); let base = null; for (const w of q.split(/[^a-z0-9]+/)) { if (COINS[w]) { base = COINS[w]; break; } const up = w.toUpperCase(); if (/^[A-Z0-9]{2,10}$/.test(up) && h.symbols().some(x => x === up + 'USDT')) { base = up; break; } }
    const sym = (base ? base + 'USDT' : (h.current() || 'BTCUSDT').replace(/[-_]/g, '').replace(/@.*/, '')); if (!/^[A-Z0-9]{3,20}$/.test(sym)) { say('Dime de qué cripto quieres la alerta (por ejemplo «avísame si BTC pasa 70 mil»).'); return; }
    const last = await h.price(sym); const pct = q.match(/(\d+(?:[.,]\d+)?)\s*(%|por ?ciento)/); let price = null;
    if (pct && last) { const k = +pct[1].replace(',', '.') / 100; price = /baj|caig|cae|abajo|desplom|pierd/.test(q) ? last * (1 - k) : last * (1 + k); }
    else { const rest = q.replace(/\b(btc|eth|sol|usdt)\b/g, ' '); price = numIn(rest); }
    if (!price) { h.go('alertsView'); await sleep(500); say(`¿En qué precio pongo la alerta de ${sym.replace(/USDT$/, '')}? ${last ? 'Ahorita está en ' + h.fmt(last) + '.' : ''} Dime por ejemplo «avísame si llega a ${last ? h.fmt(Math.round(last * 1.03)) : '70000'}».`); return; }
    if (!last) { say('No pude leer el precio actual; revisa tu conexión e inténtalo otra vez.'); return; }
    const dir = price > last ? 'up' : 'down', cond = /cruce|cruza/.test(q) ? null : (/(sube|suba|arriba|supere|rompa|pase|pasa|mayor)/.test(q) && dir === 'up') ? 'up' : (/(baje|baja|abajo|caiga|pierda|menor|debajo)/.test(q) && dir === 'down') ? 'down' : null;
    const a = h.addAlert({symbol: sym, price, dir, cond, last, repeat: /siempre|cada vez|todas las veces/.test(q) ? 'every' : 'once', notify: /discord/.test(q) ? (/app|celular|ambos|tambien/.test(q) ? 'both' : 'discord') : 'app', note: 'Creada con Nexus Pixel'});
    if (!a) { say('No pude crear esa alerta. Revisa el precio y la cripto.'); return; }
    h.go('alertsView'); await sleep(500); mood('happy', 'thumbs');
    say(`¡Listo! Te aviso cuando ${sym.replace(/USDT$/, '')} ${dir === 'up' ? 'suba a' : 'baje a'} ${h.fmt(price)} (ahora ${h.fmt(last)})${a.repeat === 'every' ? ', cada vez que pase' : ', una vez'}${a.notify !== 'app' ? ', también en Discord' : ''}.`);
    setChipsCustom([['Deshacer', '__undoalert:' + a.id], ['Otra alerta', 'Quiero crear otra alerta']]);
  }
  async function skillLens(t) { // Nexus Lens ya es parte de VORTEX: si tu exchange está conectado, Pixel ve tus números; si no, te explica cómo conectarlo
    const X = window.CCTExchange, on = !!(X && X.connected && X.connected()); let ctx = '';
    if (!on && !/conect|api|key|clave|como (lo )?(uso|activo|configuro)|vincul/.test(nrm(t))) { mood('happy', 'idle'); say('Para ver tus números necesito tu exchange conectado (botón «Conectar» en Nexus Lens, una sola vez). Mientras, pregúntame lo que quieras del gráfico.'); setChips(); return; }
    try { if (window.CCTLens && CCTLens.metrics()) ctx = await CCTLens.context(); } catch {}
    mood('thinking', 'think'); say(on ? 'Déjame ver tu cuenta en Nexus Lens…' : 'Te explico cómo conectar tu exchange…', {busy: true});
    const task = on && ctx ? '\nTAREA: eres el coach de la cuenta del usuario en Nexus Lens. Responde su pregunta con SUS números (win rate, P&L, pares, sesiones, posiciones). Breve, en viñetas, con acciones concretas. Para un análisis más largo, dile que use la pestaña «Coach IA» de Nexus Lens.'
      : '\nTAREA: ayuda con Nexus Lens. Se conecta solo con el exchange que el usuario conecta UNA vez en VORTEX (botón «Conectar exchange», cualquier exchange: BingX, Binance, Bybit, OKX, Bitget…). Explica cómo crear la API en su exchange con permiso SOLO de lectura (nunca retiros), pegar API Key y Secret Key (y passphrase si la pide), y que la firma se hace en su dispositivo. También puede tocar «Ver con una cuenta de ejemplo». Pasos cortos.';
    try { const r = await llmText(SYS_APP + task, `${t}${ctx ? '\n\nDATOS DE SU CUENTA (Nexus Lens):\n' + ctx.slice(0, 5000) : ''}`, 650); big(true); mood('happy', 'idle'); say(r); }
    catch { big(true); say(on ? 'No pude leer tu cuenta ahora. Abre la pestaña «Coach IA» de Nexus Lens para un análisis completo.' : 'Toca «Conectar exchange» en Nexus Lens, elige tu exchange y pega una API Key de SOLO lectura (nunca actives retiros). Se guarda en tu cuenta y Nexus Lens se configura solo.'); }
  }
  async function skillBot(t) {
    const h = H(), B = window.CCTBotLabUI, bots = B ? (B.state().bots || []).filter(b => b.status !== 'archived').map(b => { const r = (b.runs || [])[b.runs.length - 1]; return `${b.name} (${b.status})${r && r.metrics ? `: ${r.metrics.n} op., ${r.metrics.retPct != null ? (+r.metrics.retPct).toFixed(1) : '—'}%, aciertos ${r.metrics.winRate != null ? (+r.metrics.winRate).toFixed(0) : '—'}%, caída ${r.metrics.maxDDPct != null ? (+r.metrics.maxDDPct).toFixed(1) : '—'}%` : ''}`; }) : [];
    mood('thinking', 'think'); say('Pensando en tu bot…', {busy: true});
    const create = /crea|hazme|arma|construy/.test(nrm(t)) && t.length > 25;
    try {
      const r = await llmText(SYS_APP + '\nTAREA: ayuda a crear o mejorar bots de trading en Nova Bot Lab. Si el usuario describe una estrategia, conviértela en una descripción clara para el bot (activo, temporalidad, condiciones de entrada y salida, stop loss y take profit) y da 2-3 consejos de riesgo. Si pide consejos, revisa sus bots (si hay datos) y sugiere mejoras concretas. Recomienda backtest y paper trading antes de dinero real. Máximo 8 viñetas.', `${t}\n\nMIS BOTS:\n${bots.join('\n') || '(aún no tiene bots)'}`, 700);
      big(true); mood('happy', 'idle'); say(r);
    } catch { big(true); say('Para un buen bot: define activo y temporalidad, una condición clara de entrada (p. ej. cruce de EMA + RSI), stop loss y take profit, y riesgo de 1% por operación. Pruébalo con backtest y luego en paper trading antes de usar dinero real.'); }
    if (h.desktop()) setChipsCustom([...(create ? [['Crear este bot en Bot Lab', '__bot:' + t.slice(0, 400)]] : []), ['Abrir Nova Bot Lab', '__go:botLabView'], ['Consejos', 'Dame consejos para mejorar mis bots']]);
    else setChipsCustom([['¿Dónde está Bot Lab?', '¿Dónde encuentro Nova Bot Lab?']]);
  }
  async function skillGeneral(t) {
    const sec = section(); mood('thinking', 'think'); say('Déjame pensarlo…', {busy: true});
    const extra = sec === 'alertsView' ? '\nMIS ALERTAS: ' + JSON.stringify(H().alerts().slice(0, 15)) : '';
    try { const r = await llmText(SYS_APP + `\nEl usuario está en la sección «${NAMES[sec] || sec}». Responde lo que pregunta usando lo que se ve en su pantalla. Si pregunta dónde está algo, dile exactamente el botón y la sección.`, `${t}\n\nLO QUE SE VE EN SU PANTALLA (${NAMES[sec] || sec}):\n${screenText(sec)}${extra}`, 550); big(r.length > 260); mood('happy', 'idle'); say(r); }
    catch { mood('surprised', 'idle'); say('No pude hablar con la IA ahorita. Pero puedo enseñarte dónde está cada cosa: pregúntame «¿dónde está…?».'); }
  }
  /* En PC: palabras que indican que hablas del panel derecho y no del gráfico */
  const SIDE_KW = {watchView: /(seguimiento|watchlist|mi lista|lista de monedas|cual se mueve|panel)/, newsView: /(noticia|titular|resum|panel)/, alertsView: /(alerta|panel)/, lensView: /(lens|mis (trades|operaciones|posiciones)|mi (cuenta|saldo|equity|win ?rate|historial)|coach)/, botLabView: /(\bbots?\b|bot lab|panel)/, aiView: /(panel|esta seccion|aqui)/, settingsView: /(config|ajuste|panel)/, discordView: /(discord|panel)/, screenerView: /(screener|panel)/};
  /* A qué habilidad va cada pedido */
  async function routeApp(text) {
    const q = nrm(text), sec = section();
    if (text.startsWith('__')) { const [k, a, b] = text.split(':'); const h = H();
      if (k === '__tool') { h.pickTool(a); say('Listo, ya está activa. Toca el gráfico para empezar.'); return true; }
      if (k === '__open') { h.openSymbol(a, b); h.go('chartView'); say(`Abrí ${a.replace(/USDT$/, '')} en ${b}. ¿Te dibujo soportes y resistencias?`); setChips(); return true; }
      if (k === '__undoalert') { say(h.removeAlert(a) ? 'Listo, quité esa alerta.' : 'Esa alerta ya no existe.'); setChips(); return true; }
      if (k === '__go') { h.go(a); setTimeout(setChips, 700); say(`Abrí ${NAMES[a] || a}.`); return true; }
      if (k === '__paint') { await paint(a, b); return true; }
      if (k === '__bot') { h.go('botLabView'); await sleep(500); if (window.CCTBotLabUI && CCTBotLabUI.nl) CCTBotLabUI.nl(text.slice(6)); say('Listo: en Nova Bot Lab la IA está convirtiendo tu estrategia en reglas. Revísalas y pruébala con el backtest.'); return true; }
      return true; }
    if (/^(gracias|ok|va|sale|listo)\b/.test(q)) { mood('love', 'wave'); say('¡Para eso estoy! 💜'.replace(' 💜', '')); return true; }
    if (/(donde|no encuentro|como (abro|pongo|activo|uso|cambio|encuentro)|muestrame|ensename|ubica)/.test(q) && await findThing(text)) return true;
    if (/(alerta|avisame|avisa(me)? (si|cuando)|notificame)/.test(q) && /(\d|%|crea|pon|hazme|quiero)/.test(q)) { await skillAlert(text); return true; }
    if (/noticia|resum|que (esta )?pasa|que mueve|mercado hoy|titulares/.test(q) && (sec === 'newsView' || /noticia|titular/.test(q))) { await skillNews(text); return true; }
    const desk = !!(H() && H().desktop()); // en PC el gráfico SIEMPRE está a la vista: el panel derecho solo manda si lo mencionas
    const aboutChart = !!(CMD && CMD.chartish(text)) && !/(screener|noticia|nexus lens|api key|\bbots?\b|bot lab|alerta)/.test(q); // habla del gráfico: nunca se va a la sección del panel derecho
    if ((sec === 'screenerView' && (desk ? /(screener|mejor(es)? (entrada|senal)|confluencia)/ : /(mejor|entrada|long|short|confluencia|senal|cual|analiza)/).test(q)) || /screener/.test(q)) { await skillScreener(text); return true; }
    if (/\bbots?\b|estrategia automat|bot lab/.test(q) && !/screener/.test(q)) { await skillBot(text); return true; }
    const lensQ = /nexus lens|api key|secret key|conectar (mi |el |tu )?(exchange|cuenta)|mis (trades|operaciones|posiciones)|mi (cuenta|saldo|equity|win ?rate|historial)|como (voy|me va) (en|con) (mis|el) trad/.test(q);
    const exOn = !!(window.CCTExchange && CCTExchange.connected && CCTExchange.connected()), lensAsk = /nexus lens|api key|secret key|conectar (mi |el |tu )?(exchange|cuenta)|coach/.test(q);
    if (lensAsk || (lensQ && exOn) || (sec === 'lensView' && !D.parse(text).length && !aboutChart && SIDE_KW.lensView.test(q))) { await skillLens(text); return true; } // sin exchange conectado, «mis posiciones» lo contesta con tu gráfico (y tu cuenta demo), sin pedirte conectar nada
    if (sec !== 'chartView' && !aboutChart && !D.parse(text).length && (!desk || (SIDE_KW[sec] && SIDE_KW[sec].test(q) && !/grafic|vela|indicador|\bema\b|rsi|soporte|resistencia|tendencia|dibuj|canal|fibo|linea|color/.test(q)))) { await skillGeneral(text); return true; }
    return false;
  }

  /* ── se asoma de vez en cuando con una sugerencia de la sección (máximo una por sección al día) ── */
  const TIPS = {newsView: ['¿Te resumo las noticias?', 'Resume las noticias'], screenerView: ['¿Te digo cuál tiene la mejor entrada?', '¿Cuál tiene la mejor entrada del screener?'], alertsView: ['¿Te ayudo a crear una alerta?', 'Quiero crear una alerta'], lensView: ['¿Te digo qué mejorar en tus trades?', '¿Qué es lo que más debo mejorar según mis operaciones?'], botLabView: ['¿Armamos un bot juntos?', 'Ayúdame a crear un bot'], chartView: ['¿Te dibujo soportes y resistencias?', 'Marca soportes y resistencias'], watchView: ['¿Te digo cuál se mueve más?', '¿Cuál de mi seguimiento se está moviendo más?']};
  let lastSec = '', lastTip = 0, tipTimer = 0;
  function maybeTip(sec) {
    if (open || busy || CFG().tips === false || !TIPS[sec] || Date.now() - lastTip < 90000) return; const day = new Date().toDateString(); ls.tips = ls.tips || {}; if (ls.tips[sec] === day) return;
    clearTimeout(tipTimer); tipTimer = setTimeout(() => { if (open || section() !== sec) return; if (!fab.getClientRects().length) { tipTimer = setTimeout(() => maybeTip(section()), 5000); return; } /* Pixel aún no se ve (cuenta cargando): se espera; antes el mensaje salía fuera de la pantalla */ ls.tips[sec] = day; store(); lastTip = Date.now(); setTip(TIPS[sec][0]); tip.dataset.q = TIPS[sec][1]; tip.hidden = false; const r = fab.getBoundingClientRect(), l = layer.getBoundingClientRect(); tip.style.left = clamp(r.left - l.left + r.width / 2 - 110, 8, AW() - 228) + 'px'; tip.style.top = (r.top - l.top - 46) + 'px'; fab.classList.add('peek-up'); tipTimer = setTimeout(() => closeTip(), 6500); }, 2500);
  }
  tip.addEventListener('pointerdown', e => e.stopPropagation()); // el mensajito va encima del avatar: tocarlo nunca abre a Pixel por debajo
  tip.addEventListener('click', async e => { if (e.target.closest('.px-tip-x')) { e.preventDefault(); e.stopPropagation(); setTips(false); return; } const q = tip.dataset.q; closeTip(true); await show(false); if (open) ask(q); });
  setInterval(() => { const sec = section(); if (sec !== lastSec) { lastSec = sec; placePeek(); if (open) { setChips(); if (!busy) { const h = home(); flyTo(h.x, h.y, 500); } } else maybeTip(sec); } }, 1200);

  /* ── Vigía de tus reglas: cada cierto tiempo mira el gráfico, lo compara con tus reglas y te deja un mensajito con su lectura ──
       (lectura de indicadores y mensaje de respaldo en pixel-watch.js; cada cuánto se elige en la tarjeta de Pixel: «Avisos de tus reglas») */
  const W = window.NexusPixelWatch; let watchKey = '', watchAt = 0, watchSig = '', watchSaid = 0, watchBusy = false, watchHide = 0;
  function showWatch(text) {
    lastTip = Date.now(); hist.push({role: 'assistant', content: text}); if (hist.length > 12) hist.splice(0, hist.length - 12);
    if (open) { if (busy) return; wake(); mood('excited', 'idle'); bub.hidden = false; say(text); setTimeout(() => { if (!busy) mood('neutral', 'idle'); }, 2600); return; }
    clearTimeout(tipTimer); clearTimeout(watchHide); setTip(text); tip.dataset.q = '¿Por qué lo dices? Explícame tu lectura del gráfico con mis reglas'; tip.classList.add('px-watch'); tip.hidden = false;
    const r = fab.getBoundingClientRect(), l = layer.getBoundingClientRect(), w = tip.offsetWidth, hh = tip.offsetHeight;
    tip.style.left = clamp(r.left - l.left + r.width / 2 - w + 24, 8, Math.max(8, AW() - w - 8)) + 'px'; tip.style.top = Math.max(8, r.top - l.top - hh - 10) + 'px'; fab.classList.add('peek-up');
    watchHide = setTimeout(() => closeTip(), 14000);
  }
  async function ruleWatch(force) {
    const h = H(), c = CFG(), every = W ? W.every(c) : 0; if (!W || !h || (!every && !force) || watchBusy || busy || document.hidden || !onChart() || !fab.getClientRects().length) return null;
    const key = h.symbol() + '|' + h.interval(), now = Date.now(), coin = String(h.symbol()).replace(/(USDT|USDC|FDUSD|BUSD)$/, '') || h.symbol();
    if (key !== watchKey && !force) { watchKey = key; watchSig = ''; watchAt = now - every * 6e4 + 40000; return null; } // gráfico nuevo: primera lectura a los 40 s
    if (!force && (now - watchAt < every * 6e4 || !tip.hidden)) return null;
    let ctx = null; try { ctx = window.CCT_getAIContext && window.CCT_getAIContext(); } catch {} const R = W.read(ctx); if (!R) return null;
    watchAt = now; watchKey = key; if (!force && R.sig === watchSig && now - watchSaid < 60 * 6e4) return null; // nada cambió: no repite lo mismo (como mucho, un recordatorio por hora)
    watchBusy = true; let text = '';
    try { const L = LLM(); if (L && (L.pixelChat || L.chat)) { const wm = [{role: 'system', content: W.SYS + profile()}, {role: 'user', content: W.prompt(R, coin, h.interval(), ctx)}]; const r = await Promise.race([L.pixelChat ? L.pixelChat(wm, {maxTokens: 150, timeout: 30000}) : L.chat(wm, {purpose: 'text', maxTokens: 150, noOwn: true}), sleep(32000).then(() => { throw new Error('tarde'); })]); text = W.clean(tidyReply(r && r.text, '')); } } catch {}
    watchBusy = false; if (!text) text = W.local(R, coin, h.interval(), c);
    if (h.symbol() + '|' + h.interval() !== key || (busy && !force)) return null; // cambiaste de gráfico mientras pensaba
    watchSig = R.sig; watchSaid = Date.now(); showWatch(text); return text;
  }
  setInterval(() => { ruleWatch(false).catch(() => {}); }, 15000);
  addEventListener('cct-pixel-cfg', () => { watchSig = ''; watchAt = Date.now() - 1e9; watchKey = H() ? H().symbol() + '|' + H().interval() : ''; setTimeout(() => ruleWatch(false).catch(() => {}), 4000); }); // reglas nuevas: te lo demuestra enseguida

  /* ── abrir / cerrar ── */
  async function ensureModel() {
    if (M) return M; if (loading) return loading;
    av.classList.add('loading');
    loading = import('./pixel-model.js').then(mod => { M = mod.create(cv); try { M.setColor(CFG().color || 'purple'); } catch {} av.classList.remove('loading'); return M; })
      .catch(e => { av.classList.remove('loading'); loading = null; throw e; });
    return loading;
  }
  async function show(greet) {
    if (open && !hiding) return; const g = ++gen; open = true; hiding = false; ls.open = true; store(); fab.classList.add('on'); fab.setAttribute('aria-label', 'Nexus Pixel está activo'); closeTip(true);
    clearTimeout(closeT); bub.classList.remove('px-closing'); av.classList.remove('px-fading');
    const s = AV(), pk = peekSpot(); if (av.hidden) place(pk.x - s.w / 2, pk.y + 30); av.hidden = false; fab.classList.add('out'); // sale desde donde se estaba asomando
    try { await ensureModel(); } catch { if (g !== gen) return; av.hidden = true; open = false; fab.classList.remove('on', 'out'); try { window.CCT_bot && window.CCT_bot.toast('No se pudo cargar a Nexus Pixel. Revisa tu conexión.'); } catch {} return; }
    if (g !== gen) return; if (M) M.pause(false);
    mood('excited', 'fly'); const h = home(); await flyTo(h.x, h.y, greet ? 1000 : 500); if (g !== gen) return;
    setChips(); const sec = section(), G = {newsView: 'Te puedo resumir las noticias o decirte qué mueve al mercado.', screenerView: 'Te digo cuál tiene la mejor entrada, las mejores LONG o SHORT y cuál tiene más confluencias.', alertsView: 'Dime qué alerta quieres, por ejemplo «avísame si BTC pasa 70 mil», y yo la creo.', lensView: 'Te digo cómo vas con tus trades y qué mejorar, o te ayudo a conectar tu exchange.', botLabView: 'Armemos juntos un bot o te doy consejos para mejorar los tuyos.', watchView: 'Te digo cuál se mueve más o te enseño dónde está cada cosa.', aiView: 'Te ayudo en toda la app: pregúntame dónde está algo o qué puedo hacer en cada sección.', settingsView: 'Pregúntame dónde se configura cualquier cosa.'};
    if (greet) { mood('happy', 'wave'); say(`¡Hola${CFG().nombre ? ', ' + CFG().nombre : ''}! Soy Nexus Pixel. ${G[sec] && !(H() && H().desktop()) ? G[sec] : 'Pídeme que te dibuje el canal, el rango, soportes y resistencias… o pregúntame lo que quieras de ' + (H() ? H().symbol() : 'tu gráfico') + '.' + (G[sec] && H() && H().desktop() ? ' ' + G[sec] : '')}`); setTimeout(() => { if (!busy) mood('neutral', 'idle'); }, 2400); }
    else { mood('neutral', 'idle'); say('Aquí sigo. ¿Qué te dibujo?', {instant: true}); }
    lastAct = Date.now();
  }
  async function hide() {
    if (!open || hiding) return; const g = ++gen; cancelMic(); clearInterval(typer); closeTip(true); open = false; hiding = true; ls.open = false; store();
    bub.classList.add('px-closing'); clearTimeout(closeT); closeT = setTimeout(() => { if (!open) { bub.hidden = true; bub.classList.remove('px-closing', 'busy', 'working', 'long', 'listening'); } }, REDUCED ? 0 : 190); // el globo se desvanece (no se queda colgado)
    mood('wink', 'wave'); await sleep(REDUCED ? 0 : 320); if (g !== gen) return;
    mood('happy', 'fly'); { const s = AV(), pk = peekSpot(); await flyTo(pk.x - s.w / 2, pk.y - s.h * .5, 520); if (g !== gen) return; av.classList.add('px-fading'); await flyTo(pk.x - s.w / 2, pk.y + 20, 240); if (g !== gen) return; }
    hiding = false; av.hidden = true; av.classList.remove('px-fading'); fab.classList.remove('on', 'out'); fab.setAttribute('aria-label', 'Abrir a Nexus Pixel'); if (M) { M.setVel(0, 0); M.pause(true); }
  }
  fab.addEventListener('click', () => { if (open) { if (bub.hidden) { bub.hidden = false; placeBubble(); input.focus({preventScroll: true}); } else hide(); } else show(true); });
  /* Recomendaciones (sugerencias de cada sección y avisos de tus reglas): se apagan con la X del mensajito o con el foco del encabezado; se guardan en tu cuenta */
  const tipsOn = () => { const c = CFG(); return c.tips !== false && !(W && W.every(c) === 0); };
  function paintTipsSw() { const b = bub.querySelector('.px-tipsw'); if (!b) return; const on = tipsOn(); b.classList.toggle('off', !on); b.setAttribute('aria-pressed', String(on)); b.title = on ? 'Recomendaciones: activadas (tócalo para apagarlas)' : 'Recomendaciones: apagadas (tócalo para activarlas)'; }
  const pxToast = m => { try { if (window.CCT_toast) window.CCT_toast(m); else if (window.CCT_bot) window.CCT_bot.toast(m); } catch {} };
  function setTips(on, why) {
    setCfgSafe(on ? {tips: true, vigia: W ? W.DEF_EVERY : 30} : {tips: false, vigia: 0}); paintTipsSw(); if (!on) closeTip();
    pxToast(on ? 'Recomendaciones de Nexus Pixel activadas' : (why || 'Listo: Nexus Pixel ya no te dará recomendaciones. Puedes activarlas en su configuración.'));
  }
  bub.addEventListener('click', e => { const q = e.target.closest('[data-q]'); if (q) { ask(q.dataset.q); return; } if (e.target.closest('[data-px=tips]')) { setTips(!tipsOn()); return; } if (e.target.closest('[data-px=close]')) hide(); });
  addEventListener('cct-pixel-cfg', paintTipsSw); setTimeout(paintTipsSw, 1500);
  bub.querySelector('form').addEventListener('submit', e => { e.preventDefault(); if (micOn()) { stopMic(); return; } ask(input.value); }); // grabando: «enviar» manda tu audio
  input.addEventListener('keydown', e => e.stopPropagation());

  /* ── Micrófono: háblale a Pixel. Tocas el micrófono y te escucha SIN cortarte (aunque hagas pausas) hasta que vuelvas a tocarlo
       o le des «enviar»; entonces manda tu audio. Graba tu voz y la transcribe el servidor de IA de VORTEX (celular y PC).
       Si el navegador no puede grabar, usa su dictado y lo reinicia solo en cada pausa para que no se apague. ── */
  const mic = bub.querySelector('.px-mic'), SR = window.SpeechRecognition || window.webkitSpeechRecognition; let rec = null;
  const VXURL = 'https://vortex-push.soobroon.workers.dev', MAXREC = 5 * 60000; // tope de seguridad: 5 minutos por audio
  const canRecord = () => !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder);
  let mr = null, mStream = null, mTimer = 0, micClock = 0, cancelled = false, wantRec = false;
  const micOn = () => !!(rec || (mr && mr.state === 'recording'));
  function micUI(on) {
    mic.classList.toggle('on', on); bub.classList.toggle('listening', on); clearInterval(micClock); mic.removeAttribute('data-t');
    mic.setAttribute('aria-label', on ? 'Terminar y enviar tu audio' : 'Hablarle a Nexus Pixel'); mic.title = on ? 'Toca para terminar y enviar' : 'Háblale';
    input.placeholder = on ? 'Te escucho… habla con calma. Toca el micrófono o enviar cuando termines' : 'Pídeme algo: «dibuja el canal»…';
    if (on) { input.value = ''; mood('surprised', 'idle'); status('te escucho…'); const t0 = Date.now(); const tick = () => { const sec = Math.floor((Date.now() - t0) / 1000); mic.dataset.t = Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0'); }; tick(); micClock = setInterval(tick, 500); }
    else status('IA de VORTEX');
  }
  function stopMic() { wantRec = false; if (rec) { try { rec.stop(); } catch {} } if (mr && mr.state === 'recording') { try { mr.stop(); } catch {} } }
  function cancelMic() { if (!micOn()) return; cancelled = true; stopMic(); } // al despedir a Pixel: se descarta, no se manda
  function relMic() { clearTimeout(mTimer); mTimer = 0; try { mStream && mStream.getTracks().forEach(t => t.stop()); } catch {} mStream = null; }
  function toWav(buf) { // 16 kHz mono, 16 bits
    const n = buf.length, out = new DataView(new ArrayBuffer(44 + n * 2)), W = (o, t) => { for (let i = 0; i < t.length; i++) out.setUint8(o + i, t.charCodeAt(i)); };
    W(0, 'RIFF'); out.setUint32(4, 36 + n * 2, true); W(8, 'WAVE'); W(12, 'fmt '); out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, 1, true); out.setUint32(24, 16000, true); out.setUint32(28, 32000, true); out.setUint16(32, 2, true); out.setUint16(34, 16, true); W(36, 'data'); out.setUint32(40, n * 2, true);
    for (let i = 0; i < n; i++) { const v = Math.max(-1, Math.min(1, buf[i])); out.setInt16(44 + i * 2, v < 0 ? v * 0x8000 : v * 0x7fff, true); } return out.buffer;
  }
  const b64 = ab => { const u = new Uint8Array(ab); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
  async function transcribe(blob) {
    const AC = window.AudioContext || window.webkitAudioContext, ac = new AC(), dec = await ac.decodeAudioData(await blob.arrayBuffer()); try { ac.close(); } catch {}
    const len = Math.ceil(dec.duration * 16000), off = new OfflineAudioContext(1, Math.max(1, len), 16000), src = off.createBufferSource(); src.buffer = dec; src.connect(off.destination); src.start(); const pcm = (await off.startRendering()).getChannelData(0);
    const wav = toWav(pcm);
    /* 1) Whisper (gratis, hecho para transcribir, sabe que hablas español y conoce el vocabulario de VORTEX): manda el audio tal cual
          se grabó (comprimido) y, si es corto, también en WAV para el respaldo de Cloudflare. */
    try {
      const ctl1 = new AbortController(), to1 = setTimeout(() => ctl1.abort(), 45000 + Math.min(60000, dec.duration * 300));
      try {
        const r = await fetch(VXURL + '/ai/stt', {method: 'POST', headers: {'content-type': 'application/json'}, signal: ctl1.signal,
          body: JSON.stringify({audio: b64(await blob.arrayBuffer()), mime: blob.type || 'audio/webm', wav: dec.duration <= 75 ? b64(wav) : ''})});
        if (r.ok) { const j = await r.json(); if (j && typeof j.text === 'string') return j.text.replace(/^["«“\s]+|["»”\s]+$/g, '').trim(); }
      } finally { clearTimeout(to1); }
    } catch (e) { console.warn('Pixel voz (Whisper)', e); }
    /* 2) respaldo: el camino anterior (modelo de audio de Pollinations) */
    const body = {model: 'openai-audio', temperature: 0, max_tokens: 1200, messages: [{role: 'system', content: VL().TRANSCRIBE || 'Eres un transcriptor. Escribe EXACTAMENTE lo que dice la persona en el audio, completo de principio a fin, en español, sin responderle, sin comillas y sin agregar nada. Si no se entiende nada, responde solo: ""'}, {role: 'user', content: [{type: 'text', text: 'Transcribe este audio completo.'}, {type: 'input_audio', input_audio: {data: b64(wav), format: 'wav'}}]}]};
    const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), 30000 + Math.min(60000, dec.duration * 400));
    try { const r = await fetch(VXURL + '/ai', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify(body), signal: ctl.signal}); if (!r.ok) throw new Error('HTTP ' + r.status); const j = await r.json(), m = j && j.choices && j.choices[0] && j.choices[0].message || {}, t = m.content || (m.audio && m.audio.transcript) || ''; return String(t || '').replace(/^["«“\s]+|["»”\s]+$/g, '').trim(); }
    finally { clearTimeout(to); }
  }
  async function recordVoice() {
    cancelled = false;
    try { mStream = await navigator.mediaDevices.getUserMedia({audio: {echoCancellation: true, noiseSuppression: true, autoGainControl: true}}); }
    catch (e) { relMic(); if (SR && e && e.name !== 'NotAllowedError' && e.name !== 'NotFoundError') { dictate(); return; } say(e && e.name === 'NotFoundError' ? 'No encontré ningún micrófono conectado. Conecta uno y vuelve a intentarlo.' : 'Necesito permiso para usar el micrófono: permítelo en el aviso del navegador (o en el candado de la barra de direcciones) y vuelve a tocarlo.'); return; }
    if (!open) { relMic(); return; }
    const mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'].find(m => { try { return MediaRecorder.isTypeSupported(m); } catch { return false; } }) || '';
    const chunks = []; mr = new MediaRecorder(mStream, mime ? {mimeType: mime} : {}); mr.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
    const t0 = Date.now(); mTimer = setTimeout(stopMic, MAXREC); // sin corte por silencio: solo tú decides cuándo termina
    mr.onstop = async () => { const dur = Date.now() - t0, type = (mr && mr.mimeType) || mime || 'audio/webm'; relMic(); mr = null; micUI(false);
      if (cancelled || !open) { cancelled = false; mood('neutral', 'idle'); return; }
      if (!chunks.length || dur < 600) { mood('neutral', 'idle'); say('No alcancé a escucharte. Toca el micrófono y habla.'); return; }
      busy = true; bub.classList.add('working'); mood('thinking', 'think'); say('Escuchando lo que dijiste…', {busy: true}); status('transcribiendo…');
      let t = ''; try { t = VL().clean(await transcribe(new Blob(chunks, {type}))); } catch (e) { console.warn('Pixel voz', e); } // sin muletillas ni repeticiones
      busy = false; bub.classList.remove('working'); status('IA de VORTEX'); if (!open) return;
      if (!t || t.length < 2) { mood('surprised', 'idle'); say('No te entendí bien. Intenta de nuevo hablando un poco más cerca del micrófono, o escríbeme.'); return; }
      input.value = t; ask(t); };
    mr.start(250); micUI(true);
  }
  function dictate() { // respaldo: dictado del navegador, reiniciado en cada pausa para que no se apague mientras hablas
    cancelled = false; wantRec = true; let said = '', part = '', fail = '', restarts = 0, lastStart = 0, first = true;
    const start = () => {
      rec = new SR(); rec.lang = window.VXLang === 'en' ? 'en-US' : 'es-MX'; rec.interimResults = true; rec.continuous = false; rec.maxAlternatives = 1; part = ''; fail = ''; lastStart = Date.now();
      rec.onstart = () => { if (first) { first = false; micUI(true); } };
      rec.onresult = e => { part = VL().fromResults(e.results).trim(); input.value = VL().merge(said, part); }; // sin duplicar lo que Android repite
      rec.onerror = e => { fail = e.error; };
      rec.onend = () => { said = VL().merge(said, part); part = '';
        const fatal = ['not-allowed', 'service-not-allowed', 'audio-capture', 'language-not-supported'].includes(fail);
        if (Date.now() - lastStart < 700) restarts++; else restarts = 0;
        if (wantRec && !cancelled && open && !fatal && restarts < 6) { try { start(); return; } catch {} }
        rec = null; wantRec = false; micUI(false); mood('neutral', 'idle'); if (cancelled || !open) { cancelled = false; return; }
        if (said) { const t = VL().clean(said) || said; input.value = t; ask(t); return; }
        if (fail === 'not-allowed' || fail === 'service-not-allowed') { say('Necesito permiso para usar el micrófono: actívalo en los permisos del navegador (o de VORTEX) y vuelve a tocarlo.'); return; }
        say('No te escuché. Toca el micrófono y vuelve a intentarlo.'); };
      rec.start();
    };
    try { start(); } catch { rec = null; wantRec = false; say('No se pudo iniciar el micrófono. Inténtalo otra vez.'); }
  }
  mic.addEventListener('click', () => {
    if (micOn()) { stopMic(); return; } // segundo toque: termina y manda tu audio
    if (busy) return; wake();
    if (canRecord()) { recordVoice(); return; }
    if (SR) { dictate(); return; }
    say('Tu navegador no permite usar el micrófono. Puedes escribirme o usar el micrófono del teclado.');
  });

  /* ── tocar, girar 360° y mover ── */
  let drag = null, taps = 0, tapT = 0;
  cv.addEventListener('pointerdown', e => { e.stopPropagation(); wake(); drag = {x: e.clientX, y: e.clientY, moved: 0, id: e.pointerId}; cv.setPointerCapture(e.pointerId); });
  cv.addEventListener('pointermove', e => { if (!drag || !M) return; const dx = e.clientX - drag.x; drag.moved += Math.abs(dx); drag.x = e.clientX; M.addYaw(dx * .018); });
  const endDrag = () => { if (!drag) return; const tap = drag.moved < 6; drag = null;
    if (!M) return; if (tap) { const now = Date.now(); taps = now - tapT < 320 ? taps + 1 : 1; tapT = now; if (taps >= 2) { mood('excited', 'celebrate'); setTimeout(() => mood('neutral', 'idle'), 1600); } else { mood(['happy', 'wink', 'love', 'excited'][Math.floor(Math.random() * 4)], 'wave'); if (bub.hidden) { bub.hidden = false; placeBubble(); } setTimeout(() => { if (!busy) mood('neutral', 'idle'); }, 1500); } }
    else setTimeout(() => { if (!drag && M) M.setYaw(Math.round(M.yaw / (Math.PI * 2)) * Math.PI * 2); }, 2200); };
  cv.addEventListener('pointerup', endDrag); cv.addEventListener('pointercancel', endDrag);
  const hd = bub.querySelector('.px-hd'); let mv = null;
  hd.addEventListener('pointerdown', e => { if (e.target.closest('button')) return; e.stopPropagation(); mv = {x: e.clientX, y: e.clientY, px: pos.x, py: pos.y}; hd.setPointerCapture(e.pointerId); });
  hd.addEventListener('pointermove', e => { if (!mv) return; const s = AV(); place(clamp(mv.px + e.clientX - mv.x, 0, AW() - s.w), clamp(mv.py + e.clientY - mv.y, 0, AH() - s.h)); });
  const endMv = () => { if (!mv) return; mv = null; const s = AV(); ls.home2 = {rx: AW() - pos.x - s.w, by: AH() - pos.y - s.h}; store(); };
  hd.addEventListener('pointerup', endMv); hd.addEventListener('pointercancel', endMv);
  for (const el of [av, bub, fab]) for (const ev of ['pointerdown', 'wheel', 'touchstart', 'contextmenu']) el.addEventListener(ev, e => e.stopPropagation(), {passive: ev !== 'contextmenu'}); // tocar al avatar no mueve el gráfico

  /* ── descanso, visibilidad y tamaño ── */
  function wake() { lastAct = Date.now(); if (M && M.expr === 'sleep') mood('surprised', 'idle'), setTimeout(() => { if (!busy) mood('neutral', 'idle'); }, 900); }
  setInterval(() => {
    if (!M || !open) return; const vis = !document.hidden; M.pause(!vis);
    if (vis && !busy && Date.now() - lastAct > 90000 && M.expr !== 'sleep') mood('sleep', 'idle');
  }, 1000);
  addEventListener('resize', () => { if (!open || busy) return; const h = home(); place(h.x, h.y); });
  if (window.ResizeObserver) { const ro = new ResizeObserver(() => { placePeek(); if (open && !busy && !mv) { const h = home(); place(h.x, h.y); } }); ro.observe(area); ro.observe(layer); }
  addEventListener('resize', placePeek); setTimeout(placePeek, 300);
  if (ls.open) setTimeout(() => show(false), 1800);
  addEventListener('cct-pixel-cfg', () => { try { if (M) M.setColor(CFG().color || 'purple'); } catch {} });
  window.NexusPixel = {show, hide, ask, watch: () => ruleWatch(true), say: async t => { try { if (!open) await show(false); mood('excited', 'fly'); say(t); } catch {} }, get open() { return open; }}; // say: el Radar de oportunidades te lo cuenta
})();
