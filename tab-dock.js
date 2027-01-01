/* VORTEX · Barra de secciones de la tablet (solo con html.vx-tab): vertical, a la derecha.
   Mismo orden que la barra derecha de la PC: Gráfico | Seguimiento, Noticias, Alertas, Radar, Screener, Bots, Lens, IA |
   Cuenta, Tema, Ajustes. La sección abierta se marca con una burbuja de cristal que se desliza hasta ella.
   Tocar otra vez la sección abierta regresa al gráfico (como en la PC). */
(function () {
  const root = document.documentElement, DUR = 420, EASE = 'cubic-bezier(.3,1.18,.5,1)', reduce = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const $ = s => document.querySelector(s);
  /* Celular: la misma burbuja deslizante en su barra de abajo (mismos botones de siempre, solo cambia el estilo) */
  if (!root.classList.contains('vx-tab')) {
    const ready = () => {
      const nav = $('.bottom-nav'); if (!nav || nav.querySelector('.td-bub')) return;
      nav.classList.add('vx-dock'); const b = document.createElement('i'); b.className = 'td-bub'; b.setAttribute('aria-hidden', 'true'); nav.prepend(b);
      /* Acostado no hay encabezado: Alertas, tema y Ajustes salen en la barra (vx-land.css); parado siguen arriba, como siempre */
      { const sep = document.createElement('i'); sep.className = 'land-sep'; nav.append(sep);
        for (const [id, v, t] of [['topAlertsBtn', 'alertsView', 'Alertas'], ['themeBtn', '', 'Cambiar tema'], ['settingsBtn', 'settingsView', 'Ajustes']]) {
          const src = document.getElementById(id); if (!src) continue; const x = document.createElement('button'); x.type = 'button'; x.className = 'land-only' + (v ? '' : ' theme-sw'); if (v) x.dataset.view = v; x.setAttribute('aria-label', t);
          x.innerHTML = '<span>' + src.innerHTML + '</span>'; x.addEventListener('click', () => { if (v) CCT_switchView(v); else src.click(); }); nav.append(x); } }
      let curV = window.CCT_view ? CCT_view() : ((nav.querySelector('button.active') || {}).dataset || {}).view, fixT = 0;
      const shown = () => getComputedStyle(nav).display !== 'none' && nav.clientWidth > 0;
      const btnsOf = () => [...nav.querySelectorAll('button')].filter(x => getComputedStyle(x).display !== 'none');
      /* Ajuste fino al terminar: la burbuja toma el lugar y tamaño REAL del botón activo (por si algo cambió a mitad de la animación) */
      const settle = (n = 0) => {
        clearTimeout(fixT); if (!shown() || tall()) return; const act = btnsOf().find(x => x.dataset.view === curV); if (!act) return;
        const lb = act.querySelector('small'); if (lb && n < 12 && Math.abs(lb.getBoundingClientRect().width - Math.min(120, lb.scrollWidth)) > 1) { fixT = setTimeout(() => settle(n + 1), 120); return; } // el nombre aún se está abriendo: espera
        const nr = nav.getBoundingClientRect(), ar = act.getBoundingClientRect(), bl = parseFloat(getComputedStyle(nav).borderLeftWidth) || 0;
        const left = ar.left - nr.left - bl, w = ar.width, cur = b.getBoundingClientRect();
        if (Math.abs(cur.width - w) > 1 || Math.abs(cur.left - ar.left) > 1 || b.style.opacity !== '1') { b.style.opacity = '1'; b.style.width = w + 'px'; b.style.transform = `translateX(${left}px)`; }
      };
      /* Fluidez (ver glide): antes la burbuja animaba su ancho y el nombre su max-width. Eso recalcula el acomodo de toda la barra en cada cuadro y,
         como al mismo tiempo se dibuja la sección nueva, en el celular la animación se trababa. Ahora (técnica FLIP) se coloca todo en su
         lugar final al instante y se anima solo con transform/opacity, que corre en la tarjeta gráfica aunque la app esté ocupada. */
      /* Acostado la barra va de pie: la burbuja toma el lugar del botón abierto y solo se anima `transform` desde donde estaba */
      const SUBV = {customView: 'settingsView', notifView: 'settingsView', discordView: 'settingsView', devView: 'settingsView'}, tall = () => nav.clientHeight > nav.clientWidth;
      const markV = instant => {
        clearTimeout(fixT); const btns = btnsOf(), act = btns.find(x => x.dataset.view === (SUBV[curV] || curV)), was = b.style.opacity === '1' && b.style.height, y0 = was ? new DOMMatrix(getComputedStyle(b).transform).m42 : 0;
        b.getAnimations && b.getAnimations().forEach(a => a.cancel()); btns.forEach(x => x.classList.toggle('on', x === act)); if (!act) { b.style.opacity = '0'; return; }
        const y = act.offsetTop; b.style.width = ''; b.style.height = act.offsetHeight + 'px'; b.style.transform = `translateY(${y}px)`; b.style.opacity = '1';
        if (!instant && was && !reduce() && b.animate && Math.abs(y0 - y) > .5) b.animate([{transform: `translateY(${y0}px)`}, {transform: `translateY(${y}px)`}], {duration: DUR, easing: EASE});
      };
      const markP = (view, instant) => {
        if (view) curV = view;
        if (!shown()) return; // la barra está oculta (inicio, pantalla completa…): se coloca sola al volver a verse
        if (tall()) { markV(instant); return; } if (b.style.height) { b.style.height = ''; instant = true; } // se giró el celular: vuelve a ir acostada
        const btns = btnsOf(), act = btns.find(x => x.dataset.view === curV), prev = btns.find(x => x.classList.contains('on'));
        const anim = !instant && act && prev && prev !== act && b.style.opacity === '1' && typeof b.animate === 'function' && !reduce();
        glide(anim, b, btns, act, x => x.querySelector('small'), () => { btns.forEach(x => x.classList.toggle('on', x === act)); placeBub(nav, b, btns, act, x => x.querySelector('span'), x => x.querySelector('small'), true); });
        clearTimeout(fixT); fixT = setTimeout(settle, DUR + 100); // después de la animación se revisa que la burbuja quedó exacta
      };
      document.addEventListener('vx:view', e => markP(e.detail, false));
      addEventListener('resize', () => markP('', true));
      if (window.visualViewport) visualViewport.addEventListener('resize', () => markP('', true));
      /* Si la barra aparece después (estaba oculta) o cambia de tamaño, la burbuja se vuelve a colocar */
      if (window.ResizeObserver) { let lw = 0; new ResizeObserver(() => { const w = nav.clientWidth + '×' + nav.clientHeight; if (nav.clientWidth && w !== lw) { lw = w; markP('', true); } }).observe(nav); }
      /* Al iniciar sesión, cargar tu plan o cambiar el tema, aparecen/se ocultan botones (Screener, Lens, IA…) o cambian sus iconos:
         la burbuja se vuelve a colocar sobre el botón abierto. Solo reacciona si cambió QUÉ botones se ven (no a su propia animación). */
      let sig = ''; const sigOf = () => btnsOf().map(x => x.dataset.view + ':' + Math.round((x.querySelector('span') || x).offsetWidth)).join('|');
      let moT = 0; new MutationObserver(() => { cancelAnimationFrame(moT); moT = requestAnimationFrame(() => { if (!shown()) return; const s2 = sigOf(); if (s2 !== sig) { sig = s2; markP('', true); } }); })
        .observe(nav, {childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'hidden', 'style']});
      new MutationObserver(() => { cancelAnimationFrame(moT); moT = requestAnimationFrame(() => { if (!shown()) return; const s2 = sigOf(); if (s2 !== sig) { sig = s2; markP('', true); } }); })
        .observe(document.body, {attributes: true, attributeFilter: ['class', 'data-tier']}); // sesión y plan viven en <body>
      setTimeout(() => { sig = sigOf(); }, 0);
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => markP('', true)); // con la letra ya cargada el nombre mide lo correcto
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') markP('', true); });
      markP(curV, true);
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(ready, 0)); else setTimeout(ready, 0);
    return;
  }
  const svgOf = sel => { const e = $(sel); const sv = e && e.querySelector('svg, img'); return sv ? sv.outerHTML : ''; };
  const ITEMS = [
    {v: 'chartView', t: 'Gráfico', ic: () => svgOf('.bottom-nav [data-view="chartView"]')},
    'sep',
    {v: 'watchView', t: 'Seguimiento', ic: () => svgOf('.right-rail [data-side="watchView"]')},
    {v: 'newsView', t: 'Noticias', ic: () => svgOf('.right-rail [data-side="newsView"]')},
    {v: 'alertsView', t: 'Alertas', ic: () => svgOf('.right-rail [data-side="alertsView"]')},
    {v: 'mapView', t: 'Radar', ic: () => svgOf('.right-rail [data-side="mapView"]')},
    {v: 'screenerView', t: 'Screener', prem: 1, ic: () => svgOf('.right-rail [data-side="screenerView"]')},
    {v: 'botLabView', t: 'Bots', prem: 1, ic: () => svgOf('.right-rail [data-side="botLabView"]')},
    {v: 'lensView', t: 'Lens', prem: 1, ic: () => svgOf('.right-rail [data-side="lensView"]')},
    {v: 'aiView', t: 'IA', prem: 1, ic: () => svgOf('.right-rail [data-side="aiView"]')},
    {a: 'acct', t: 'Cuenta', ic: () => { const r = $('#rrAccount'); return r ? r.innerHTML : ''; }},
    {a: 'theme', t: 'Tema', ic: () => svgOf('#rrTheme')},
    {v: 'settingsView', t: 'Ajustes', ic: () => svgOf('.right-rail [data-side="settingsView"]')}
  ];
  const SUB = {customView: 'settingsView', notifView: 'settingsView', discordView: 'settingsView'}; // sub-pantallas: se marca su sección

  let dock, bub, cur = 'chartView';
  function build() {
    const nav = $('.bottom-nav'); if (!nav || $('#tabDock')) return;
    dock = document.createElement('nav'); dock.id = 'tabDock'; dock.setAttribute('aria-label', 'Secciones');
    dock.innerHTML = '<i class="td-bub" aria-hidden="true"></i>' + ITEMS.map(it => it === 'sep' ? '<span class="td-sep" aria-hidden="true"></span>'
      : `<button type="button" class="td-btn${it.a === 'acct' ? ' td-end' : ''}"${it.prem ? ' data-prem' : ''} ${it.v ? `data-v="${it.v}"` : `data-a="${it.a}"`} aria-label="${it.t}"><span class="td-ic">${it.ic()}</span></button>`).join('');
    nav.after(dock); bub = dock.querySelector('.td-bub');
    dock.addEventListener('click', e => {
      const b = e.target.closest('.td-btn'); if (!b) return;
      b.classList.remove('td-tap'); void b.offsetWidth; b.classList.add('td-tap');
      if (b.dataset.a === 'acct') { if (window.CCT_acct) CCT_acct(b); return; }
      if (b.dataset.a === 'theme') { const t = $('#rrTheme') || $('.theme-sw'); if (t) t.click(); setTimeout(syncIcons, 60); return; }
      const v = b.dataset.v, now = window.CCT_view ? CCT_view() : cur;
      if (window.CCT_switchView) CCT_switchView(v !== 'chartView' && (now === v || SUB[now] === v) ? 'chartView' : v);
    });
    syncIcons(); mark(window.CCT_view ? CCT_view() : 'chartView', true);
    const ac = $('#rrAccount'); if (ac) new MutationObserver(syncIcons).observe(ac, {childList: true, subtree: true});
    const th = $('#rrTheme'); if (th) new MutationObserver(syncIcons).observe(th, {childList: true, subtree: true, attributes: true});
    addEventListener('resize', () => mark(cur, true));
    /* Sin sesión iniciada no salen las secciones premium (Screener, Bots, Lens, IA); con sesión salen,
       y si tu plan no las incluye brillan al tocarlas (pro-glow.js) y se abren los planes (como en la PC y el celular) */
    let lastIn = null; const syncIn = () => { const on = document.body.classList.contains('signed-in'); if (on === lastIn) return; lastIn = on; dock.querySelectorAll('[data-prem]').forEach(b => { b.hidden = !on; }); mark(cur, true); };
    new MutationObserver(syncIn).observe(document.body, {attributes: true, attributeFilter: ['class']}); syncIn();
  }
  function syncIcons() {
    if (!dock) return;
    const a = dock.querySelector('[data-a="acct"] .td-ic'), r = $('#rrAccount'); if (a && r && a.innerHTML !== r.innerHTML) a.innerHTML = r.innerHTML;
    const t = dock.querySelector('[data-a="theme"] .td-ic'), ts = svgOf('#rrTheme'); if (t && ts && t.innerHTML !== ts) t.innerHTML = ts;
    const al = dock.querySelector('[data-a="acct"]'); if (al && r) al.setAttribute('aria-label', r.dataset.tip === 'Iniciar sesión' ? 'Entrar' : 'Cuenta');
  }
  /* La burbuja va a la sección abierta: se coloca en su lugar final y solo se anima `transform` desde donde estaba (si iba a medias, sigue desde ahí). */
  function mark(view, instant) {
    if (!dock) return; cur = view; const key = SUB[view] || view, btns = [...dock.querySelectorAll('.td-btn')], act = btns.find(b => (key === 'devView' ? b.dataset.a === 'acct' : b.dataset.v === key) && b.getClientRects().length) || null, y = act && act.offsetTop;
    const anim = !instant && act && bub.style.opacity === '1' && typeof bub.animate === 'function' && !reduce(), y0 = anim ? new DOMMatrix(getComputedStyle(bub).transform).m42 : 0;
    btns.forEach(b => { b.classList.toggle('on', b === act); if (b === act) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
    if (!act) { bub.style.opacity = '0'; return; }
    if (instant && bub.style.transform === `translateY(${y}px)`) return; bub.getAnimations && bub.getAnimations().forEach(a => a.cancel());
    bub.style.opacity = '1'; bub.style.transform = `translateY(${y}px)`; if (anim && Math.abs(y0 - y) > .5) bub.animate([{transform: `translateY(${y0}px)`}, {transform: `translateY(${y}px)`}], {duration: DUR, easing: EASE});
  }
  document.addEventListener('vx:view', e => mark(e.detail, false));
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(build, 0)); else setTimeout(build, 0);
  /* Celular: `set` deja todo en su lugar final al instante y aquí solo se anima transform/opacity desde donde estaba (si iba a medias, sigue desde ahí). */
  function glide(anim, bub, items, act, lbOf, set) {
    let first = null; const wide = [bub];
    if (anim) { first = new Map(items.map(x => [x, x.getBoundingClientRect().left])); wide.forEach(x => first.set(x, x.getBoundingClientRect())); [...wide, ...items, ...items.map(lbOf)].forEach(el => { if (el && el.getAnimations) el.getAnimations().forEach(an => an.cancel()); }); }
    set(); if (!anim) return;
    const o = {duration: DUR, easing: EASE}, mv = items.map(x => [x, first.get(x) - x.getBoundingClientRect().left]), wd = wide.map(x => [x, first.get(x), x.getBoundingClientRect()]); // primero se mide todo y luego se anima
    for (const [x, dx] of mv) if (Math.abs(dx) > .5) x.animate([{transform: `translateX(${dx}px)`}, {transform: 'translateX(0)'}], o);
    for (const [x, f, l] of wd) { const T = x.style.transform || 'translateX(0px)', x0 = (parseFloat(T.replace(/[^\d.-]+/, '')) || 0) + (f.left - l.left); if (l.width > 0 && f.width > 0) x.animate([{transform: `translateX(${x0}px) scaleX(${(f.width / l.width).toFixed(4)})`}, {transform: T + ' scaleX(1)'}], o); }
    const lb = lbOf(act); if (lb) lb.animate([{opacity: 0, transform: 'translateX(-6px)'}, {opacity: 1, transform: 'translateX(0)'}], {duration: 260, delay: 90, easing: 'ease-out', fill: 'backwards'});
  }
  /* Coloca la burbuja en el botón activo. El ancho final de cada botón se calcula antes de animar (icono + nombre solo en el activo),
     así la burbuja y el nombre crecen juntos, en el mismo tiempo, sin saltos. Los botones van centrados en la barra. */
  function placeBub(box, bub, btns, act, icOf, lbOf, instant) {
    if (!act) { bub.style.opacity = '0'; return; }
    const cs = getComputedStyle(box), padL = parseFloat(cs.paddingLeft) || 0, padR = parseFloat(cs.paddingRight) || 0, gap = parseFloat(cs.columnGap || cs.gap) || 0;
    const items = [...box.children].filter(el => el !== bub && !el.hidden && getComputedStyle(el).display !== 'none' && getComputedStyle(el).position !== 'absolute');
    const W = items.map(el => {
      if (btns.includes(el)) { const ic = icOf(el), lb = lbOf(el), bs = getComputedStyle(el); return (ic ? ic.offsetWidth : 20) + (parseFloat(bs.paddingLeft) || 0) + (parseFloat(bs.paddingRight) || 0) + (el === act && lb ? 6 + Math.min(120, lb.scrollWidth) : 0); }
      const m = getComputedStyle(el); return el.offsetWidth + (parseFloat(m.marginLeft) || 0) + (parseFloat(m.marginRight) || 0);
    });
    const total = W.reduce((a, b) => a + b, 0) + gap * Math.max(0, W.length - 1), inner = box.clientWidth - padL - padR;
    let x = padL + (cs.justifyContent === 'center' ? Math.max(0, (inner - total) / 2) : 0), left = 0, width = 0;
    items.forEach((el, i) => { if (el === act) { left = x; width = W[i]; } x += W[i] + gap; });
    bub.style.transition = instant ? 'none' : '';
    bub.style.opacity = '1'; bub.style.width = width + 'px'; bub.style.transform = `translateX(${left}px)`;
    if (instant) { void bub.offsetWidth; bub.style.transition = ''; }
  }
})();
