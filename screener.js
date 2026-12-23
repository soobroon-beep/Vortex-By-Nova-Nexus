/* Screener Nova Nexus — las 50 criptos con más volumen de Binance Spot, con las señales LONG / SHORT / RANGO de tu indicador.
   Usa la misma lógica de señales de Nova Nexus (IA Signals) sobre las velas de cada moneda en la temporalidad elegida.
   Además de ese (el de por defecto), aquí salen los screeners que cada quien crea (scr-maker.js): mismas monedas, con sus reglas o su indicador (scr-core.js).
   Una señal se mantiene visible 5 velas (la de la vela donde sale cuenta como la 1) y la lista va de la más reciente a la más vieja. Al tocar una moneda se abre su gráfico con Nova Nexus activo. Se muestra en el panel lateral derecho (icono de la barra), no en una ventana emergente. */
(function () {
  'use strict';
  if (/[?&]pane=/.test(location.search)) return;
  const H = () => window.CCT_host, $ = (s, e) => (e || document).querySelector(s);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const SIG_BARS = 5, TOP_N = 50, TFS = ['5m', '15m', '1h', '4h', '1d'];
  const ICON = {
    scan: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7V5a1 1 0 0 1 1-1h2M17 4h2a1 1 0 0 1 1 1v2M20 17v2a1 1 0 0 1-1 1h-2M7 20H5a1 1 0 0 1-1-1v-2"/><path d="M7 15l3-4 3 2 4-5"/></svg>',
    chev: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>',
    refresh: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 11a8 8 0 0 0-14.9-3M4 4v4h4M4 13a8 8 0 0 0 14.9 3M20 20v-4h-4"/></svg>',
    up: '<svg viewBox="0 0 24 24" width="12" height="12" fill="currentColor" aria-hidden="true"><path d="M12 5l8 12H4z"/></svg>',
    down: '<svg viewBox="0 0 24 24" width="12" height="12" fill="currentColor" aria-hidden="true"><path d="M12 19L4 7h16z"/></svg>'
  };
  const st = {atf: '4h', arows: [], af: 'sig', menu: false, tf: null, src: 'top', filter: 'sig', rows: [], busy: false, at: 0, gen: 0, done: 0, total: 0};

  /* Señal activa de una moneda: la última señal de Nova Nexus calculada igual que el Pine del Screener (sin enfriamiento y con el rango máx/mín sobre hl2; el creador pidió dejarla así el 23 dic 2026: da más señales que el indicador del gráfico), si tiene como máximo SIG_BARS velas (edad 1 = la vela actual o recién cerrada, … edad 5 = hace 4 velas). */
  function signalOf(cs) {
    if (!cs || cs.length < 60 || !window.NovaNexus) return null;
    const r = window.NovaNexus.compute(cs, {cooldown: 0, minScore: 1, hl2Range: true}), sg = r.last; if (!sg) return null;
    const ago = cs.length - 1 - sg.i; if (ago >= SIG_BARS) return null;
    return {side: sg.side, range: !!sg.range, div: !!sg.div, score: sg.score, ago, age: ago + 1, left: SIG_BARS - ago, price: sg.price};
  }
  const kindOf = s => !s ? 'none' : s.range ? 'rng' : s.side === 'buy' ? 'long' : 'short';
  /* Screener propio elegido (null = el de Nova Nexus) */
  const MN = () => window.CCTScrMine, CO = () => window.CCTScrCore, own = () => (st.nova || !MN() ? null : MN().cur());
  /* Atlas en el Screener: solo en la cuenta del creador (lee el mismo radar del indicador, en 1h y 4h) */
  const AR = () => window.CCTAtlasRadar, atlasOk = () => !!(AR() && window.CCTPlans && window.CCTPlans.owner && window.CCTPlans.can('novaNexus'));
  const isAtlas = () => !st.nova && !!MN() && MN().sel() === 'atlas' && atlasOk(), first = () => (st.nova || !MN() ? false : MN().first()), idNow = () => { const d = own(); return isAtlas() ? 'atlas' : d ? d.id + d.at : 'nova'; };
  const locked = d => CO().needs(d) === 'infinity' && !!window.CCTPlans && !window.CCTPlans.can('novaNexus');
  async function ownSignal(d, key, cs, tf) { const h = H(), user = await CO().userSeries(d, cs.length, (sid, inp) => h.runInd(sid, inp, key, tf, cs)); return CO().signal(cs, d, {nova: window.NovaNexus, user}); }
  const LABEL = {long: 'LONG', short: 'SHORT', rng: 'RANGO', none: 'Sin señal'};

  /* quiet: se revisa por detrás y la lista que estás viendo se queda hasta que llega la nueva (antes se vaciaba y volvía a cargar moneda por moneda) */
  async function scan(quiet) {
    const h = H(); if (!h) return; quiet = quiet === true && st.id === idNow() && (isAtlas() ? st.arows : st.rows).length > 0; st.quiet = quiet; const gen = ++st.gen; const d = own(), tf = st.tf; st.id = idNow(); if (first()) { st.busy = false; st.rows = []; return paint(); } if (isAtlas()) return scanAtlas(gen); const out = quiet ? [] : st.rows = []; st.err = ''; st.done = 0; if (d && locked(d)) { st.busy = false; st.at = Date.now(); paint(); return; } st.busy = true; paint();
    let top = []; try { top = st.src === 'mine' ? h.mine() : await h.top(TOP_N); } catch {}
    st.total = top.length; paint();
    let k = 0, bad = 0;
    const worker = async () => {
      while (k < top.length && gen === st.gen) {
        const t = top[k++]; let sig = null, ok = true;
        try { const cs = await h.klines(t.symbol, tf); if (!d) sig = signalOf(cs); else { if (gen !== st.gen) return; try { sig = await ownSignal(d, t.symbol, cs, tf); bad = 0; } catch (e) { ok = false; if (++bad >= 4 && gen === st.gen) { st.err = String(e.message || e); k = top.length; } } } } catch { ok = false; }
        if (gen !== st.gen) return;
        out.push({symbol: t.symbol, name: t.name, price: t.price, chg: t.chg, sig, ok, idx: k}); st.done++; if (!quiet && (st.done % 5 === 0 || st.done === top.length)) paint();
      }
    };
    await Promise.all(Array.from({length: d && CO().sidsOf(d).length ? 2 : 6}, worker));
    if (gen === st.gen) { if (quiet && out.filter(r => r.ok).length * 2 >= st.rows.filter(r => r.ok).length) st.rows = out; st.busy = st.quiet = false; st.at = Date.now(); paint(); } // sin red se queda la lista anterior
  }

  /* Mientras lo ves: al cerrar una vela de 1h trae lo nuevo sin tocar nada, y si el indicador recalcula una moneda, su fila cambia al momento */
  const atlasTake = () => { const R = AR(); st.arows = R.list(st.atf, st.src === 'mine'); st.aat = R.seen(st.atf); paint(); };
  async function atlasTick() {
    if (!st.tf || !isAtlas() || st.busy || !seen() || document.visibilityState === 'hidden') return; const R = AR(), slot = window.CCTAtlasCore.lastSlot('1h', Date.now()), gen = st.gen, mine = st.src === 'mine'; if (st.aslot === slot) return;
    if (Date.now() - slot < 36e5 + 9e4) return; await R.load(true); if (gen !== st.gen) return; if (R.planAt() >= slot) st.aslot = slot; atlasTake(); if (mine) { await R.fill(st.atf, () => gen === st.gen, atlasTake); } }
  async function scanAtlas(gen) {
    const R = AR(), A = window.CCT_atlasHost, tf = st.atf, mine = st.src === 'mine', ok = () => gen === st.gen, take = () => { if (!ok()) return; st.arows = R.list(tf, mine); st.aat = R.seen(tf); paint(); };
    st.busy = true; st.err = ''; st.rows = []; st.arows = R.list(tf, mine); paint();
    for (let i = 0; i < 20 && ok() && !A.can(); i++) await new Promise(r => setTimeout(r, 1000)); if (!ok()) return; // el indicador se carga desde la cuenta al abrir
    if (!A.can()) st.err = 'Atlas todavía no carga desde tu cuenta. Intenta de nuevo en un momento.'; else { await R.load(true); take(); if (mine) await R.fill(tf, ok, take); }
    if (ok()) { st.busy = st.quiet = false; st.at = Date.now(); if (R.planAt() >= window.CCTAtlasCore.lastSlot('1h', Date.now())) st.aslot = R.planAt(); take(); } }

  /* Orden: primero las que tienen señal, de la más reciente a la más vieja (edad 1, 2, 3, 4, 5); a igual edad, mayor puntaje primero y, si empatan, la de más volumen. */
  const sortRows = rows => rows.sort((a, b) => (!!b.sig - !!a.sig) || ((a.sig ? a.sig.ago : 99) - (b.sig ? b.sig.ago : 99)) || ((b.sig ? b.sig.score : 0) - (a.sig ? a.sig.score : 0)) || ((a.idx || 0) - (b.idx || 0)));
  function visibleRows() {
    const f = st.filter;
    return sortRows(st.rows.filter(r => f === 'all' ? true : f === 'sig' ? !!r.sig : kindOfFilter(r, f)));
  }
  const kindOfFilter = (r, f) => kindOf(r.sig) === f;

  /* Estrella dorada: las monedas que el radar de Nexus Pixel marcó como gran oportunidad (solo para quien tiene Pixel en su plan). */
  const STAR = '<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true"><path d="M12 2.6l2.8 5.8 6.3.9-4.6 4.4 1.1 6.3-5.6-3-5.6 3 1.1-6.3-4.6-4.4 6.3-.9z"/></svg>';
  const pixelOp = r => { const R = window.CCTRadar; if (!R || !R.mark || !window.CCTPlans || !window.CCTPlans.can('pixel')) return null; return R.mark(r.symbol, st.tf, r.sig ? r.sig.side : null); };

  const starOf = (sym, side, tfs) => { const R = window.CCTRadar; if (!side || !R || !R.mark || !window.CCTPlans || !window.CCTPlans.can('pixel')) return ''; const op = tfs.map(t => R.mark(sym, t, side)).find(Boolean); if (!op) return ''; const w = `${op.v === 'fuerte' ? 'Gran oportunidad' : 'Buena oportunidad'} de Nexus Pixel, confianza IA ${op.ai}%${op.why ? '. ' + op.why : ''}`; return `<i class="scr-star" role="img" aria-label="${esc(w)}" title="${esc(w)}">${STAR}</i>`; }; // en Atlas y en tus screeners
  function rowHtml(r) {
    if (own()) return ownRow(r); const k = kindOf(r.sig), s = r.sig, b = r.name || r.symbol.replace(/USDT$/, ''), chgC = r.chg >= 0 ? 'positive' : 'negative';
    const badge = s ? `<span class="scr-badge ${k}">${s.side === 'buy' ? ICON.up : ICON.down}<b>${s.div ? (s.side === 'buy' ? 'DIV+' : 'DIV-') : LABEL[k]}</b><i title="Vela ${s.age} de ${SIG_BARS} desde que salió la señal">${s.age}/${SIG_BARS}</i></span>` : `<span class="scr-none">${r.ok ? 'Sin señal' : 'Sin datos'}</span>`;
    const extra = s ? `<small>${s.side === 'buy' ? 'Compra' : 'Venta'} · puntaje ${s.score}/5${s.div ? ' · divergencia' : ''} · ${s.ago === 0 ? 'en esta vela (recién salida)' : 'hace ' + s.ago + (s.ago === 1 ? ' vela' : ' velas')}</small>` : `<small>${r.price ? '$' + r.price.toLocaleString('en-US', {maximumFractionDigits: r.price < 1 ? 5 : 2}) : ''}</small>`;
    const op = pixelOp(r), what = op ? `${op.v === 'fuerte' ? 'Gran oportunidad' : 'Buena oportunidad'} ${op.side === 'buy' ? 'LONG' : 'SHORT'}` : '';
    const star = op ? `<i class="scr-star" role="img" aria-label="${what} de Nexus Pixel" title="${esc(what + ' de Nexus Pixel · confianza IA ' + op.ai + '%' + (op.why ? '. ' + op.why : ''))}">${STAR}</i>` : '';
    const tag = op ? `<small class="scr-pix-tx">Nexus Pixel · ${what}</small>` : '';
    return `<button class="scr-row${op ? ' scr-pix' : ''}" data-scr-open="${esc(r.symbol)}"><div class="scr-coin"><b>${esc(b)}${star}</b>${extra}${tag}</div><div class="scr-px"><span class="${chgC}">${r.chg >= 0 ? '+' : ''}${(+r.chg || 0).toFixed(2)}%</span>${badge}</div><span class="scr-go">${ICON.chev}</span></button>`;
  }

  /* Fila de un screener propio: sin puntaje; si las condiciones siguen cumpliéndose después de 5 velas, dice desde cuándo */
  function ownRow(r) {
    const s = r.sig, k = kindOf(s), b = r.name || r.symbol.replace(/USDT$/, ''), n = x => x + (x === 1 ? ' vela' : ' velas');
    const badge = s ? `<span class="scr-badge ${k}">${s.side === 'buy' ? ICON.up : ICON.down}<b>${LABEL[k]}</b>${s.age <= SIG_BARS ? `<i title="Vela ${s.age} de ${SIG_BARS} desde que salió la señal">${s.age}/${SIG_BARS}</i>` : ''}</span>` : `<span class="scr-none">${r.ok ? 'Sin señal' : 'Sin datos'}</span>`;
    const extra = s ? (s.ago === 0 ? 'recién salida' : s.on && s.ago ? `se cumple desde hace ${s.more ? 'más de ' : ''}${n(s.ago)}` : 'hace ' + n(s.ago)) : r.price ? '$' + r.price.toLocaleString('en-US', {maximumFractionDigits: r.price < 1 ? 5 : 2}) : '';
    const star = starOf(r.symbol, s && s.side, [st.tf]); return `<button class="scr-row${star ? ' scr-pix' : ''}" data-scr-open="${esc(r.symbol)}"><div class="scr-coin"><b>${esc(b)}${star}</b><small>${extra}</small></div><div class="scr-px"><span class="${r.chg >= 0 ? 'positive' : 'negative'}">${r.chg >= 0 ? '+' : ''}${(+r.chg || 0).toFixed(2)}%</span>${badge}</div><span class="scr-go">${ICON.chev}</span></button>`;
  }
  const PEN = '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg>';
  /* Fila de Atlas: el mismo encabezado que la tarjeta del indicador (CCTAtlasCore.headline), por qué y hacia dónde es más probable que vaya */
  const agoOf = t => { const m = Math.max(0, Math.round((Date.now() - t) / 6e4)); return m < 60 ? `hace ${m} min` : `hace ${Math.floor(m / 60)} h`; };
  function atlasRow(r) {
    if (r.sp && st.busy && !st.quiet && st.src === 'mine') r = Object.assign({}, r, {ti: 'Revisando', m: 'Calculando su plan', k: '', d: 0, q: null});
    const sy = r.s.replace(/(USDT|USDC|USD)$/, ''), K = window.CCTAtlasCore, up = r.pa >= .5, k = r.d > 0 ? 'long' : r.d < 0 ? 'short' : 'wait', pr = r.pa != null && r.R1 && r.S1;
    const star = r.st ? starOf(r.key, r.d > 0 ? 'buy' : 'sell', r.ap ? ['4h', '1h'] : [r.tf]) : '';
    return `<button class="scr-row${star ? ' scr-pix' : ''}" data-scr-atlas="${esc(r.key)}" title="Abrir ${esc(sy)} en ${r.tf}"><div class="scr-coin"><b>${esc(sy)}${star}</b><small>${r.st ? agoOf(r.st) + ' · ' : ''}${r.q && r.k !== 'entrar' && r.k !== 'seguir' ? `${r.q[0]} de ${r.q[1]} · ` : ''}${esc(r.m || '')}</small></div><div class="scr-px">${pr ? `<span class="${up ? 'positive' : 'negative'}">${esc(K.pc(up ? r.pa : 1 - r.pa))} a ${esc(K.px(up ? r.R1 : r.S1))}</span>` : ''}<span class="scr-badge ${k}"><b>${esc(r.ti)}</b>${r.age ? `<i title="Vela ${r.age} de ${K.VIG} de ${r.et} desde que salió la señal">${r.age}/${K.VIG}</i>` : ''}</span></div><span class="scr-go">${ICON.chev}</span></button>`;
  }

  /* ───────── Selector: un solo botón con el nombre del que estás usando; al tocarlo se despliegan todos ───────── */
  const G = d => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`, GI = {nova: G('<path d="M12 3l2.4 6.6L21 12l-6.6 2.4L12 21l-2.4-6.6L3 12l6.6-2.4z"/>'), atlas: G('<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c5 5 5 12 0 17M12 3.5c-5 5-5 12 0 17"/>'), own: G('<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>'), plus: G('<path d="M12 5v14M5 12h14"/>'), ok: G('<path d="M5 12.5l4.5 4.5L19 7.5"/>'), bell: G('<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20.5h4"/>'), chev: G('<path d="M6 9l6 6 6-6"/>')};
  function items() { const l = [{id: 'nova', n: 'Nova Nexus', s: 'Por defecto', i: 'nova'}]; if (atlasOk()) l.push({id: 'atlas', n: 'Atlas', s: 'Qué hacer en cada moneda, en 1h y 4h', i: 'atlas'}); for (const x of MN() ? MN().list() : []) l.push({id: x.id, n: x.name, s: CO().describe(x).slice(0, -1), i: 'own', bell: x.av.on}); return l; }
  function drawPick(box) {
    const L = items(), d = own(), cur = isAtlas() ? 'atlas' : d ? d.id : 'nova', c = L.find(x => x.id === cur) || L[0], mine = L.filter(x => x.i === 'own'), sig = JSON.stringify([L, cur, st.menu]); if (box.dataset.sig === sig) return; box.dataset.sig = sig;
    const it = x => `<button type="button" role="option" aria-selected="${x.id === cur}" class="scr-mi${x.id === cur ? ' on' : ''}" data-scr-sel="${x.id}"><span class="scr-pi">${GI[x.i]}</span><span class="scr-pt"><b>${esc(x.n)}</b><small>${esc(x.s)}</small></span>${x.bell ? `<span class="scr-mb" role="img" aria-label="Con avisos" title="Con avisos">${GI.bell}</span>` : ''}${x.id === cur ? `<span class="scr-mk">${GI.ok}</span>` : ''}</button>`, y = (box.querySelector('.scr-ml') || {}).scrollTop || 0;
    box.innerHTML = `<div class="scr-pick"><button type="button" class="scr-pb" data-scr-menu aria-haspopup="listbox" aria-expanded="${st.menu}" aria-label="Screener en uso: ${esc(c.n)}. Cambiar"><span class="scr-pi">${GI[c.i]}</span><span class="scr-pt"><b>${esc(c.n)}</b><small>${esc(c.s)}</small></span><span class="scr-pc">${GI.chev}</span></button>${d ? `<button type="button" class="scr-edit" data-scr-edit="${d.id}" aria-label="Editar ${esc(d.name)}" title="Editar">${PEN}</button>` : ''}</div>
      ${st.menu ? `<div class="scr-menu"><div class="scr-ml" role="listbox" aria-label="Elegir screener">${L.filter(x => x.i !== 'own').map(it).join('')}${mine.length ? `<div class="scr-mh"><span>Tus screeners</span><span>${mine.length} de ${MN().max}</span></div>${mine.map(it).join('')}` : ''}</div><button type="button" class="scr-mn" data-scr-new><span class="scr-pi">${GI.plus}</span><span class="scr-pt"><b>Crear screener</b></span></button></div>` : ''}`;
    const m = box.querySelector('.scr-ml'); if (m) m.scrollTop = y;
  }
  const menu = (v, focus) => { if (st.menu === v) return; st.menu = v; const b = $('#scrPick'); if (!b) return; drawPick(b); const f = focus && $(v ? '.scr-mi.on' : '.scr-pb', b); if (f) f.focus({preventScroll: !v}); };
  document.addEventListener('pointerdown', e => { if (st.menu && !(e.target.closest && e.target.closest('#scrPick'))) menu(false); });
  document.addEventListener('keydown', e => { if (!st.menu) return; if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); return menu(false, true); } if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const l = [...document.querySelectorAll('#scrPick .scr-menu button')], i = l.indexOf(document.activeElement); e.preventDefault(); const n = l[(i + (e.key === 'ArrowDown' ? 1 : -1) + l.length) % l.length]; if (n) n.focus(); }, true);

  /* Primera vez: sin nada elegido, dos caminos claros */
  const welcome = () => `<div class="scr-hi"><div class="scr-hv" aria-hidden="true"><svg viewBox="0 0 200 96"><path class="g" d="M8 24h184M8 48h184M8 72h184"/><path class="l" d="M8 70l22-14 18 8 24-30 20 14 22-22 20 12 24-20 34 10"/><g class="p"><circle cx="72" cy="34" r="4"/><circle cx="114" cy="26" r="4"/><circle cx="158" cy="18" r="4"/></g></svg></div><h2>Elige tu screener</h2><p>Revisa 50 criptos a la vez y deja a la vista solo las que dan señal.</p>
    <button type="button" class="scr-ho main" data-scr-sel="nova"><span class="scr-pi">${GI.nova}</span><span class="scr-pt"><b>Usar el de Nova Nexus</b><small>Listo para usar, con señales long, short y rango</small></span></button><button type="button" class="scr-ho" data-scr-new><span class="scr-pi">${GI.plus}</span><span class="scr-pt"><b>Crear el mío</b><small>Con tus reglas, un indicador o la IA</small></span></button><small class="scr-hn">Puedes cambiarlo cuando quieras.</small></div>`;

  const seg = (attr, l, on, c) => `<div class="scr-seg${c ? ' ' + c : ''}" role="group">${l.map(([k, t, n]) => `<button type="button" ${attr}="${k}" class="${k === on ? 'on' : ''}" aria-pressed="${k === on}">${t}${n == null ? '' : `<i>${n}</i>`}</button>`).join('')}</div>`;
  const tools = (tfs, tf, top) => `<div class="scr-bar">${seg('data-scr-src', [['top', top], ['mine', 'Mi seguimiento']], st.src)}<div class="scr-l2">${seg('data-scr-tf', tfs.map(t => [t, t]), tf)}<button type="button" class="scr-refresh" data-scr-refresh="1" aria-label="Actualizar" title="Actualizar" ${st.busy ? 'disabled' : ''}>${ICON.refresh}</button></div></div>`;
  function paint() {
    const el = $('#scrBody'); if (!el) return; if (!el.firstElementChild) el.innerHTML = '<div id="scrPick"></div><div id="scrMain"></div>';
    const P = $('#scrPick', el), M = $('#scrMain', el), F = first(), view = $('#screenerView'); if (view) view.classList.toggle('scr-first', !!F);
    if (F) { P.innerHTML = ''; delete P.dataset.sig; st.menu = false; const w = F === true; if (M.dataset.hi !== String(w)) { M.dataset.hi = String(w); M.__h = ''; M.innerHTML = w ? welcome() : '<div class="scr-empty">Cargando…</div>'; } return; }
    delete M.dataset.hi; drawPick(P); const act = document.activeElement, at = act && M.contains(act) ? [...act.attributes].find(a => /^data-scr-(tf|src|f|open|atlas|refresh)$/.test(a.name)) : null;
    const html = isAtlas() ? atlasMain() : mainHtml(); if (M.__h === html && M.firstElementChild) return; M.__h = html; M.innerHTML = html; if (at) { const n = [...M.querySelectorAll(`[${at.name}]`)].find(x => x.getAttribute(at.name) === at.value); if (n) n.focus({preventScroll: true}); } // al repintar no se pierde el botón enfocado
  }
  const hour = t => new Date(t).toLocaleTimeString('es', {hour: '2-digit', minute: '2-digit'});
  function atlasMain() {
    const R = st.arows, is = {all: () => true, sig: r => !!r.st, ap: r => !!r.st && !!r.ap, long: r => !!r.st && r.d > 0, short: r => !!r.st && r.d < 0, preparar: r => r.k === 'preparar'}, n = k => R.filter(is[k]).length, l = R.filter(is[st.af] || is.sig), why = st.err || (st.busy ? '' : !R.length ? (st.src === 'mine' ? 'No hay monedas para revisar. Agrega criptos a Mi seguimiento.' : 'Atlas todavía no revisa esta vela. Llega al cerrar la próxima.') : st.af === 'preparar' ? 'Ninguna está por preparar ahora.' : `Ninguna señal ${st.af === 'ap' ? 'A+ ' : st.af === 'sig' ? '' : st.af + ' '}en las últimas 5 velas. Toca esperar.`);
    return `${tools(['1h', '4h'], st.atf, 'Todas')}${seg('data-scr-af', [['sig', 'Señal', n('sig')], ['long', 'Long', n('long')], ['short', 'Short', n('short')], ['ap', 'A+', n('ap')], ['preparar', 'Pronto', n('preparar')], ['all', 'Todas', R.length]], st.af, 'scr-cnt')}${st.busy && !st.quiet ? '<div class="scr-prog ind"><i></i></div>' : ''}<div class="scr-list">${l.length ? l.map(atlasRow).join('') : why || st.busy ? `<div class="scr-empty">${esc(why || 'Revisando tus monedas…')}</div>` : ''}</div>
      <small class="scr-note">El mismo plan que ves en el indicador Atlas. Cada señal dura 5 velas y las más nuevas van arriba; las A+ se confirman y se cuentan en velas de 1h${st.aat ? ' · revisado ' + hour(st.aat) : ''}. Es una herramienta de análisis, no asesoría financiera.</small>`;
  }
  function mainHtml() {
    const d = own(); if (d && st.filter === 'rng') st.filter = 'sig';
    if (d && locked(d)) return '<div class="scr-empty">Este screener usa un indicador Nova Nexus del plan Infinity. Sigue guardado; puedes editarlo o usar el de Nova Nexus.</div>';
    const n = {long: 0, short: 0, rng: 0}; for (const r of st.rows) { const k = kindOf(r.sig); if (n[k] != null) n[k]++; }
    const chips = [['sig', 'Señal', n.long + n.short + n.rng], ['long', 'Long', n.long], ['short', 'Short', n.short], ['rng', 'Rango', n.rng], ['all', 'Todas', st.rows.length]].filter(x => !d || x[0] !== 'rng');
    const prog = st.busy && !st.quiet ? `<div class="scr-prog"><i style="width:${st.total ? Math.round(st.done / st.total * 100) : 5}%"></i></div><small class="scr-note">Analizando ${st.done}/${st.total || TOP_N}…</small>` : '';
    const list = visibleRows();
    return `${tools(TFS, st.tf, 'Top 50')}${seg('data-scr-f', chips, st.filter, 'scr-cnt')}${prog}
      <div class="scr-list">${list.length ? list.map(rowHtml).join('') : `<div class="scr-empty">${st.busy ? '' : st.err ? 'No se pudo calcular este screener: ' + esc(st.err) : 'Ninguna de las ' + (st.rows.length || TOP_N) + ' monedas tiene señal ahora en ' + st.tf + '. Prueba otra temporalidad.'}</div>`}</div>
      <small class="scr-note">${st.src === 'mine' ? 'Tu lista de Mi seguimiento (cada moneda con su exchange)' : 'Top ' + TOP_N + ' por volumen en Binance Spot'} · ${d ? esc(CO().describe(d).slice(0, -1)) : `señales de Nova Nexus (visibles ${SIG_BARS} velas)`} · ${st.at ? 'actualizado ' + hour(st.at) : 'calculando…'}. Es una herramienta de análisis, no asesoría financiera.</small>`;
  }

  /* El Screener vive en el panel lateral (#screenerView, igual que Noticias o Alertas), no en una ventana emergente. */
  let bound = false;
  function bind() {
    const el = $('#screenerView'); if (!el || bound) return; bound = true;
    el.addEventListener('click', e => {
      const tf = e.target.closest('[data-scr-tf]'); if (tf) { if (isAtlas()) st.atf = tf.dataset.scrTf; else st.tf = tf.dataset.scrTf; scan(); return; }
      if (e.target.closest('[data-scr-menu]')) { menu(!st.menu, true); return; } if (e.target.closest('[data-scr-new], [data-scr-edit]')) { menu(false); return; }
      const af = e.target.closest('[data-scr-af]'); if (af) { st.af = af.dataset.scrAf; paint(); return; } const ao = e.target.closest('[data-scr-atlas]'); if (ao) { window.CCT_atlasHost.open(ao.dataset.scrAtlas, st.atf); return; }
      const sc = e.target.closest('[data-scr-src]'); if (sc) { st.src = sc.dataset.scrSrc; scan(); return; }
      const f = e.target.closest('[data-scr-f]'); if (f) { st.filter = f.dataset.scrF; paint(); return; }
      const se = e.target.closest('[data-scr-sel]'); if (se) { st.menu = false; st.nova = false; const g = st.gen; MN().setSel(se.dataset.scrSel); if (st.gen === g) scan(); const b = $('#scrPick .scr-pb'); if (b) b.focus({preventScroll: true}); return; }
      if (e.target.closest('[data-scr-refresh]')) { scan(); return; }
      const o = e.target.closest('[data-scr-open]'); if (o) { const h = H(), d = own(); if (h) { if (d) h.openMine(o.dataset.scrOpen, st.tf, CO().sidsOf(d)[0]); else h.openSignal(o.dataset.scrOpen, st.tf); } }
    });
  }
  /* Al volver al panel (por ejemplo, después de abrir una moneda) solo se revisa otra vez si ya cerró una vela o pasaron 5 min, y sin vaciar la lista */
  const TFM = {'5m': 3e5, '15m': 9e5, '1h': 36e5, '4h': 144e5, '1d': 864e5}, stale = () => { const m = TFM[isAtlas() ? '1h' : st.tf] || 36e5, n = Date.now(); return !st.busy && (n - st.at > 3e5 || Math.floor(n / m) !== Math.floor(st.at / m)); };
  function open() {
    const h = H(); if (!h) return; bind(); if (MN()) MN().pull(); if (!st.tf) st.tf = TFS.includes(h.interval()) ? h.interval() : '1h';
    if (first() === 'wait' && !st.wt) st.wt = setInterval(() => { if (first() === 'wait') MN().pull(true); else { clearInterval(st.wt); st.wt = 0; scan(); } }, 1000); // la cuenta aún se está leyendo
    paint(); if (window.CCTRadar && window.CCTRadar.refresh) window.CCTRadar.refresh(); if (st.id !== idNow() || !(isAtlas() ? st.arows : st.rows).length || stale()) scan(true);
  }
  /* Solo los botones que abren el Screener. Ojo: <body data-side="screenerView"> también coincidía, así que CUALQUIER clic (por ejemplo en el
     gráfico) volvía a pintar la lista y la recargaba. */
  document.addEventListener('click', e => { const b = e.target.closest('#scrOpen, [data-side="screenerView"], [data-view="screenerView"]'); if (b && b !== document.body && b !== document.documentElement) open(); });
  document.addEventListener('vx:view', e => { if (e.detail === 'screenerView') open(); }); // tablet y Nexus Pixel abren la sección sin esos botones: antes no cargaba
  document.addEventListener('vx:radar', () => { if (st.tf) paint(); }); // Pixel encontró (o cerró) una oportunidad: se actualizan las estrellas
  document.addEventListener('vx:atlasplan', () => { if (st.tf && !st.busy && isAtlas() && seen()) atlasTake(); });
  if (typeof setInterval === 'function') { const t = setInterval(atlasTick, 6e4); if (t && t.unref) t.unref(); }
  /* Cambió tu lista de screeners (creaste, editaste, borraste uno o llegó de otro dispositivo) */
  const seen = () => { const v = $('#screenerView'); return !!v && v.getClientRects().length > 0; };
  document.addEventListener('vx:scr', () => { if (!st.tf) return; if (MN().sel() !== 'nova' && st.nova) st.nova = false; if (!first() && idNow() === st.id && (st.rows.length || st.arows.length || st.busy)) return paint(); if (seen()) scan(); else { st.rows = []; st.at = 0; st.gen++; st.busy = false; } });
  document.addEventListener('vx:owner', () => { if (st.tf && seen() && idNow() !== st.id) scan(); }); // ya se sabe si esta cuenta es la del creador
  { let n = 0; const go = () => { if (location.hash !== '#screener') return; if ((window.CCTPlans && window.CCTPlans.can('screener')) || n++ > 40) { try { history.replaceState(null, '', location.pathname + location.search); } catch {} if (window.CCT_switchView) window.CCT_switchView('screenerView'); open(); } else setTimeout(go, 500); }; if (typeof addEventListener === 'function') { addEventListener('hashchange', go); go(); } if (typeof navigator !== 'undefined' && navigator.serviceWorker) navigator.serviceWorker.addEventListener('message', e => { if (e.data && e.data.vx === 'screener') { n = 0; location.hash = '#screener'; } }); }
  /* Nexus Pixel analiza las señales de Nova Nexus: si tienes puesto un screener tuyo, muestra el de por defecto (sin cambiar tu elección guardada) */
  const useNova = () => { if (!own() && !isAtlas() && !first()) return; st.nova = true; st.gen++; st.busy = false; st.rows = []; st.at = 0; };
  window.CCTScreener = {useNova, ownSignal, signalOf, kindOf, open, sortRows, SIG_BARS, rows: () => own() || isAtlas() || first() ? [] : st.rows.slice(), tf: () => st.tf, busy: () => !!st.busy};
})();
