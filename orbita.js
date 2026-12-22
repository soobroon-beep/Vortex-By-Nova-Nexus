/* VORTEX · Tablero de «Nova Nexus · Órbita»
   Muestra la tabla del indicador como panel de cristal sobre el gráfico (en lugar de dibujarla encima de las velas).
   Se pliega a una píldora con la dirección; en el celular empieza plegado. Solo presenta lo que el indicador ya calculó. */
(function () {
  'use strict';
  const SID = 'cat:nova-orbita', KEY = 'vx_orbita_open';
  const mobile = () => !(window.matchMedia && matchMedia('(min-width: 900px)').matches);
  let el = null, last = null, open = null;
  const isOpen = () => { if (open === null) { let v = null; try { v = localStorage.getItem(KEY); } catch {} open = v === null ? !mobile() : v === '1'; } return open; };
  const mk = (tag, cls, txt, color) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt) e.textContent = txt; if (color) e.style.color = color; return e; };
  const remove = () => { if (el) el.remove(); el = null; last = null; };
  function toggle() { open = !isOpen(); try { localStorage.setItem(KEY, open ? '1' : '0'); } catch {} const r = last; last = null; if (r) paint(r); }
  function meter(txt, color) { // «●●●○○» → cinco barritas
    const m = mk('span', 'orb-m'); m.setAttribute('role', 'img'); m.setAttribute('aria-label', (txt.match(/●/g) || []).length + ' de 5');
    for (const ch of txt) { const i = mk('i'); if (ch === '●') i.style.background = color || 'currentColor'; m.appendChild(i); } return m;
  }
  function paint(res) {
    if (last === res && el) return; last = res;
    const rows = []; for (const c of res.tables[0].cells) (rows[c.r] = rows[c.r] || [])[c.c] = {t: String(c.text || ''), k: c.tci != null ? res.palette[c.tci] : ''};
    const h = rows[0] || [], g = i => h[i] || {t: '', k: ''};
    if (!el) { el = mk('div', 'orb-panel'); for (const ev of ['pointerdown', 'dblclick', 'contextmenu']) el.addEventListener(ev, e => e.stopPropagation()); el.addEventListener('wheel', e => e.stopPropagation(), {passive: true}); }
    const pos = String(res.tables[0].pos || ''); el.className = 'orb-panel' + (isOpen() ? ' open' : '') + (pos.includes('left') ? ' izq' : '') + (pos.includes('bottom') ? ' abajo' : '');
    const head = mk('button', 'orb-h'); head.type = 'button'; head.setAttribute('aria-expanded', String(isOpen())); head.title = isOpen() ? 'Plegar tablero' : 'Abrir tablero'; head.addEventListener('click', toggle);
    head.append(mk('b', '', g(0).t, g(0).k), mk('span', 'orb-n', g(2).t.replace('/100', ''), g(2).k), mk('span', 'orb-s', g(1).t, g(1).k));
    const ch = mk('span', 'orb-c'); ch.innerHTML = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>'; head.appendChild(ch);
    el.replaceChildren(head);
    if (isOpen()) { const b = mk('div', 'orb-b');
      rows.slice(1).forEach(r => { if (!r) return; const c = i => r[i] || {t: '', k: ''}, d = mk('div', 'orb-r'); d.append(mk('span', 'orb-k', c(0).t), mk('span', 'orb-v', c(1).t, c(1).k), /[●○]/.test(c(2).t) ? meter(c(2).t, c(2).k) : mk('span', 'orb-x', c(2).t)); b.appendChild(d); });
      el.appendChild(b); }
  }
  /* La llama el gráfico en cada dibujo. x: {p, r} del indicador visible (o nada); geo: márgenes del área de velas */
  function sync(x, geo) {
    const r = x && x.r; if (!r || !r.tables || !r.tables.length || !r.tables[0].cells.length) { if (el) remove(); return; }
    paint(r); const area = document.querySelector('#chartArea'); if (area && el.parentNode !== area) area.appendChild(el);
    const k = `${geo.right}|${geo.top}|${geo.bottom}`; if (el.dataset.g !== k) { el.dataset.g = k; el.style.setProperty('--orb-r', geo.right + 'px'); el.style.setProperty('--orb-t', geo.top + 'px'); el.style.setProperty('--orb-bt', geo.bottom + 'px'); }
  }
  const is = p => !!p && String(p.sid || '').startsWith(SID);
  window.CCTOrbita = {sync, is};
})();
