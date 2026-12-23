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
  const st = {tf: null, src: 'top', filter: 'sig', rows: [], busy: false, at: 0, gen: 0, done: 0, total: 0};

  /* Señal activa de una moneda: la última señal de Nova Nexus EXACTAMENTE la misma que marca el indicador en el gráfico (dic 2026; antes el Screener usaba otra regla y no siempre coincidían), si tiene como máximo SIG_BARS velas (edad 1 = la vela actual o recién cerrada, … edad 5 = hace 4 velas). */
  function signalOf(cs) {
    if (!cs || cs.length < 60 || !window.NovaNexus) return null;
    const r = window.NovaNexus.compute(cs, {}), sg = r.last; if (!sg) return null;
    const ago = cs.length - 1 - sg.i; if (ago >= SIG_BARS) return null;
    return {side: sg.side, range: !!sg.range, div: !!sg.div, score: sg.score, ago, age: ago + 1, left: SIG_BARS - ago, price: sg.price};
  }
  const kindOf = s => !s ? 'none' : s.range ? 'rng' : s.side === 'buy' ? 'long' : 'short';
  /* Screener propio elegido (null = el de Nova Nexus) */
  const MN = () => window.CCTScrMine, CO = () => window.CCTScrCore, own = () => (st.nova || !MN() ? null : MN().cur());
  const locked = d => CO().needs(d) === 'infinity' && !!window.CCTPlans && !window.CCTPlans.can('novaNexus');
  async function ownSignal(d, key, cs, tf) { const h = H(), user = await CO().userSeries(d, cs.length, (sid, inp) => h.runInd(sid, inp, key, tf, cs)); return CO().signal(cs, d, {nova: window.NovaNexus, user}); }
  const LABEL = {long: 'LONG', short: 'SHORT', rng: 'RANGO', none: 'Sin señal'};

  async function scan() {
    const h = H(); if (!h) return; const gen = ++st.gen; const d = own(), tf = st.tf; st.id = d ? d.id + d.at : 'nova'; st.err = ''; st.rows = []; st.done = 0; if (d && locked(d)) { st.busy = false; st.at = Date.now(); paint(); return; } st.busy = true; paint();
    let top = []; try { top = st.src === 'mine' ? h.mine() : await h.top(TOP_N); } catch {}
    st.total = top.length; paint();
    let k = 0, bad = 0;
    const worker = async () => {
      while (k < top.length && gen === st.gen) {
        const t = top[k++]; let sig = null, ok = true;
        try { const cs = await h.klines(t.symbol, tf); if (!d) sig = signalOf(cs); else { if (gen !== st.gen) return; try { sig = await ownSignal(d, t.symbol, cs, tf); bad = 0; } catch (e) { ok = false; if (++bad >= 4 && gen === st.gen) { st.err = String(e.message || e); k = top.length; } } } } catch { ok = false; }
        if (gen !== st.gen) return;
        st.rows.push({symbol: t.symbol, name: t.name, price: t.price, chg: t.chg, sig, ok, idx: k}); st.done++; if (st.done % 5 === 0 || st.done === top.length) paint();
      }
    };
    await Promise.all(Array.from({length: d && CO().sidsOf(d).length ? 2 : 6}, worker));
    if (gen === st.gen) { st.busy = false; st.at = Date.now(); paint(); }
  }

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
    const extra = s ? (s.ago === 0 ? 'en esta vela (recién salida)' : s.on && s.ago ? `se cumple desde hace ${s.more ? 'más de ' : ''}${n(s.ago)}` : 'hace ' + n(s.ago)) : r.price ? '$' + r.price.toLocaleString('en-US', {maximumFractionDigits: r.price < 1 ? 5 : 2}) : '';
    return `<button class="scr-row" data-scr-open="${esc(r.symbol)}"><div class="scr-coin"><b>${esc(b)}</b><small>${extra}</small></div><div class="scr-px"><span class="${r.chg >= 0 ? 'positive' : 'negative'}">${r.chg >= 0 ? '+' : ''}${(+r.chg || 0).toFixed(2)}%</span>${badge}</div><span class="scr-go">${ICON.chev}</span></button>`;
  }
  const PEN = '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg>';
  const picker = d => { const l = MN() ? MN().list() : []; return l.length ? `<div class="scr-own"><div class="scr-chips"><button data-scr-sel="nova" class="${d ? '' : 'on'}">Nova Nexus</button>${l.map(x => `<button data-scr-sel="${x.id}" class="${d && d.id === x.id ? 'on' : ''}">${esc(x.name)}</button>`).join('')}</div>${d ? `<button type="button" class="scr-edit" data-scr-edit="${d.id}" aria-label="Editar ${esc(d.name)}" title="Editar">${PEN}</button>` : ''}</div>` : ''; };

  function paint() {
    const el = $('#scrBody'); if (!el) return;
    const d = own(); if (d && st.filter === 'rng') st.filter = 'sig';
    if (d && locked(d)) { el.innerHTML = picker(d) + '<div class="scr-empty">Este screener usa un indicador Nova Nexus del plan Infinity. Sigue guardado; puedes editarlo o usar el de Nova Nexus.</div>'; return; }
    const n = {long: 0, short: 0, rng: 0}; for (const r of st.rows) { const k = kindOf(r.sig); if (n[k] != null) n[k]++; }
    const chips = [['sig', 'Con señal', n.long + n.short + n.rng], ['long', 'Long', n.long], ['short', 'Short', n.short], ['rng', 'Rango', n.rng], ['all', 'Todas', st.rows.length]].filter(x => !d || x[0] !== 'rng');
    const prog = st.busy ? `<div class="scr-prog"><i style="width:${st.total ? Math.round(st.done / st.total * 100) : 5}%"></i></div><small class="scr-note">Analizando ${st.done}/${st.total || TOP_N}…</small>` : '';
    const list = visibleRows();
    const keep = [...el.querySelectorAll('.scr-chips')].map(x => x.scrollLeft);
    el.innerHTML = `${picker(d)}<div class="scr-chips scr-src"><button data-scr-src="top" class="${st.src === 'top' ? 'on' : ''}">Top 50 volumen</button><button data-scr-src="mine" class="${st.src === 'mine' ? 'on' : ''}">Mi seguimiento</button></div><div class="scr-tfs">${TFS.map(t => `<button data-scr-tf="${t}" class="${t === st.tf ? 'on' : ''}">${t}</button>`).join('')}<button class="scr-refresh" data-scr-refresh="1" aria-label="Actualizar" ${st.busy ? 'disabled' : ''}>${ICON.refresh}</button></div>
      <div class="scr-chips">${chips.map(([k, l, c]) => `<button data-scr-f="${k}" class="${st.filter === k ? 'on' : ''}">${l}<i>${c}</i></button>`).join('')}</div>${prog}
      <div class="scr-list">${list.length ? list.map(rowHtml).join('') : `<div class="scr-empty">${st.busy ? '' : st.err ? 'No se pudo calcular este screener: ' + esc(st.err) : 'Ninguna de las ' + (st.rows.length || TOP_N) + ' monedas tiene señal ahora en ' + st.tf + '. Prueba otra temporalidad.'}</div>`}</div>
      <small class="scr-note">${st.src === 'mine' ? 'Tu lista de Mi seguimiento (cada moneda con su exchange)' : 'Top ' + TOP_N + ' por volumen en Binance Spot'} · ${d ? esc(CO().describe(d).slice(0, -1)) : `señales de Nova Nexus (visibles ${SIG_BARS} velas)`} · ${st.at ? 'actualizado ' + new Date(st.at).toLocaleTimeString('es', {hour: '2-digit', minute: '2-digit'}) : 'calculando…'}. Es una herramienta de análisis, no asesoría financiera.</small>`;
    el.querySelectorAll('.scr-chips').forEach((x, i) => { if (keep[i]) x.scrollLeft = keep[i]; });
    { const c = $('.scr-own .on', el), w = c && c.parentElement; if (w && st.shown !== st.id) { st.shown = st.id; w.scrollLeft = c.offsetLeft - w.offsetLeft - 40; } } // el elegido siempre a la vista
  }

  /* El Screener vive en el panel lateral (#screenerView, igual que Noticias o Alertas), no en una ventana emergente. */
  let bound = false;
  function bind() {
    const el = $('#screenerView'); if (!el || bound) return; bound = true;
    el.addEventListener('click', e => {
      const tf = e.target.closest('[data-scr-tf]'); if (tf) { st.tf = tf.dataset.scrTf; scan(); return; }
      const sc = e.target.closest('[data-scr-src]'); if (sc) { st.src = sc.dataset.scrSrc; scan(); return; }
      const f = e.target.closest('[data-scr-f]'); if (f) { st.filter = f.dataset.scrF; paint(); return; }
      const se = e.target.closest('[data-scr-sel]'); if (se) { st.nova = false; const was = st.id; MN().setSel(se.dataset.scrSel); if (st.id === was) scan(); return; }
      if (e.target.closest('[data-scr-refresh]')) { scan(); return; }
      const o = e.target.closest('[data-scr-open]'); if (o) { const h = H(), d = own(); if (h) { if (d) h.openMine(o.dataset.scrOpen, st.tf, CO().sidsOf(d)[0]); else h.openSignal(o.dataset.scrOpen, st.tf); } }
    });
  }
  function open() {
    const h = H(); if (!h) return; bind(); if (MN()) MN().pull(); if (!st.tf) st.tf = TFS.includes(h.interval()) ? h.interval() : '1h';
    paint(); if (window.CCTRadar && window.CCTRadar.refresh) window.CCTRadar.refresh(); if (!st.rows.length || Date.now() - st.at > 120e3 || st.tfDone !== st.tf) { st.tfDone = st.tf; scan(); }
  }
  /* Solo los botones que abren el Screener. Ojo: <body data-side="screenerView"> también coincidía, así que CUALQUIER clic (por ejemplo en el
     gráfico) volvía a pintar la lista y la recargaba. */
  document.addEventListener('click', e => { const b = e.target.closest('#scrOpen, [data-side="screenerView"], [data-view="screenerView"]'); if (b && b !== document.body && b !== document.documentElement) open(); });
  document.addEventListener('vx:view', e => { if (e.detail === 'screenerView') open(); }); // tablet y Nexus Pixel abren la sección sin esos botones: antes no cargaba
  document.addEventListener('vx:radar', () => { if (st.tf) paint(); }); // Pixel encontró (o cerró) una oportunidad: se actualizan las estrellas
  /* Cambió tu lista de screeners (creaste, editaste, borraste uno o llegó de otro dispositivo) */
  const seen = () => { const v = $('#screenerView'); return !!v && v.getClientRects().length > 0; };
  document.addEventListener('vx:scr', () => { if (!st.tf) return; if (MN().cur() && st.nova) st.nova = false; const d = own(), id = d ? d.id + d.at : 'nova'; if (id === st.id) return paint(); if (seen()) scan(); else { st.rows = []; st.at = 0; st.gen++; st.busy = false; } });
  { let n = 0; const go = () => { if (location.hash !== '#screener') return; if ((window.CCTPlans && window.CCTPlans.can('screener')) || n++ > 40) { try { history.replaceState(null, '', location.pathname + location.search); } catch {} if (window.CCT_switchView) window.CCT_switchView('screenerView'); open(); } else setTimeout(go, 500); }; if (typeof addEventListener === 'function') { addEventListener('hashchange', go); go(); } if (typeof navigator !== 'undefined' && navigator.serviceWorker) navigator.serviceWorker.addEventListener('message', e => { if (e.data && e.data.vx === 'screener') { n = 0; location.hash = '#screener'; } }); }
  /* Nexus Pixel analiza las señales de Nova Nexus: si tienes puesto un screener tuyo, muestra el de por defecto (sin cambiar tu elección guardada) */
  const useNova = () => { if (!own()) return; st.nova = true; st.gen++; st.busy = false; st.rows = []; st.at = 0; };
  window.CCTScreener = {useNova, ownSignal, signalOf, kindOf, open, sortRows, SIG_BARS, rows: () => own() ? [] : st.rows.slice(), tf: () => st.tf, busy: () => !!st.busy};
})();
