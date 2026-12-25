/* VORTEX · Lectura visual de los indicadores «Nova Nexus · Órbita», «Quásar» y «Atlas» (atlas.js)
   Órbita: un dial donde el arco es la fuerza de la dirección y el planeta recorre la edad del movimiento.
   Quásar: una cápsula con lo esencial y un botón para que la IA de VORTEX lo explique.
   Aquí solo se presenta lo que cada indicador ya calculó. */
(function () {
  'use strict';
  const KEY = {orb: 'vx_orbita_open', qs: 'vx_quasar_open', at: 'vx_atlas_open'}, SID = {orb: 'cat:nova-orbita', qs: 'cat:nova-quasar', at: 'cat:nova-atlas'}, CLS = {orb: 'orb-panel', qs: 'qs-panel', at: 'at-panel'}, NS = 'http://www.w3.org/2000/svg';
  const mobile = () => !(window.matchMedia && matchMedia('(min-width: 900px)').matches);
  let box = null, ctx = null, leg = false, unleg = null; const V = {orb: {}, qs: {}, at: {}};
  const kind = p => { const s = String((p && p.sid) || ''); return s.startsWith(SID.orb) ? 'orb' : s.startsWith(SID.qs) ? 'qs' : s.startsWith(SID.at) ? 'at' : ''; };
  const isOpen = k => { if (leg) return false; const v = V[k]; if (v.open === undefined) { let x = null; try { x = localStorage.getItem(KEY[k]); } catch {} v.open = x === null ? k !== 'orb' && !mobile() : x === '1'; } return v.open; };
  const mk = (tag, cls, txt, color) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt) e.textContent = txt; if (color) e.style.color = color; return e; };
  const sv = (tag, at) => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); return e; };
  function toggle(k) { if (leg) { V[k].open = true; try { localStorage.setItem(KEY[k], '1'); } catch {} if (unleg) unleg(); return; } V[k].open = !isOpen(k); try { localStorage.setItem(KEY[k], V[k].open ? '1' : '0'); } catch {} const r = V[k].last; V[k].last = null; if (r) paint(k, r); }
  const rowsOf = res => { const rows = []; for (const c of res.tables[0].cells) (rows[c.r] = rows[c.r] || [])[c.c] = {t: String(c.text || ''), k: c.tci != null ? res.palette[c.tci] : ''}; return rows; };
  const cell = (r, i) => (r && r[i]) || {t: '', k: ''};
  function meter(txt, color) { const m = mk('span', 'orb-m'); m.setAttribute('role', 'img'); m.setAttribute('aria-label', (txt.match(/●/g) || []).length + ' de 5'); for (const ch of txt) { const i = mk('i'); if (ch === '●') i.style.background = color || 'currentColor'; m.appendChild(i); } return m; }

  /* ── Órbita: dial ── */
  function paintOrb(el, res) {
    const rows = rowsOf(res), h = rows[0], dirT = cell(h, 0), n = parseInt(cell(h, 2).t, 10) || 0, age = rows.find(r => r && cell(r, 0).t === 'Edad'), m = /(\d+) de ~(\d+)/.exec(cell(age, 2).t), q = m ? Math.min(1.5, +m[1] / Math.max(1, +m[2])) / 1.5 : 0;
    const R = 46, L = 2 * Math.PI * R, a = q * 2 * Math.PI * .92 - Math.PI / 2, late = cell(age, 1).t === 'Ya va tarde';
    const b = mk('button', 'orb-dial'); b.type = 'button'; b.setAttribute('aria-expanded', String(isOpen('orb'))); b.setAttribute('aria-label', `Órbita: ${dirT.t} ${n} de 100. Movimiento ${cell(age, 1).t}, ${cell(age, 2).t}`); b.addEventListener('click', () => toggle('orb'));
    const s = sv('svg', {viewBox: '0 0 132 132', 'aria-hidden': 'true'}); s.style.color = dirT.k || 'currentColor';
    s.append(sv('circle', {cx: 66, cy: 66, r: 60, class: 'o-path'}), sv('circle', {cx: 66, cy: 66, r: R, class: 'o-track'}), sv('circle', {cx: 66, cy: 66, r: R, class: 'o-arc', 'stroke-dasharray': `${L * n / 100} ${L}`, transform: 'rotate(-90 66 66)'}));
    const p = sv('circle', {cx: 66 + 60 * Math.cos(a), cy: 66 + 60 * Math.sin(a), r: 4.6, class: 'o-planet'}); if (late) p.style.fill = '#d9a441'; s.appendChild(p);
    const c = mk('span', 'orb-mid'); c.append(mk('b', '', dirT.t, dirT.k), mk('span', '', String(n)), mk('small', '', cell(age, 1).t, late ? '#d9a441' : '')); b.append(s, c); el.appendChild(b);
    if (!isOpen('orb')) return;
    const l = mk('div', 'orb-b'); rows.slice(1).forEach(r => { if (!r) return; const d = mk('div', 'orb-r'), x = cell(r, 2); d.append(mk('span', 'orb-k', cell(r, 0).t), mk('span', 'orb-v', cell(r, 1).t, cell(r, 1).k), /[●○]/.test(x.t) ? meter(x.t, x.k) : mk('span', 'orb-x', x.t)); l.appendChild(d); }); el.appendChild(l);
  }

  /* ── Quásar: cápsula ── */
  const symNow = () => { const e = document.querySelector('#chartSymHead'); return e ? e.innerText.split('\n')[0].trim() : ''; };
  const SYS = 'Eres la lectura del indicador Quásar de VORTEX. Explica en español sencillo, en 2 o 3 frases cortas (máximo 55 palabras), qué está viendo y qué lo cambiaría. Usa solo los datos que recibes: no inventes niveles, noticias ni probabilidades. No des órdenes de compra o venta ni prometas ganancias. Sin listas, sin markdown y sin emojis.';
  async function explain(res) {
    const v = V.qs; if (v.busy) return; const L = window.CCTLLM; const rows = rowsOf(res), c = i => cell(rows[i], 1).t, sig = cell(rows[0], 0).t + '|' + symNow(); if (!L) { v.ai = {sig, t: 'La IA no está disponible en este momento.'}; repaint('qs'); return; }
    v.busy = true; repaint('qs');
    const txt = `Activo: ${symNow()}. Estado: ${cell(rows[0], 0).t} (${c(0)}). ${cell(rows[1], 0).t}: ${c(1)} ${cell(rows[1], 2).t}. Movimiento esperado en 24 velas: ${c(2)}, ${cell(rows[2], 2).t} con 80 % de cobertura. Contexto: ${c(3)}. ${cell(rows[3], 2).t}.`;
    let out = ''; try { const r = await L.chat([{role: 'system', content: SYS}, {role: 'user', content: txt}], {purpose: 'chat', temperature: .3, maxTokens: 220}); out = String((r && r.text) || '').replace(/[*#`]/g, '').trim().slice(0, 480); } catch {}
    v.busy = false; v.ai = {sig, t: out || 'La IA no respondió. Inténtalo de nuevo en un momento.'}; repaint('qs');
  }
  function repaint(k) { const r = V[k].last; V[k].last = null; if (r && V[k].el) paint(k, r); }
  function paintQs(el, res) {
    const rows = rowsOf(res), h = rows[0], st = cell(h, 0), open = isOpen('qs');
    const b = mk('button', 'qs-h'); b.type = 'button'; b.setAttribute('aria-expanded', String(open)); b.title = open ? 'Plegar' : 'Ver lectura'; b.addEventListener('click', () => toggle('qs')); b.style.setProperty('--qs', st.k || '#8a94a6');
    b.append(mk('i', 'qs-core'), mk('b', '', st.t, st.k), mk('span', 'qs-p', cell(h, 1).t, cell(h, 1).k));
    const tri = mk('span', 'qs-t'); [...cell(h, 2).t].forEach((ch, i) => { const x = mk('i', ch === '▲' ? 'u' : ch === '▼' ? 'd' : ''); x.title = ['Esta moneda', 'Temporalidad mayor', 'Bitcoin'][i] + ': ' + (ch === '▲' ? 'alcista' : ch === '▼' ? 'bajista' : 'neutral'); tri.appendChild(x); }); b.appendChild(tri); el.appendChild(b);
    if (!open) return; const d = mk('div', 'qs-b');
    for (const r of rows.slice(1, 3)) { const x = mk('div', 'qs-r'); x.append(mk('span', '', cell(r, 0).t), mk('b', '', cell(r, 1).t, cell(r, 1).k), mk('em', '', cell(r, 2).t)); d.appendChild(x); }
    const v = V.qs, sig = st.t + '|' + symNow(); if (v.ai && v.ai.sig === sig && !v.busy) d.appendChild(mk('p', 'qs-ai', v.ai.t));
    const a = mk('button', 'qs-ask', v.busy ? 'Leyendo…' : v.ai && v.ai.sig === sig ? 'Leer otra vez' : 'Explicar con IA'); a.type = 'button'; a.disabled = !!v.busy; a.addEventListener('click', () => explain(v.last)); d.appendChild(a); el.appendChild(d);
  }
  function paint(k, res) {
    const v = V[k]; if (v.last === res && v.el) return; v.last = res;
    if (!v.el) { v.el = mk('div'); for (const ev of ['pointerdown', 'dblclick', 'contextmenu']) v.el.addEventListener(ev, e => e.stopPropagation()); v.el.addEventListener('wheel', e => e.stopPropagation(), {passive: true}); }
    if (k === 'at') { v.el.className = CLS.at + (isOpen(k) ? ' open' : ''); if (window.CCTAtlas) CCTAtlas.paint(v.el, res, isOpen(k), () => toggle(k), v.sid); return; }
    const foc = v.el.contains(document.activeElement); v.el.className = CLS[k] + (isOpen(k) ? ' open' : ''); v.el.replaceChildren(); (k === 'orb' ? paintOrb : paintQs)(v.el, res); if (foc) { const f = v.el.querySelector('button'); if (f) f.focus({preventScroll: true}); }
  }
  /* La llama el gráfico en cada dibujo: list = indicadores visibles [{p, r}], geo = márgenes del área de velas */
  function sync(list, geo) {
    let any = false, pos = ''; ctx = geo.ctx || null; unleg = geo.unleg || null; if (leg !== !!geo.leg) { leg = !!geo.leg; for (const k in V) V[k].last = null; } // con la lista de indicadores abierta, las tarjetas se pliegan y se hacen a un lado
    for (const k of ['at', 'qs', 'orb']) { const x = list.find(q => kind(q.p) === k), r = x && x.r, ok = r && r.tables && r.tables.length && r.tables[0].cells.length;
      if (!ok) { if (V[k].el) { V[k].el.remove(); V[k].el = null; V[k].last = null; if (k === 'at' && window.CCTAtlas) CCTAtlas.drop(); } continue; }
      any = true; V[k].sid = x.p.sid; if (k === 'at' && window.CCTAtlas) { CCTAtlas.cfg(x.p.inputs); const q = JSON.stringify(x.p.inputs || {}); if (V.at.cf !== q) { V.at.cf = q; V.at.last = null; } } paint(k, r); if (k === 'orb' || !pos) pos = String(r.tables[0].pos || ''); }
    if (!any) { if (box) { box.remove(); box = null; } return; }
    if (!box) box = mk('div', 'vxi'); const area = document.querySelector('#chartArea'); if (area && box.parentNode !== area) area.appendChild(box);
    for (const k of ['orb', 'qs', 'at']) if (V[k].el && V[k].el.parentNode !== box) box.prepend(V[k].el);
    const key = `${geo.right}|${geo.top}|${geo.bottom}|${pos}|${leg}`; if (box.dataset.g !== key) { box.dataset.g = key; box.className = 'vxi' + (pos.includes('left') ? ' izq' : '') + (pos.includes('bottom') ? ' abajo' : '') + (leg ? ' leg' : ''); box.style.setProperty('--orb-r', geo.right + 'px'); box.style.setProperty('--orb-t', geo.top + 'px'); box.style.setProperty('--orb-bt', geo.bottom + 'px'); }
  }
  window.CCTOrbita = {sync, ctx: () => ctx, back: (g, x, o) => { if (kind(x.p) === 'at' && window.CCTAtlas && CCTAtlas.back && x.r.tables && x.r.tables.length) try { CCTAtlas.back(g, x.r, Object.assign({cfg: x.p.inputs}, o)); } catch (e) { console.warn('Atlas', e); } }, draw: (g, x, o) => { if (kind(x.p) === 'at' && window.CCTAtlas && x.r.tables && x.r.tables.length) try { CCTAtlas.draw(g, x.r, Object.assign({cfg: x.p.inputs}, o)); } catch (e) { console.warn('Atlas', e); } }, is: p => !!kind(p),
    fit: (l, min, max) => { for (const x of l) if (kind(x.p) === 'at' && window.CCTAtlas && x.r.tables && x.r.tables.length) try { [min, max] = CCTAtlas.fit(x.r, min, max); } catch {} return [min, max]; },
    ahead: (p, r, w) => kind(p) === 'at' && window.CCTAtlas && r.tables && r.tables.length ? CCTAtlas.ahead(r, w) : null};
})();
