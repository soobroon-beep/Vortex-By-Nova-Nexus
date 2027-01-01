/* VORTEX · Ecos: busca en la historia del activo los momentos con la misma forma que el tramo elegido, los pone encima del gráfico y te lleva a cada uno.
   El cálculo vive en eco-core.js (proceso aparte); aquí están la capa del gráfico (#ecoLayer), la barra de abajo y el viaje a cada fecha. app.js solo lo conecta.
   Plan Plus en adelante (FEATURES.eco en plans.js). EN PRUEBA: solo existe en dev y en local (CCTEco.on); en la página oficial no hay botón ni descarga nada.
   No es una señal: medido con velas reales, la mayoría de los ecos acierta la dirección 51–54 % de las veces. Lo que sí describe bien es cuánto se movió (la franja).
   Ningún texto debe prometer lo contrario (tests/reales/ecos-historia.js). */
(function (root) {
  'use strict';
  const doc = root.document, DAY = 864e5, LS = 'vx_eco', on = /^(dev\.|localhost$|127\.0\.0\.1$)/.test(location.hostname) && !/[?&]pane=/.test(location.search);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), fin = Number.isFinite, now = () => performance.now(), ease = k => 1 - Math.pow(1 - clamp(k, 0, 1), 3);
  const RED = !!(root.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches), CAPN = 90000;
  const sv = (p, s) => `<svg class="ic" viewBox="0 0 24 24" width="${s || 16}" height="${s || 16}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
  const IC = {eco: '<path d="M4 9v6M8 6v12M12 9.500v5"/><path d="M15.500 8.500a5 5 0 0 1 0 7M18.500 5.500a9.200 9.200 0 0 1 0 13"/>', x: '<path d="M6 6l12 12M18 6 6 18"/>', set: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>', go: '<path d="M5 12h13M13 6l6 6-6 6"/>', back: '<path d="M19 12H6M11 6l-6 6 6 6"/>', l: '<path d="m14 6-6 6 6 6"/>', r: '<path d="m10 6 6 6-6 6"/>', auto: '<path d="M4 12a8 8 0 0 1 14-5l2 2M20 12a8 8 0 0 1-14 5l-2-2"/><path d="M20 4v5h-5M4 20v-5h5"/>', here: '<path d="M4 8V4h4M20 8V4h-4M4 16v4h4M20 16v4h-4"/>'};
  let H = null, bar = null, LC = null, raf = 0, W = null, wid = 0, wkey = '', D = null, R = null, job = 0; const pend = new Map();
  const U = {open: false, sel: -1, trip: false, tA: 0, tB: 0, mine: false, prog: null, err: '', busy: false, opts: false, view: null, at: 0, drag: '', far: false}, P = Object.assign({days: 730, same: false, zone: false}, (() => { try { return JSON.parse(localStorage.getItem(LS) || '{}') || {}; } catch { return {}; } })());
  const keep = () => { try { localStorage.setItem(LS, JSON.stringify(P)); } catch {} };
  const MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'], day = t => { const d = new Date(t); return `${d.getDate()} ${MES[d.getMonth()]} ${d.getFullYear()}`; };
  const pct = v => `${v >= 0 ? '+' : '−'}${Math.abs(v * 100).toFixed(Math.abs(v) < .1 ? 1 : 0)} %`, plain = v => pct(v).replace('+', ''), many = n => n.toLocaleString('es-MX'), span = ms => { const h = Math.round(ms / 36e5), d = Math.round(ms / DAY); return ms < 36e5 ? Math.round(ms / 6e4) + ' min' : h < 48 ? h + ' h' : d < 60 ? d + ' días' : Math.round(d / 30.4) + ' meses'; };

  /* ═════ Velas y proceso aparte ═════ */
  function worker() { if (W) return W; W = new Worker('eco-core.js'); W.onmessage = e => { const m = e.data, p = pend.get(m.id); if (!p) return; pend.delete(m.id); m.ok ? p.res(m.res) : p.rej(new Error(m.error)); }; W.onerror = () => { for (const p of pend.values()) p.rej(new Error('El cálculo se detuvo')); stop(); }; return W; }
  function stop() { if (W) W.terminate(); W = null; wkey = ''; for (const p of pend.values()) p.rej(new Error('cancelado')); pend.clear(); }
  const call = (m, tr) => new Promise((res, rej) => { const id = ++wid; pend.set(id, {res, rej}); worker().postMessage(Object.assign({id}, m), tr || []); });
  async function send() { if (wkey === D.key && W) return; const n = D.C.length, f = new Float64Array(n * 5); D.C.forEach((c, i) => { const k = i * 5; f[k] = c.t; f[k + 1] = c.o; f[k + 2] = c.h; f[k + 3] = c.l; f[k + 4] = c.c; }); worker(); wkey = D.key; await call({op: 'set', key: D.key, buf: f}, [f.buffer]); }
  const idx = t => { const C = D.C; let a = 0, b = C.length - 1; while (a < b) { const m = (a + b + 1) >> 1; if (C[m].t <= t) a = m; else b = m - 1; } return a; };
  async function candles(tick) { // historia del MISMO exchange que está en el gráfico: así el viaje a cada fecha enseña justo las velas comparadas
    const c = H.ctx(), iv = c.iv, days = Math.min(P.days || 3650, Math.floor(CAPN * iv / DAY)), from = Date.now() - days * DAY, src = {binance: 'binance', bingxf: 'bingx'}[c.src], B = root.CCTBotData; let C = null;
    if (src && B && B.IV[c.tf]) { try { C = (await B.get(src, c.sym.replace(/[-_/]/g, '').replace(/USD$/, 'USDT'), c.tf, days, tick)).C; } catch {} }
    if (!C) { C = H.closed(); for (let k = 0; k < 60 && C.length && C[0].t > from && tick() !== false; k++) { let q = []; try { q = await H.before(C[0].t); } catch { break; } q = q.filter(x => x.t < C[0].t); if (!q.length) break; C = q.concat(C); tick(clamp((Date.now() - C[0].t) / (days * DAY), 0, 1)); } C = C.filter(x => x.t >= from); }
    return {C, days};
  }

  /* ═════ Buscar ═════ */
  async function search() {
    if (!U.open) return; const id = ++job, c = H.ctx(), key = [c.key, c.tf, c.src, P.days].join('|'), dead = () => id !== job || !U.open; U.err = ''; U.busy = true; R = null; U.sel = -1; U.trip = false; paint();
    try {
      if (!D || D.key !== key) { U.prog = 0; paint(); const q = await candles(f => { if (dead()) return false; if (f != null && f - (U.prog || 0) > .02) { U.prog = f; const el = bar && bar.querySelector('.vxe-load i'); if (el) el.style.transform = `scaleX(${f})`; } }); if (dead()) return; D = {key, C: q.C, days: q.days, iv: c.iv}; U.prog = null; paint(); }
      if (D.C.length < 220) throw new Error('Esta moneda tiene muy poca historia en esta temporalidad. Prueba con una menor.');
      await send(); if (dead()) return; let a, b; if (!U.mine) { const A = await call({op: 'auto', key, end: U.end ? idx(U.end) : D.C.length - 1}); if (dead()) return; if (!A) throw new Error('No hay velas suficientes en esta zona.'); a = A.a; b = A.b; U.tA = D.C[a].t; U.tB = D.C[b].t; } else { a = idx(U.tA); b = idx(U.tB); }
      const r = await call({op: 'run', key, a, b, o: {same: P.same, zone: P.zone}}); if (dead()) return; if (!r) throw new Error('Este tramo no se puede comparar. Mueve sus bordes.');
      R = r; U.busy = false; U.sel = -1; U.at = now(); paint(); camera(); redraw();
    } catch (e) { if (dead()) return; U.busy = false; U.prog = null; U.err = /^(No|Est)/.test(e.message) ? e.message : 'No se pudo cargar la historia. Intenta de nuevo.'; paint(); redraw(); }
  }

  /* ═════ Cámara y viaje ═════ */
  const NC = () => H.candles(), at = t => H.idx(t);
  function camera() { if (!R || U.drag) return; const n = NC().length, L = R.len, e = at(U.tB); if (U.trip && R.list[U.sel]) { const m = R.list[U.sel], len = m.b - m.a + 1, z = at(D.C[m.b].t) + m.Hs * 1.35; H.view((len + m.Hs) * 1.75, n - z); } else H.view(Math.max((L + R.H) * 1.55, 50), n - (e + 1 + R.H * 1.16)); }
  function trip(i) { const m = R && R.list[i]; if (!m) return; U.sel = i; const need = D.C[Math.max(0, m.a - 420)].t, first = NC()[0].t; if (first > need) { const cut = []; for (let k = idx(need); k < D.C.length && D.C[k].t < first; k++) cut.push(D.C[k]); H.older(cut); } U.trip = true; U.at = now(); paint(); camera(); redraw(); }
  function home() { U.trip = false; U.at = now(); paint(); camera(); redraw(); }
  const pick = i => { U.sel = i; if (U.trip) { if (i < 0) return home(); return trip(i); } U.at = now(); cards(); redraw(); camera(); };

  function open() { if (!on || !H) return; if (U.open) return close(); if (!H.allowed()) return H.ask(); if (H.replay()) return H.toast('Sal de la repetición para buscar ecos'); if (!NC().length) return; U.open = true; U.view = H.save(); U.mine = false; U.end = 0; H.button(true); build(); search(); }
  function close() { if (!U.open) return; U.open = false; job++; stop(); D = null; R = null; U.busy = false; U.prog = null; U.trip = false; H.button(false); const b = bar; bar = null; lift(); if (b) { b.classList.add('out'); b.inert = true; setTimeout(() => b.remove(), RED ? 0 : 230); } layer(null); hands(null); H.restore(U.view); }
  function changed(done) { if (!U.open) return; job++; R = null; U.trip = false; U.mine = false; U.end = 0; layer(null); hands(null); if (done) search(); else { D = null; U.busy = true; paint(); } }

  /* ═════ Barra de abajo ═════ */
  const btn = (k, t, ic, cls) => `<button type="button" data-eco="${k}" class="${cls || ''}" title="${t}" aria-label="${t}">${sv(ic, 16)}</button>`;
  const YRS = [[365, '1 año'], [730, '2 años'], [1825, '5 años'], [3650, 'Todo']];
  function build() { bar = doc.createElement('div'); bar.id = 'ecoBar'; bar.className = 'vxe-bar'; bar.setAttribute('role', 'group'); bar.setAttribute('aria-label', 'Ecos'); for (const ev of ['pointerdown', 'dblclick', 'wheel', 'contextmenu', 'touchstart', 'touchmove']) bar.addEventListener(ev, e => e.stopPropagation(), {passive: true}); bar.addEventListener('click', click); H.area().appendChild(bar); size(); if (root.ResizeObserver && !build.ro) (build.ro = new ResizeObserver(size)).observe(H.area()); paint(); }
  const size = () => { if (!bar) return; const w = H.area().clientWidth; bar.classList.toggle('vxe-n', w <= 960); bar.classList.toggle('vxe-m', w <= 640); lift(); };
  function lift() { const t = doc.querySelector('.pill-bar .chart-toolbar'), v = doc.body.style; if (!bar || !t) { v.removeProperty('--eco-up'); doc.body.classList.remove('eco-tight'); return; } const a = t.getBoundingClientRect(), b = bar.getBoundingClientRect(), y = parseFloat(v.getPropertyValue('--eco-up')) || 0, o = a.left < b.right && a.right > b.left ? Math.max(0, a.bottom - y - (H.area().getBoundingClientRect().bottom - bar.offsetHeight - (parseFloat(getComputedStyle(bar).bottom) || 26)) + 8) : 0; v.setProperty('--eco-up', -Math.round(o) + 'px'); doc.body.classList.toggle('eco-tight', o > 0 && a.top - y - o < H.area().getBoundingClientRect().top + 42); } // la cápsula del celular sube para no quedar encima de la barra
  const said = () => { const m = R && R.list[U.sel]; if (!m) return verdict(); const e = m.b, S = D.C; let hi = 0, lo = Infinity; for (let j = e + 1; j <= e + m.Hs; j++) { hi = Math.max(hi, S[j].h); lo = Math.min(lo, S[j].l); } return [day(S[e].t), `Parecido ${Math.round(m.sim * 100)} %. En ${span(m.Hs * D.iv)} llegó a ${pct(hi / S[e].c - 1)} y a ${pct(lo / S[e].c - 1)}, y terminó en ${pct(m.real)}.${m.brk ? m.brk === 'no' ? ' No salió del rango.' : ` Salió del rango por ${m.brk === 'up' ? 'arriba' : 'abajo'}.` : ''}`]; };
  function say() { const el = bar && bar.querySelector('.vxe-say'); if (!el || !R) return; const [h, t] = said(); el.querySelector('b').textContent = h; el.querySelector('p').textContent = t; const f = el.querySelector('small'), g = el.querySelector('.vxe-go'); if (f) f.hidden = U.sel >= 0; if (g) g.hidden = U.sel < 0; el.classList.toggle('sel', U.sel >= 0); size(); }
  function verdict() {
    const s = R.sum, b = H.ctx().base, n = s.n; if (!n) return ['Ningún momento con esta forma', `No aparece otra vez en ${many(D.C.length)} velas. Prueba con más historia, sin filtros o con un tramo distinto.`];
    const T = span(R.H * D.iv), mv = `Tras ${T}, la mitad de las veces terminó entre ${pct(Math.exp(s.q1[R.H]) - 1)} y ${pct(Math.exp(s.q3[R.H]) - 1)}.`, k = s.brk && s.brk.up + s.brk.dn ? ` Salió del rango por arriba ${s.brk.up}, por abajo ${s.brk.dn}${s.brk.no ? ` y siguió dentro ${s.brk.no}` : ''}.` : '';
    if (s.read === 'few') return [n === 1 ? 'Solo 1 momento parecido' : `Solo ${n} momentos parecidos`, `Son pocos para sacar una conclusión. ${mv}${k}`];
    const h = s.up * 2 >= n ? `Subió ${s.up} de ${n} veces` : `Bajó ${s.dn} de ${n} veces`, nb = Math.round((s.up * 2 >= n ? s.base : 1 - s.base) * 100);
    return [h, `${s.read === 'even' ? 'Sin ventaja clara' : 'Más de lo habitual'}: lo normal en ${b} es ${nb} %.${s.read === 'even' ? '' : ' En las pruebas, esa diferencia no anticipó la dirección.'} ${mv}${k}`];
  }
  function spark(m) { // el patrón en gris y lo que pasó después en color
    const w = 104, h = 40, a = m.a, e = m.b, z = e + m.Hs, N = 44, v = []; for (let i = 0; i < N; i++) { const j = Math.round(a + (z - a) * i / (N - 1)); v.push([j, Math.log(D.C[j].c)]); } const y = v.map(q => q[1]), lo = Math.min(...y), hi = Math.max(...y), X = j => (3 + (j - a) / (z - a) * (w - 6)).toFixed(1), Y = q => (h - 4 - (q - lo) / (hi - lo || 1) * (h - 8)).toFixed(1), A = v.filter(q => q[0] <= e), B = [[e, Math.log(D.C[e].c)], ...v.filter(q => q[0] > e)], pt = L => L.map(q => X(q[0]) + ',' + Y(q[1])).join(' ');
    return `<svg viewBox="0 0 ${w} ${h}" aria-hidden="true"><line x1="${X(e)}" x2="${X(e)}" y1="2" y2="${h - 2}"/><polyline class="a" points="${pt(A)} ${X(e)},${Y(Math.log(D.C[e].c))}"/><polyline class="b" points="${pt(B)}"/></svg>`;
  }
  function fan() { const s = R.sum, w = 104, h = 40, n = R.H, all = [...s.q1, ...s.q3], lo = Math.min(...all), hi = Math.max(...all), X = k => (3 + k / n * (w - 6)).toFixed(1), Y = v => (h - 4 - (v - lo) / (hi - lo || 1) * (h - 8)).toFixed(1), g = a => Array.from(a, (v, k) => X(k) + ',' + Y(v)); return `<svg viewBox="0 0 ${w} ${h}" aria-hidden="true"><polygon class="f" points="${g(s.q1).join(' ')} ${g(s.q3).reverse().join(' ')}"/><polyline class="m" points="${g(s.mid).join(' ')}"/></svg>`; }
  function cards() {
    const el = bar && bar.querySelector('.vxe-cards'); if (!el || !R) return; if (el._r !== R) { el._r = R; el.innerHTML = R.list.length ? `<button type="button" class="vxe-card all" data-i="-1"><span><b>Todos juntos</b></span>${fan()}<span><small>${R.list.length} ecos</small><em>${pct(R.sum.med)}</em></span></button>` + R.list.map((m, i) => `<button type="button" class="vxe-card ${m.real > 0 ? 'up' : 'dn'}" data-i="${i}" title="Parecido ${Math.round(m.sim * 100)} %"><span><b>${day(D.C[m.b].t)}</b></span>${spark(m)}<span><small>${Math.round(m.sim * 100)} %</small><em>${pct(m.real)}</em></span></button>`).join('') : ''; el.scrollLeft = 0; }
    for (const b of el.children) { const o = +b.dataset.i === U.sel; b.classList.toggle('on', o); b.setAttribute('aria-pressed', String(o)); if (o && b.scrollIntoView) { const x = b.offsetLeft - el.clientWidth / 2 + b.offsetWidth / 2; el.scrollTo({left: x, behavior: RED ? 'auto' : 'smooth'}); } }
    say();
  }
  function paint() {
    if (!bar) return; const m = R && U.trip && R.list[U.sel], kind = m ? 'trip' : 'main'; if (bar.dataset.kind !== kind) { bar.dataset.kind = kind; if (!RED) { bar.classList.remove('sw'); void bar.offsetWidth; bar.classList.add('sw'); } }
    if (m) { const up = m.real > 0; bar.innerHTML = `<div class="vxe-trip"><button type="button" class="vxe-back" data-eco="home">${sv(IC.back, 16)}<span>Hoy</span></button><span class="vxe-tx"><b>${day(D.C[m.b].t)}</b><small><i>Parecido ${Math.round(m.sim * 100)} % · </i>${span(m.Hs * D.iv)} después: <em class="${up ? 'up' : 'dn'}">${pct(m.real)}</em></small></span><span class="vxe-nav">${btn('prev', 'Eco anterior', IC.l)}<i>${U.sel + 1}/${R.list.length}</i>${btn('next', 'Eco siguiente', IC.r)}${btn('close', 'Cerrar Ecos', IC.x)}</span></div>`; return; }
    const [h, t] = R ? verdict() : U.err ? ['No se pudo comparar', U.err] : ['Buscando momentos parecidos', U.prog != null ? 'Bajando la historia de este activo. Solo tarda la primera vez.' : 'Comparando la forma de las velas.'];
    const opts = `<div class="vxe-opts"><span class="vxe-seg" role="group" aria-label="Historia">${YRS.map(([d, l]) => `<button type="button" data-days="${d}" aria-pressed="${P.days === d}">${l}</button>`).join('')}</span><button type="button" class="vxe-tg" data-eco="same" aria-pressed="${P.same}" title="Solo momentos del mismo lado de la nube de 100">Misma tendencia</button><button type="button" class="vxe-tg" data-eco="zone" aria-pressed="${P.zone}" title="Solo cuando el precio estaba a menos de 10 % del actual">Misma zona de precio</button></div>`;
    bar.classList.toggle('opts', U.opts); bar.innerHTML = `<div class="vxe-top"><span class="vxe-ti">${sv(IC.eco, 17)}<b>Ecos</b><small>${R ? `${R.title} · ${R.len} velas` : ''}</small></span>${opts}<span class="vxe-nav">${btn('set', 'Historia y filtros', IC.set, 'vxe-set')}${U.mine || U.end ? btn('auto', 'Volver al tramo actual', IC.auto) : ''}${btn('close', 'Cerrar Ecos', IC.x)}</span></div>
      <div class="vxe-body"><div class="vxe-say${U.busy ? ' busy' : ''}" aria-live="polite"><b>${h}</b><p>${t}</p>${U.busy ? `<span class="vxe-load${U.prog == null ? ' ind' : ''}"><i style="transform:scaleX(${U.prog || 0})"></i></span>` : R ? `<small>Desde ${day(D.C[0].t)} · ${many(D.C.length)} velas. Es historia, no una señal.</small><button type="button" class="vxe-go" data-eco="go" hidden><span>Ir a esa fecha</span>${sv(IC.go, 15)}</button>` : ''}</div><div class="vxe-cards"></div></div><button type="button" class="vxe-here" data-eco="here" ${U.far ? '' : 'hidden'}>${sv(IC.here, 15)}<span>Buscar ecos de esta zona</span></button>`;
    cards(); size();
  }
  function click(e) {
    const q = e.target.closest('button'); if (!q) return; if (q.dataset.days) { P.days = +q.dataset.days; keep(); search(); return; } if (q.dataset.i != null) { const i = +q.dataset.i; return pick(i === U.sel && i >= 0 ? -1 : i); }
    const k = q.dataset.eco, n = R ? R.list.length : 0; if (k === 'close') close(); else if (k === 'home') home(); else if (k === 'go') trip(U.sel); else if (k === 'prev') trip((U.sel + n - 1) % n); else if (k === 'next') trip((U.sel + 1) % n); else if (k === 'set') { U.opts = !U.opts; bar.classList.toggle('opts', U.opts); size(); q.setAttribute('aria-expanded', String(U.opts)); redraw(); }
    else if (k === 'same' || k === 'zone') { P[k] = !P[k]; keep(); search(); } else if (k === 'auto') { U.mine = false; U.end = 0; search(); } else if (k === 'here') { const g = H.geo(), C = NC(), i = clamp(Math.floor(g.start + g.count * .72), 60, C.length - 2); U.mine = false; U.end = C[i].t; U.far = false; search(); }
  }
  doc.addEventListener('keydown', e => { if (!U.open || e.key !== 'Escape' || /input|textarea|select/i.test(e.target.tagName || '') || doc.querySelector('.cfg-overlay,#sheetBackdrop.open')) return; if (U.trip) home(); else close(); });

  /* ═════ Sobre el gráfico ═════ */
  function layer(C) { let el = doc.getElementById('ecoLayer'), base = doc.getElementById('priceCanvas'); if (!C) { if (el) el.remove(); LC = null; return null; } if (!base) return null; if (!el) { el = doc.createElement('canvas'); el.id = 'ecoLayer'; el.setAttribute('aria-hidden', 'true'); base.after(el); } if (el.width !== base.width || el.height !== base.height) { el.width = base.width; el.height = base.height; } const g = el.getContext('2d'), k = base.width / C.w; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, el.width, el.height); g.setTransform(k, 0, 0, k, 0, 0); return g; }
  function redraw() { if (!U.open) return; if (!LC) return H.render(); if (!raf) raf = requestAnimationFrame(() => { raf = 0; if (LC && U.open) scene(LC); }); }
  function draw(C) { if (!U.open) return; LC = C; if (raf) { cancelAnimationFrame(raf); raf = 0; } scene(C); }
  const rr = (g, x, y, w, h, r) => { g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h); };
  function tag(g, C, x, y, t, col, ink, al) { g.font = '650 11px system-ui'; const w = g.measureText(t).width + 14; x = clamp(al === 'r' ? x - w : al === 'c' ? x - w / 2 : x, C.left + 2, C.right - w - 2); y = clamp(y, C.top + 2, C.top + C.h - 22); rr(g, x, y, w, 20, 7); g.fillStyle = col; g.fill(); g.fillStyle = ink; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(t, x + 7, y + 10.5); g.textBaseline = 'alphabetic'; return w; }
  const SHORT = {up: 'Expansión', dn: 'Expansión', rg: 'Rango'};
  function zone(g, C, x0, x1, legs, xi, soft) { // el tramo: velo muy tenue, una línea fina arriba y el nombre de cada parte
    const ink = C.light ? '20,26,40' : '255,255,255', y = C.top + C.head + (x0 < C.left + 330 ? 46 : 8); g.fillStyle = `rgba(${ink},${soft ? .03 : .045})`; g.fillRect(x0, C.top, x1 - x0, C.h); g.strokeStyle = `rgba(${ink},.4)`; g.lineWidth = 1; g.setLineDash([]); g.beginPath(); g.moveTo(x0 + .5, C.top); g.lineTo(x0 + .5, C.top + C.h); g.moveTo(x1 - .5, C.top); g.lineTo(x1 - .5, C.top + C.h); g.globalAlpha = .55; g.stroke(); g.globalAlpha = 1;
    if (legs) { g.font = '600 10.5px system-ui'; g.textAlign = 'center'; for (const l of legs) { const a = Math.max(x0, xi(l.a) - C.step / 2), b = Math.min(x1, xi(l.b) + C.step / 2), t = SHORT[l.k], w = b - a; g.fillStyle = l.k === 'up' ? C.up : l.k === 'dn' ? C.down : `rgba(${ink},.55)`; rr(g, a + 2, y, Math.max(1, w - 4), 2.5, 1.2); g.fill(); if (g.measureText(t).width < w - 6) { g.fillStyle = `rgba(${ink},.72)`; g.fillText(t, (a + b) / 2, y + 16); } } g.textAlign = 'left'; }
  }
  function scene(C) {
    if (bar && bar._c !== C.up + C.down) { bar._c = C.up + C.down; bar.style.setProperty('--vxe-up', C.up); bar.style.setProperty('--vxe-dn', C.down); }
    const g = layer(C); if (!g) return; if (!U.tB || !D) { hands(null); return; } const ink = C.light ? '20,26,40' : '255,255,255', k = RED ? 1 : ease((now() - U.at) / 750); g.save(); g.beginPath(); g.rect(C.left, C.top, C.right - C.left, C.h); g.clip();
    const iA = at(U.tA), iB = at(U.tB), XA = C.X(iA) - C.step / 2, XB = C.X(iB) + C.step / 2, m = R && U.sel >= 0 ? R.list[U.sel] : null;
    if (U.trip && m) {
      const e = at(D.C[m.b].t), a = e - (m.b - m.a), x0 = C.X(a) - C.step / 2, x1 = C.X(e) + C.step / 2, x2 = C.X(e + m.Hs) + C.step / 2, col = m.real > 0 ? C.up : C.down, s = m.s; zone(g, C, x0, x1, null, null, true);
      const w = (x2 - x1) * k, gr = g.createLinearGradient(x1, 0, x2, 0); gr.addColorStop(0, H.fade(col, .16)); gr.addColorStop(1, H.fade(col, .03)); g.fillStyle = gr; g.fillRect(x1, C.top, w, C.h);
      // la forma de hoy, encima de aquella vez
      const pe = Math.log(D.C[m.b].c), p1 = Math.log(D.C[R.b].c); g.strokeStyle = C.accent; g.lineWidth = 2; g.lineJoin = 'round'; g.setLineDash([5, 4]); g.beginPath(); for (let j = R.a; j <= R.b; j++) { const x = C.X(e) + (j - R.b) * s * C.step, y = C.Y(Math.exp(pe + (Math.log(D.C[j].c) - p1) / m.f)); j === R.a ? g.moveTo(x, y) : g.lineTo(x, y); } g.stroke(); g.setLineDash([]);
      tag(g, C, (x0 + x1) / 2, C.top + C.head + (x0 < C.left + 330 ? 46 : 8), 'El patrón', `rgba(${ink},.14)`, C.light ? '#1a2233' : '#fff', 'c'); g.globalAlpha = k; tag(g, C, (x1 + x2) / 2, C.top + C.head + (x0 < C.left + 330 ? 46 : 8), `Después ${pct(m.real)}`, col, H.ink(col), 'c'); g.globalAlpha = 1; hands(null);
    } else {
      const far = XB < C.left || XA > C.right; zone(g, C, XA, XB, R && !U.busy ? R.legs.map(l => ({k: l.k, a: at(D.C[l.a].t), b: at(D.C[l.b].t)})) : null, C.X);
      if (R && R.list.length && !U.drag && !U.busy) {
        const p0 = Math.log(D.C[R.b].c), xe = C.X(iB), xx = v => xe + v * C.step, yy = v => C.Y(Math.exp(p0 + v)), Hh = R.H;
        if (m) { // las velas de aquella vez, llevadas al tamaño y al precio de hoy
          const pe = Math.log(D.C[m.b].c), st = C.step / m.s, bw = Math.max(1, st * .62), last = m.b + m.Hs, cut = m.a + (last - m.a) * k, V = v => C.Y(Math.exp(p0 + (Math.log(v) - pe) * m.f));
          for (let j = m.a; j <= last && j <= cut; j++) { const c = D.C[j], x = xe + (j - m.b) * st; if (x < C.left - st || x > C.right + st) continue; const fut = j > m.b, up = c.c >= c.o, y1 = V(c.o), y2 = V(c.c), col = fut ? (up ? C.up : C.down) : C.light ? '#5b6fd6' : '#a9b8ff'; g.globalAlpha = fut ? .82 : .42; g.fillStyle = col; g.fillRect(x - .5, V(c.h), 1, Math.max(1, V(c.l) - V(c.h))); if (up || fut) g.fillRect(x - bw / 2, Math.min(y1, y2), bw, Math.max(1, Math.abs(y2 - y1))); else { g.fillRect(x - bw / 2, Math.min(y1, y2), bw, Math.max(1, Math.abs(y2 - y1))); } }
          g.globalAlpha = ease((k - .7) / .3); const col = m.up ? C.up : C.down; tag(g, C, xx(Hh) + 4, yy(m.end) - 10, pct(m.real), col, H.ink(col), 'r'); g.globalAlpha = 1;
        } else {
          const s = R.sum, q = Hh * k, lim = Math.floor(q), pathOf = (P, move) => { for (let i = 0; i <= lim; i++) { const x = xx(i), y = yy(P[i]); i || !move ? g.lineTo(x, y) : g.moveTo(x, y); } };
          g.lineWidth = 1; g.strokeStyle = `rgba(${ink},${C.light ? .16 : .13})`; for (const z of R.list) { g.beginPath(); pathOf(z.path, true); g.stroke(); }
          g.fillStyle = H.fade(C.accent, C.light ? .16 : .2); g.beginPath(); pathOf(s.q3, true); for (let i = lim; i >= 0; i--) g.lineTo(xx(i), yy(s.q1[i])); g.closePath(); g.fill();
          g.strokeStyle = C.light ? '#1a2233' : '#fff'; g.lineWidth = 2; g.lineJoin = 'round'; g.beginPath(); pathOf(s.mid, true); g.stroke();
          if (k > .85) { g.globalAlpha = (k - .85) / .15; const bg = C.light ? 'rgba(20,26,40,.86)' : 'rgba(255,255,255,.92)', it = C.light ? '#fff' : '#10141d', y3 = yy(s.q3[Hh]), y1 = yy(s.q1[Hh]); tag(g, C, xx(Hh) + 4, y3 - 23, pct(Math.exp(s.q3[Hh]) - 1), bg, it, 'r'); tag(g, C, xx(Hh) + 4, y1 + 3, pct(Math.exp(s.q1[Hh]) - 1), bg, it, 'r'); g.globalAlpha = 1; }
        }
      }
      hands(U.busy && !U.drag ? null : {a: XA, b: XB, C}); if (far !== U.far && !U.drag && !U.busy) { U.far = far; const h = bar && bar.querySelector('.vxe-here'); if (h) h.hidden = !far; }
    }
    g.restore(); if (k < 1 && R) redraw();
  }
  /* Bordes del tramo: se arrastran para elegir otra zona; al soltar se vuelve a buscar */
  let hA = null, hB = null;
  function hands(q) {
    if (!q) { for (const h of [hA, hB]) if (h) h.hidden = true; return; } const mk = k => { const h = doc.createElement('div'); h.className = 'vxe-hand'; h.title = 'Arrastra para cambiar el tramo'; h.innerHTML = '<i></i>'; h.addEventListener('pointerdown', e => grab(e, k)); h.addEventListener('touchstart', e => e.stopPropagation(), {passive: true}); H.area().appendChild(h); return h; };
    hA = hA || mk('a'); hB = hB || mk('b'); for (const [h, x] of [[hA, q.a], [hB, q.b]]) { h.hidden = x < q.C.left - 1 || x > q.C.right + 1; h.style.transform = `translate3d(${x}px,${q.C.top + q.C.h * .36}px,0)`; }
  }
  function grab(e, k) {
    e.preventDefault(); e.stopPropagation(); const h = e.currentTarget, C = NC(), r0 = H.area().getBoundingClientRect(), E = root.CCTEcoCore; try { h.setPointerCapture(e.pointerId); } catch {} U.drag = k; h.classList.add('on');
    const mv = v => { const g = H.geo(), x = v.clientX - r0.left, i = clamp(Math.round((x - g.left) / g.step + g.start - (k === 'a' ? 0 : 1)), 0, C.length - 1), a = at(U.tA), b = at(U.tB), z = at(D.C[D.C.length - 1].t); if (k === 'a') U.tA = C[clamp(i, Math.max(0, b - E.MAX + 1), b - E.MIN + 1)].t; else U.tB = C[clamp(i, a + E.MIN - 1, Math.min(z, a + E.MAX - 1))].t; redraw(); };
    const up = () => { h.removeEventListener('pointermove', mv); h.removeEventListener('pointerup', up); h.removeEventListener('pointercancel', up); h.classList.remove('on'); U.drag = ''; U.mine = true; search(); };
    h.addEventListener('pointermove', mv); h.addEventListener('pointerup', up); h.addEventListener('pointercancel', up);
  }
  /* La escala del gráfico deja sitio a lo que se dibuja y a la barra de abajo */
  function fit(min, max, lo, hi, bottom, plotH) {
    if (!U.open || !(max > min)) return [min, max]; const r0 = max - min;
    if (R && !U.trip && R.list.length && !U.drag) { const e = at(U.tB); if (hi > e && lo <= e + R.H) { const p = D.C[R.b].c, m = R.list[U.sel]; let a, b; if (m) { let h = -1e9, l = 1e9; const pe = Math.log(D.C[m.b].c); for (let j = m.a; j <= m.b + m.Hs; j++) { h = Math.max(h, Math.log(D.C[j].h)); l = Math.min(l, Math.log(D.C[j].l)); } a = p * Math.exp((l - pe) * m.f); b = p * Math.exp((h - pe) * m.f); } else { a = p * Math.exp(Math.min(...R.sum.q1)); b = p * Math.exp(Math.max(...R.sum.q3)); } min = Math.min(min, Math.max(a, min - r0 * 1.5)); max = Math.max(max, Math.min(b, max + r0 * 1.5)); } }
    if (bar && plotH > 80) { const ar = H.area().getBoundingClientRect(), br = bar.getBoundingClientRect(), over = clamp(bottom - (br.top - ar.top) + 8, 0, plotH * .5), q = over / plotH; if (q > 0) min -= (max - min) * q / (1 - q); max += (max - min) * .06; }
    return [min, max];
  }
  root.CCTEco = {on, allowed: () => !!H && H.allowed(), plan() { if (U.open && !H.allowed()) close(); }, bind(h) { H = h; }, open, close, changed, draw, fit, isOpen: () => U.open, trip, pick, state: () => ({open: U.open, busy: U.busy, err: U.err, sel: U.sel, trip: U.trip, n: R ? R.list.length : -1, title: R && R.title, len: R && R.len, tA: U.tA, tB: U.tB, bars: D ? D.C.length : 0, list: R ? R.list.map(m => ({t: D.C[m.b].t, a: D.C[m.a].t, real: m.real, sim: m.sim})) : []})};
})(window);
