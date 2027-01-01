/* VORTEX · Chat de trading (sección IA).
   Platicas con la IA sobre tu gráfico y le mandas capturas de donde sea (BingX, otra app, una foto). Cada respuesta que propone algo trae
   un plan con botones: dibujarlo, poner alerta, calcular el tamaño o dejarlo vigilado. Los números los calcula ai-trade.js, no la IA.
   Además: lectura de 1h, 4h y diario, «¿qué pasó las otras veces?», marcador de aciertos y repaso de tus trades cerrados.
   Guardado POR CUENTA: este navegador + users/<tú>/data/journal (campo «ai»; ese documento era del diario que ya no existe y lo demás que
   tenga se respeta). Se mezcla por plática, así que dos dispositivos no se pisan. Las imágenes completas no se guardan: solo una miniatura.
   Lo monta ai-ui.js con CCTAIChat.mount(contenedor, ayudas). */
(function () {
  'use strict';
  if (/[?&]pane=/.test(location.search)) return;
  const T = window.CCTAITrade, H = () => window.CCT_aiHost; if (!T) return;
  const $ = (s, e) => (e || document).querySelector(s), esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const ic = (d, s = 18) => `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const I = {
    back: '<path d="M15 6l-6 6 6 6"/>', list: '<path d="M8 6h12M8 12h12M8 18h12"/><circle cx="4" cy="6" r=".8"/><circle cx="4" cy="12" r=".8"/><circle cx="4" cy="18" r=".8"/>', plus: '<path d="M12 5v14M5 12h14"/>',
    clip: '<path d="M21 12.5l-8.5 8.5a5.5 5.5 0 0 1-7.8-7.8l9-9a3.7 3.7 0 0 1 5.2 5.2l-9 9a1.8 1.8 0 0 1-2.6-2.6l8.3-8.3"/>', send: '<path d="M12 19V5M6 11l6-6 6 6"/>', stop: '<rect x="7" y="7" width="10" height="10" rx="2"/>',
    draw: '<path d="M4 20l4-1L19 8a2.1 2.1 0 0 0-3-3L5 16z"/>', bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5h4"/>', calc: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 7h8M8 12h2M14 12h2M8 17h2M14 17h2"/>', eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>', trash: '<path d="M5 7h14M10 7V4.5h4V7M7 7l1 13h8l1-13"/>', up: '<path d="M6 15l6-6 6 6"/>', dn: '<path d="M6 9l6 6 6-6"/>', flat: '<path d="M6 12h12"/>', chart: '<path d="M4 19V5M4 19h16M8 15l3-4 3 2 5-6"/>'
  };
  const TFN = {'1h': '1h', '4h': '4h', '1d': 'Diario'}, KEY = 'cct_ai_chats_v1', MAXC = 40, MAXM = 40, CLOUD_MAX = 560000;
  const JPG = /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/, rid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  let X = null, root = null, cur = null, view = 'chat', atts = [], useChart = true, busy = false, ctl = null, full = {}, seenKey = '', tick = 0, revOpen = '';

  /* ───────── Guardado por cuenta ───────── */
  const C = () => window.CCTCloudPriv, uid = () => { try { return (C() && C().uid && C().uid()) || ''; } catch { return ''; } };
  const blank = o => ({owner: o || '', convs: [], log: [], del: {}, rev: {}});
  const san = o => { const b = blank(o && o.owner); if (!o || typeof o !== 'object') return b; b.convs = (Array.isArray(o.convs) ? o.convs : []).filter(c => c && c.id && c.key && Array.isArray(c.msgs)); b.log = (Array.isArray(o.log) ? o.log : []).filter(x => x && x.id && x.key && Number.isFinite(x.e)); b.del = o.del && typeof o.del === 'object' ? o.del : {}; b.rev = o.rev && typeof o.rev === 'object' ? o.rev : {}; return b; };
  let S = (() => { try { return san(JSON.parse(localStorage.getItem(KEY) || 'null')); } catch { return blank(); } })(), pushT = 0, pulled = '', pullAt = 0;
  function guard() { const u = uid(); if (u && S.owner && S.owner !== u) { S = blank(u); cur = null; full = {}; pulled = ''; } if (u) S.owner = u; } // otra cuenta en este navegador: no ve nada de la anterior
  function merge(a, b) { // por plática gana la más reciente; lo borrado se queda borrado
    const del = Object.assign({}, b.del); for (const [k, v] of Object.entries(a.del)) del[k] = Math.max(v, del[k] || 0);
    const m = new Map(); for (const c of [...b.convs, ...a.convs]) { const o = m.get(c.id); if (!o || (c.at || 0) >= (o.at || 0)) m.set(c.id, c); }
    const FIN = ['win', 'loss', 'exp', 'na'], l = new Map(); for (const x of [...b.log, ...a.log]) { const o = l.get(x.id); if (!o || FIN.includes(x.st) || !FIN.includes(o.st)) l.set(x.id, x); }
    const rev = Object.assign({}, b.rev); for (const [k, v] of Object.entries(a.rev)) if (!rev[k] || (v.at || 0) >= (rev[k].at || 0)) rev[k] = v;
    const lim = Date.now() - 60 * 864e5; for (const k in del) if (del[k] < lim) delete del[k];
    return {owner: a.owner, del, rev: Object.fromEntries(Object.entries(rev).sort((p, q) => (q[1].at || 0) - (p[1].at || 0)).slice(0, 200)), convs: [...m.values()].filter(c => !(del[c.id] >= (c.at || 0))).sort((p, q) => q.at - p.at).slice(0, MAXC), log: [...l.values()].sort((p, q) => q.at - p.at).slice(0, 400)};
  }
  function pack(o, max) { // cabe en la cuenta: primero se sueltan miniaturas viejas y luego pláticas viejas
    const s = JSON.parse(JSON.stringify(o)); let t = JSON.stringify(s); for (let i = s.convs.length - 1; i >= 0 && t.length > max; i--) { for (const m of s.convs[i].msgs) delete m.im; t = JSON.stringify(s); } while (t.length > max && s.convs.length > 1) { s.convs.pop(); t = JSON.stringify(s); } return t;
  }
  function save(noPush) { guard(); S.convs.sort((a, b) => b.at - a.at); S.convs.splice(MAXC); try { localStorage.setItem(KEY, pack(S, 1500000)); } catch { try { localStorage.setItem(KEY, pack(S, 300000)); } catch {} } if (!noPush) { clearTimeout(pushT); pushT = setTimeout(push, 2500); } }
  let cloudRaw = {};
  async function pull(force) {
    const c = C(); if (!c || !c.ready || !c.ready()) return; guard(); const u = uid(); if (!force && pulled === u && Date.now() - pullAt < 45000) return; pullAt = Date.now();
    try { const d = (await c.get('journal')) || {}; if (uid() !== u) return; cloudRaw = d; pulled = u; let r = null; try { r = d.ai ? san(JSON.parse(d.ai)) : null; } catch {} if (!r) { if (S.convs.length || S.log.length) push(true); return; }
      const before = JSON.stringify([S.convs.map(x => [x.id, x.at]), S.log.map(x => [x.id, x.st])]); S = merge(S, r); S.owner = u; if (cur) cur = S.convs.find(x => x.id === cur.id) || (cur.msgs.length ? null : cur); save(true);
      if (before !== JSON.stringify([S.convs.map(x => [x.id, x.at]), S.log.map(x => [x.id, x.st])]) && root && !busy && onScreen() && !typing()) paint(); } catch {}
  }
  async function push(fresh) {
    clearTimeout(pushT); const c = C(); if (!c || !c.ready || !c.ready()) return; const u = uid(); if (fresh !== true) { await pull(true); if (uid() !== u || pulled !== u) return; clearTimeout(pushT); }
    const rest = Object.assign({}, cloudRaw); delete rest.ai; const room = Math.min(CLOUD_MAX, 900000 - JSON.stringify(rest).length); if (room < 20000) return;
    try { await c.set('journal', Object.assign(rest, {ai: pack(S, room), aiAt: Date.now()})); } catch { /* sin conexión: se sube en el siguiente cambio o al volver a abrir */ }
  }
  const onScreen = () => !!(root && root.isConnected && root.offsetParent !== null && $('#tcWrap', root)), typing = () => { const i = $('#tcIn', root); return !!(i && (i.value.trim() || document.activeElement === i)); };

  /* ───────── Datos ───────── */
  const here = () => ({key: H().key(), tf: H().tf()}), nm = (k, tf) => `${H().base(k)} · ${tf}`;
  const newConv = () => { const h = here(); return {id: rid(), key: h.key, tf: h.tf, b: H().base(h.key), at: Date.now(), msgs: []}; };
  const simC = {};
  async function getSim(key, tf) { const k = key + '|' + tf, c = simC[k]; if (c && Date.now() - c.at < 15 * 6e4) return c.v; const cs = await H().history(key, tf, 5000), v = T.similar(cs, H().nova(cs)); simC[k] = {at: Date.now(), v}; return v; }
  const within = (p, ms, d) => Promise.race([Promise.resolve(p).catch(() => d), new Promise(r => setTimeout(() => r(d), ms))]);
  async function data(cv) {
    const h = here(), same = cv.key === h.key && H().ready(); if (same) cv.tf = h.tf;
    const [cs, reads, ev] = await Promise.all([within(same ? H().live() : H().candles(cv.key, cv.tf, 500), 9000, null), within(H().mtf(cv.key), 12000, {}), within(H().nextEvent(), 5000, undefined)]);
    const D = {same, cs, reads: reads || {}, ev, px: cs && cs.length ? cs[cs.length - 1].c : null}; D.v = T.verdict(D.reads); D.plans = cs && cs.length >= 60 ? T.plans(cs, same ? H().liq() : []) : [];
    const lv = cs && cs.length >= 60 ? window.NexusPixelDraw.levels(cs.slice(-200), 4) : null; D.sup = lv && lv.sup[0] ? lv.sup[0].p : null; D.res = lv && lv.res[0] ? lv.res[0].p : null; D.ctx = same ? window.CCT_getAIContext && window.CCT_getAIContext() : null; return D;
  }
  function dataText(cv, D) {
    const f = H().fmt, L = [`MONEDA DE ESTA PLÁTICA: ${H().pair(cv.key)} en ${cv.tf}${D.px != null ? ' · precio actual ' + f(D.px) : ''}.`, 'LECTURA DE 1H, 4H Y DIARIO:\n' + T.mtfText(D.reads, D.v, f), 'PLANES CALCULADOS (los únicos niveles de entrada, stop y objetivo que puedes usar):\n' + T.planText(D.plans, f)];
    if (D.ev) L.push(`PRÓXIMO EVENTO ECONÓMICO FUERTE: ${D.ev.name} en ${D.ev.ms < 54e5 ? Math.round(D.ev.ms / 6e4) + ' min' : Math.round(D.ev.ms / 36e5) + ' h'}.`);
    const sm = simC[cv.key + '|' + cv.tf]; if (sm && sm.v) L.push(T.similarText(sm.v, cv.tf));
    if (D.same) { try { const mx = window.CCT_marketExtra && window.CCT_marketExtra(); if (mx) L.push(mx); } catch {}
      try { const B = window.NexusPixelBrain, E = window.CCTExchange, sn = E && E.connected && E.connected() ? E.snap() : null, pos = B.positions({real: (sn && sn.positions) || [], draws: window.CCT_pixel.list()}, window.CCT_pixel.symbol(), D.px); L.push('POSICIONES Y CAJAS DEL USUARIO EN ESTA MONEDA:\n' + B.posText(pos, D.px)); } catch {} }
    try { const c = window.CCT_pixel.cfg(); if (c.reglas) L.push('REGLAS DE TRADING DEL USUARIO (avísale si algo las rompe): ' + c.reglas.slice(0, 1200)); if (c.notas) L.push('COSAS QUE PIDIÓ RECORDAR: ' + c.notas.slice(0, 600)); } catch {}
    L.push(D.ctx ? 'DATOS DE MIS INDICADORES (JSON del gráfico abierto):\n' + X.dataBlock(D.ctx) : 'El gráfico abierto ahora es de otra moneda: no tienes sus indicadores, solo lo de arriba. No los inventes.');
    return L.join('\n\n');
  }
  const SYS_ADD = `\n\nCHAT DE TRADING. Estas reglas mandan sobre el formato anterior:
- Responde justo lo que pregunta, en español sencillo y corto. No saludes ni repitas datos que ya diste.
- Entradas, stops y objetivos: usa SOLO los de PLANES CALCULADOS. Nunca inventes niveles.
- Toma en cuenta 1h, 4h y diario: si se contradicen, dilo claro y prefiere esperar.
- Si el usuario manda CAPTURAS suyas, pueden ser de otra app u otra moneda: di primero qué moneda y temporalidad se ven (si no se lee, dilo). Los precios que leas en una imagen van con «≈» porque son aproximados. Solo compáralos con los DATOS si es la misma moneda.
- Al analizar el gráfico usa: ### 1h, 4h y diario (1-2 frases) ### Qué dicen mis indicadores (una línea por indicador visible) ### Zonas a vigilar (un soporte y una resistencia) ### Qué haría (1-2 frases en lenguaje de escenario). Máximo 170 palabras.
- ÚLTIMA LÍNEA, sola y siempre: «PLAN: » seguido de L1, L2, S1 o S2 (la clave del plan que encaja con tu lectura), ESPERAR (si conviene esperar) o NINGUNO (si la pregunta no trata de entrar o salir). Solo claves que estén en PLANES CALCULADOS. No menciones estas claves en el resto del texto: ahí di «long» o «short».`;

  /* ───────── Preguntar ───────── */
  async function ask(q, o) {
    o = o || {}; q = String(q || '').trim().slice(0, 1500); const im = o.noImg ? [] : atts.slice(); if ((!q && !im.length && !o.analyze) || busy) return; guard();
    if (window.CCTRecap) CCTRecap.add('ia'); if (!cur) cur = newConv(); const cv = cur; if (!S.convs.includes(cv)) S.convs.unshift(cv);
    if (o.analyze) q = 'Analiza mi gráfico'; const um = {r: 'u', t: q || '¿Qué ves aquí?', at: Date.now(), id: rid()}; let imgs = im.map(a => a.url), cap = null; const chartToo = !im.length || useChart;
    const see = o.analyze || (!im.length && window.NexusPixelBrain && window.NexusPixelBrain.intent(q).see);
    if (see && cv.key === H().key()) { try { cap = window.CCT_ai.capture(1000); } catch {} if (cap) { imgs = [cap.url]; um.im = [await thumb(cap.url)].filter(Boolean); } }
    if (im.length) { um.im = im.map(a => a.th); um.own = 1; full[um.id] = imgs; } atts = [];
    cv.msgs.push(um); cv.at = Date.now(); if (!cv.title && q) cv.title = q.slice(0, 60); busy = true; ctl = new AbortController(); save(); view = 'chat'; paint();
    const log = $('#tcLog', root), el = document.createElement('div'); el.className = 'aiv-msg bot typing'; el.innerHTML = '<p class="tc-think"><i></i><i></i><i></i></p>'; log.appendChild(el); bottom();
    const bm = {r: 'a', t: '', at: Date.now(), id: rid()}; let D = null;
    try {
      D = await data(cv); const hist = cv.msgs.slice(0, -1).filter(m => m.t && !m.err).slice(-6).map(m => ({role: m.r === 'u' ? 'user' : 'assistant', content: m.t.slice(0, 1800)}));
      let send = imgs; if (!send.length) { const last = cv.msgs.slice(-5, -1).reverse().find(m => full[m.id]); if (last) { send = full[last.id]; um.ref = 1; } } // sigues hablando de la captura que acabas de mandar
      const foreign = !!(im.length || um.ref), txt = (foreign ? `${um.ref ? 'Sigo hablando de la captura que mandé antes (va adjunta). ' : `Adjunto ${send.length > 1 ? send.length + ' capturas mías' : 'una captura mía'}. `}` : cap ? 'Adjunto la captura de mi gráfico en VORTEX. ' : '') + um.t
        + (o.extra ? '\n\n' + o.extra : '') + (chartToo || um.ref ? '\n\nDATOS DE VORTEX (actualizados ahora):\n' + dataText(cv, D) : '\n\n(El usuario pidió ver solo su captura, sin datos de VORTEX. Termina con PLAN: NINGUNO.)') + '\n\nPREGUNTA DEL USUARIO: ' + um.t;
      const msgs = [{role: 'system', content: await X.withBrain(X.SYS_CHART + SYS_ADD, 'Úsalo para adaptar tu respuesta a SU estrategia: si algo rompe una de sus reglas, dilo en una línea.')}, ...hist, {role: 'user', content: send.length ? [{type: 'text', text: txt}, ...send.map(u => ({type: 'image_url', image_url: {url: u}}))] : txt}];
      const r = await X.callLLM(msgs, {purpose: 'chart', needVision: !!send.length, maxTokens: o.analyze ? 1300 : 900, signal: ctl.signal, render: t => X.md(T.splitPlan(t).text || '…')}, el);
      const PK = window.CCTAIPick, want = PK && !r.own ? PK.get() : ''; if (r.used && PK) { bm.by = PK.by(r.used); if (want && want !== r.used) bm.by += send.length && !PK.LIST.find(x => x[0] === want)[3] ? ` (${PK.by(want)} no ve capturas)` : ` (${PK.by(want)} no contestó)`; }
      if (foreign && !r.image) { bm.err = 1; bm.t = `Ahora mismo no pude abrir ${send.length > 1 ? 'tus capturas' : 'tu captura'}: la IA gratis que ve imágenes está ocupada o ya usaste tus análisis de captura de hoy. Prefiero no adivinar; inténtalo de nuevo más tarde.`; bm.re = um.id; }
      else { const p = T.splitPlan(r.text), pl = chartToo || um.ref ? D.plans.find(x => x.id === p.id) : null; bm.t = p.text.slice(0, 6000) || 'Sin respuesta.'; if (cap && !r.image) bm.n = 'No se pudo usar la captura: la respuesta sale de los datos de tu gráfico.';
        if (pl) { bm.p = {side: pl.side, e: pl.entry, s: pl.stop, t: pl.target, rr: pl.rr, now: pl.now, key: cv.key, tf: cv.tf, at: Date.now()}; score(bm, cv); } else if (p.id === 'ESPERAR' && (D.sup || D.res)) bm.w = {sup: D.sup, res: D.res, px: D.px, key: cv.key}; }
    } catch (e) {
      const ab = ctl && ctl.signal.aborted; bm.err = 1; bm.t = ab ? 'Detenido.' : '**La IA no respondió.** ' + X.friendly(e); if (!ab) { bm.re = um.id; if (D && D.v.k !== 'na' && !im.length) { bm.t += `\n\nMientras, esto calculó VORTEX: ${D.v.t}`; const pl = D.v.dir && D.plans.find(x => x.side === D.v.dir); if (pl) bm.p = {side: pl.side, e: pl.entry, s: pl.stop, t: pl.target, rr: pl.rr, now: pl.now, key: cv.key, tf: cv.tf, at: Date.now()}; } }
    }
    busy = false; ctl = null; cv.msgs.push(bm); if (cv.msgs.length > MAXM) cv.msgs.splice(0, cv.msgs.length - MAXM); cv.at = Date.now(); save(); if (cur === cv && view === 'chat' && onScreen()) paint();
  }
  function retry(id) { const cv = cur, i = cv ? cv.msgs.findIndex(m => m.id === id) : -1; if (i < 0 || busy) return; const m = cv.msgs[i], f = full[id]; if (m.own && !f) { H().toast('Vuelve a adjuntar la captura: solo guardo una miniatura'); return; } cv.msgs.splice(i); if (f) atts = f.map((u, k) => ({url: u, th: (m.im || [])[k]})); m.t === 'Analiza mi gráfico' ? ask('', {analyze: true}) : ask(m.t); }
  function score(bm, cv) { // al marcador; la misma idea repetida mientras sigue abierta cuenta una sola vez
    const p = bm.p, x = {id: bm.id, key: cv.key, b: H().base(cv.key), tf: cv.tf, side: p.side, e: p.e, s: p.s, t: p.t, rr: p.rr, now: p.now, at: p.at, st: p.now ? 'live' : 'wait'}; if (!S.log.some(y => ['wait', 'live'].includes(y.st) && T.sameIdea(y, x))) S.log.unshift(x); }

  /* ───────── Imágenes ───────── */
  const load = u => new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = u; });
  async function shrink(u, max, q) { const i = await load(u), k = Math.min(1, max / Math.max(i.width, i.height)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(i.width * k)); c.height = Math.max(1, Math.round(i.height * k)); const g = c.getContext('2d'); g.fillStyle = '#0b0e11'; g.fillRect(0, 0, c.width, c.height); g.drawImage(i, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', q); }
  const thumb = u => shrink(u, 260, .6).catch(() => null);
  async function addFiles(list) {
    const fs = [...list].filter(f => /^image\//.test(f.type)); if (!fs.length) return; if (atts.length + fs.length > 3) H().toast('Hasta 3 capturas por mensaje');
    for (const f of fs.slice(0, 3 - atts.length)) { if (f.size > 20e6) { H().toast('Esa imagen es demasiado grande'); continue; } const o = URL.createObjectURL(f); try { atts.push({url: await shrink(o, 1000, .78), th: await shrink(o, 260, .6)}); } catch { H().toast('No pude abrir esa imagen'); } finally { URL.revokeObjectURL(o); } }
    paintAtts(); const i = $('#tcIn', root); if (i) i.focus();
  }

  /* ───────── Pintado ───────── */
  const bottom = () => { const l = $('#tcLog', root); if (l) l.scrollTop = l.scrollHeight; };
  const arrow = d => `<i class="tc-ar ${d > 0 ? 'up' : d < 0 ? 'dn' : ''}">${ic(d > 0 ? I.up : d < 0 ? I.dn : I.flat, 14)}</i>`;
  function mtfCard(r, v) {
    const w = (x, u, d, z) => x == null ? '—' : x > 0 ? u : x < 0 ? d : z, f = H().fmt;
    return `<div class="tc-mtf"><div class="tc-vd ${v.k}">${esc(v.t)}</div><div class="tc-g"><span></span><span>Nube</span><span>Oscilador</span><span>Zonas</span>${['1h', '4h', '1d'].map(k => { const x = r[k]; return x ? `<b title="${T.DIR[x.dir]}">${arrow(x.dir)}${TFN[k]}</b><span>${w(x.cloud, 'Arriba', 'Abajo', 'Dentro')}</span><span>${x.zone ? esc(x.zone[0].toUpperCase() + x.zone.slice(1)) : w(x.osc, 'Compra', 'Venta', 'Neutral')}</span><span class="tc-z">${x.res != null ? f(x.res) : '—'}<br>${x.sup != null ? f(x.sup) : '—'}</span>` : `<b>${arrow(0)}${TFN[k]}</b><span class="tc-na">Sin datos</span><span></span><span></span>`; }).join('')}</div></div>`;
  }
  function planCard(p, id) {
    const f = H().fmt, l = p.side > 0, pc = v => `${v >= p.e ? '+' : '−'}${Math.abs((v / p.e - 1) * 100).toFixed(2)}%`, g = S.log.find(x => x.id === id), st = g && {win: ['Llegó al objetivo', 'ok'], loss: ['Tocó el stop', 'no'], exp: ['Venció sin resultado', ''], live: ['En curso', ''], wait: ['Esperando la entrada', '']}[g.st];
    const b = (a, i, t) => `<button type="button" data-tc="${a}" data-id="${id}">${ic(i, 15)}${t}</button>`;
    return `<div class="tc-plan ${l ? 'l' : 's'}"><div class="tc-ph"><b>${l ? 'Long' : 'Short'}</b><span>${esc(nm(p.key, p.tf))} · ${p.now ? 'entrada inmediata' : l ? 'esperando el retroceso' : 'esperando el rebote'}</span>${st ? `<em class="${st[1]}">${st[0]}</em>` : ''}</div>
      <div class="tc-lv"><div><small>Entrada</small><b>${f(p.e)}</b></div><div><small>Stop</small><b class="dn">${f(p.s)}</b><small>${pc(p.s)}</small></div><div><small>Objetivo</small><b class="up">${f(p.t)}</b><small>${pc(p.t)}</small></div><div><small>R:R</small><b>${(+p.rr).toFixed(1)}</b></div></div>
      <div class="tc-pb">${b('draw', I.draw, 'Dibujar el plan')}${b('inv', I.bell, 'Alerta en la invalidación')}${b('size', I.calc, 'Calcular tamaño')}${p.wt ? `<button type="button" disabled>${ic(I.eye, 15)}Vigilando</button>` : b('watch', I.eye, 'Vigila esto')}</div></div>`;
  }
  const waitCard = (w, id) => `<div class="tc-plan w"><div class="tc-ph"><b>Esperar</b><span>Te aviso si el precio llega a una zona clave</span></div><div class="tc-pb">${w.res ? `<button type="button" data-tc="alr" data-id="${id}">${ic(I.bell, 15)}Si sube a ${H().fmt(w.res)}</button>` : ''}${w.sup ? `<button type="button" data-tc="als" data-id="${id}">${ic(I.bell, 15)}Si baja a ${H().fmt(w.sup)}</button>` : ''}</div></div>`;
  function simCard(s) {
    const sg = v => (v >= 0 ? '+' : '−') + Math.abs(v).toFixed(1) + '%', p = Math.round(s.pUp * 100), d = new Date(s.from).toLocaleDateString('es', {month: 'short', year: 'numeric'});
    return `<div class="tc-sim"><b>De ${s.n} momentos parecidos, ${s.up} subieron y ${s.dn} bajaron</b><div class="tc-bar" role="img" aria-label="${p} por ciento subieron"><i style="width:${p}%"></i><em style="left:${Math.round(s.base * 100)}%" title="Lo normal de esta moneda"></em></div>
      <p>${s.bars} velas después, la mitad quedó entre <b>${sg(s.lo)}</b> y <b>${sg(s.hi)}</b>. Lo normal de esta moneda es subir ${Math.round(s.base * 100)}% de las veces (la rayita).</p><p class="${s.sig ? 'tc-ok' : 'tc-mut'}">${s.sig ? 'La diferencia es más grande que la suerte, aunque no garantiza nada.' : 'La diferencia cabe en la suerte: no lo tomes como ventaja.'}</p><small>${s.total.toLocaleString('es')} velas desde ${esc(d)}</small></div>`;
  }
  const thumbs = m => (m.im || []).filter(u => JPG.test(u)).map(u => `<img class="tc-th" alt="Captura enviada" src="${u}">`).join('');
  function msgHtml(m) {
    if (m.r === 'u') return `<div class="aiv-msg user">${m.im ? `<div class="tc-ths">${thumbs(m)}</div>` : ''}<p>${esc(m.t)}</p></div>`;
    if (m.sim) return `<div class="aiv-msg bot full">${simCard(m.sim)}</div>`;
    return `<div class="aiv-msg bot">${X.md(m.t)}${m.n ? `<p class="aiv-dim">${esc(m.n)}</p>` : ''}${m.by && !m.err ? `<p class="aiv-dim">${esc(m.by)}</p>` : ''}${m.re ? `<button type="button" class="aiv-mini" data-tc="retry" data-id="${esc(m.re)}">Intentar de nuevo</button>` : ''}</div>${m.p ? planCard(m.p, m.id) : ''}${m.w ? waitCard(m.w, m.id) : ''}`;
  }
  const head = (t, s, r) => `<div class="aiv-top"><button class="aiv-ib" data-tc="back" aria-label="Volver">${ic(I.back)}</button><div class="aiv-title"><b>${esc(t)}</b><small>${esc(s)}</small></div>${r || ''}</div>`;
  function paint() {
    if (!root) return; if (view === 'chat') paintChat(); else paintList();
  }
  function paintChat() {
    const h = here(), cv = cur && cur.msgs.length ? cur : (cur = newConv()), other = cv.msgs.length && cv.key !== h.key, keep = $('#tcIn', root) ? $('#tcIn', root).value : ''; seenKey = h.key + '|' + h.tf;
    root.innerHTML = `<div id="tcWrap" class="tc">${head('Chat de trading', nm(cv.key, cv.msgs.length && other ? cv.tf : h.tf), `<button class="aiv-ib" data-tc="list" aria-label="Pláticas, aciertos y repasos" title="Pláticas, aciertos y repasos">${ic(I.list)}</button><button class="aiv-ib" data-tc="new" aria-label="Nueva plática" title="Nueva plática">${ic(I.plus)}</button>`)}
      ${other ? `<div class="tc-other"><span>Esta plática es de ${esc(H().base(cv.key))} y tu gráfico está en ${esc(H().base(h.key))}.</span><button class="aiv-mini" data-tc="goto">Abrir ${esc(H().base(cv.key))}</button><button class="aiv-mini" data-tc="new">Nueva de ${esc(H().base(h.key))}</button></div>` : ''}
      <div class="aiv-log" id="tcLog" aria-live="polite"><div id="tcMtf"><div class="tc-mtf"><div class="tc-vd">Leyendo 1h, 4h y diario…</div></div></div>${cv.msgs.map(msgHtml).join('')}</div>
      <div class="aiv-chips"><button data-tc="analyze">Analizar mi gráfico</button><button data-tc="q" data-q="¿Entro ahora o espero? Dame tu lectura y el plan.">¿Entro o espero?</button><button data-tc="sim">¿Qué pasó las otras veces?</button><button data-tc="q" data-q="¿Qué dicen mis indicadores, uno por uno?">¿Qué dicen mis indicadores?</button></div>
      <div class="tc-atts" id="tcAtts" hidden></div>
      <form class="aiv-form tc-form" id="tcForm"><button type="button" class="aiv-ib" data-tc="clip" aria-label="Adjuntar capturas" title="Adjuntar capturas (también puedes pegarlas)">${ic(I.clip)}</button><input type="file" id="tcFile" accept="image/*" multiple hidden><textarea id="tcIn" rows="1" maxlength="1500" placeholder="Pregunta algo…"></textarea><button class="aiv-send" aria-label="${busy ? 'Detener' : 'Enviar'}">${ic(busy ? I.stop : I.send)}</button></form>${X.pickRow ? X.pickRow() : ''}</div>`;
    if (keep) { const i = $('#tcIn', root); i.value = keep; grow(i); } root.querySelectorAll('.aiv-chips button').forEach(b => { b.disabled = busy; }); paintAtts(); bottom();
    const key = cv.key; H().mtf(key).then(r => { const b = $('#tcMtf', root); if (!b || !cur || cur.key !== key) return; const l = $('#tcLog', root), end = l.scrollHeight - l.scrollTop - l.clientHeight < 60; b.innerHTML = mtfCard(r, T.verdict(r)); if (end && cur.msgs.length) bottom(); });
  }
  function paintAtts() {
    const b = $('#tcAtts', root); if (!b) return; b.hidden = !atts.length; b.innerHTML = atts.map((a, i) => `<span><img alt="Captura ${i + 1}" src="${a.th}"><button type="button" data-tc="unclip" data-i="${i}" aria-label="Quitar captura ${i + 1}">${ic(I.x, 12)}</button></span>`).join('') + (atts.length ? `<label><input type="checkbox" class="toggle" id="tcUse" ${useChart ? 'checked' : ''}> Comparar con mi gráfico</label>` : '');
  }
  const grow = i => { i.style.height = 'auto'; i.style.height = Math.min(120, i.scrollHeight + 2) + 'px'; };
  const when = t => { const d = new Date(t), n = new Date(); return d.toDateString() === n.toDateString() ? d.toLocaleTimeString('es', {hour: '2-digit', minute: '2-digit'}) : d.toLocaleDateString('es', {day: 'numeric', month: 'short'}); };
  function paintList() {
    const tabs = [['convs', 'Pláticas'], ['score', 'Aciertos'], ['rev', 'Repasos']]; let h = '';
    if (view === 'convs') { const g = {}; for (const c of S.convs.filter(c => c.msgs.length)) (g[c.b || H().base(c.key)] = g[c.b || H().base(c.key)] || []).push(c);
      h = Object.entries(g).map(([b, a]) => `<h4 class="tc-h">${esc(b)}</h4>` + a.map(c => `<div class="tc-row"><button type="button" data-tc="open" data-id="${esc(c.id)}"><b>${esc(c.title || 'Plática')}</b><small>${esc(c.tf)} · ${when(c.at)}</small></button><button type="button" class="tc-del" data-tc="del" data-id="${esc(c.id)}" aria-label="Borrar plática">${ic(I.trash, 15)}</button></div>`).join('')).join('') || '<p class="tc-empty">Aquí salen tus pláticas, ordenadas por moneda. Se guardan en tu cuenta.</p>'; }
    else if (view === 'score') h = scoreHtml(); else h = '<p class="tc-empty">Leyendo tus trades de Nexus Lens…</p>';
    root.innerHTML = `<div id="tcWrap" class="tc">${head('Chat de trading', {convs: 'Tus pláticas', score: 'Cómo le ha ido a la IA', rev: 'Repaso de trades cerrados'}[view], `<button class="aiv-ib" data-tc="new" aria-label="Nueva plática" title="Nueva plática">${ic(I.plus)}</button>`)}<div class="tc-tabs" role="tablist">${tabs.map(([k, t]) => `<button type="button" role="tab" aria-selected="${view === k}" data-tc="tab" data-v="${k}">${t}</button>`).join('')}</div><div class="tc-list" id="tcList">${h}</div></div>`;
    if (view === 'rev') paintRev(); if (view === 'score') resolveAll().then(ch => { if (ch && view === 'score' && onScreen()) { const l = $('#tcList', root); if (l) l.innerHTML = scoreHtml(); } });
  }

  /* ───────── Marcador de aciertos ───────── */
  let resAt = 0;
  async function resolveAll() {
    const open = S.log.filter(x => x.st === 'wait' || x.st === 'live'); if (!open.length || Date.now() - resAt < 6e4) return false; resAt = Date.now(); let ch = false; const mem = {};
    for (const x of open.slice(0, 30)) { try { const tf = T.fineTf(Date.now() - x.at, x.tf), k = x.key + '|' + tf, cs = mem[k] || (mem[k] = await H().candles(x.key, tf, 1000)), r = T.resolve(x, cs); if (r && r.st !== x.st) { x.st = r.st; if (r.end) x.end = r.end; ch = true; } } catch {} }
    if (ch) save(); return ch;
  }
  function scoreHtml() {
    const s = T.stats(S.log), ST = {win: ['Acertó', 'up'], loss: ['Falló', 'dn'], exp: ['Venció', ''], live: ['En curso', ''], wait: ['Esperando', ''], na: ['Sin datos', '']};
    if (!S.log.length) return '<p class="tc-empty">Cada plan que te dé la IA se apunta aquí y se revisa solo: si llegó al objetivo o tocó el stop. Así sabes cuánto confiar en ella y en qué monedas falla.</p>';
    const row = x => `<div class="tc-sr"><b>${esc(x.k)}</b><span>${x.w} de ${x.n}</span><div class="tc-bar sm"><i style="width:${Math.round(x.wr * 100)}%"></i></div><em class="${x.r >= 0 ? 'up' : 'dn'}">${x.r >= 0 ? '+' : '−'}${Math.abs(x.r).toFixed(1)}R</em></div>`;
    return `<div class="tc-kpi"><div><b>${s.n ? Math.round(s.wr * 100) + '%' : '—'}</b><small>${s.w} de ${s.n} aciertos</small></div><div><b class="${s.r >= 0 ? 'up' : 'dn'}">${s.n ? (s.r >= 0 ? '+' : '−') + Math.abs(s.r).toFixed(1) + 'R' : '—'}</b><small>resultado total</small></div><div><b>${s.open}</b><small>abiertos</small></div></div>
      <p class="aiv-dim">${s.n < 20 ? `Con ${s.n} ${s.n === 1 ? 'resultado' : 'resultados'} todavía es pronto para confiar en el porcentaje. ` : ''}1R es lo que arriesgabas en cada plan. Sin comisiones.</p>
      ${s.coins.length ? '<h4 class="tc-h">Por moneda</h4>' + s.coins.slice(0, 8).map(row).join('') : ''}${s.tfs.length > 1 ? '<h4 class="tc-h">Por temporalidad</h4>' + s.tfs.map(row).join('') : ''}
      <h4 class="tc-h">Últimos planes</h4>${S.log.slice(0, 25).map(x => `<div class="tc-lr"><span><b>${esc(x.b)}</b> ${x.side > 0 ? 'Long' : 'Short'} · ${esc(x.tf)}<small>${when(x.at)} · entrada ${H().fmt(x.e)}</small></span><em class="${(ST[x.st] || ST.na)[1]}">${(ST[x.st] || ST.na)[0]}</em></div>`).join('')}`;
  }

  /* ───────── Repaso de trades cerrados ───────── */
  const planList = () => [...H().boxes(), ...S.log.map(x => ({b: x.b, side: x.side, e: x.e, s: x.s, t: x.t, at: x.at, src: 'ia'}))], usd = v => (v < 0 ? '−' : '+') + '$' + Math.abs(v).toFixed(2);
  async function paintRev() {
    const L = window.CCTLens, X1 = window.CCTExchange; if (!L || !X1 || !X1.connected()) { const b = $('#tcList', root); if (b) b.innerHTML = '<p class="tc-empty">Conecta tu exchange en Nexus Lens para repasar tus trades cerrados.</p>'; return; }
    await within(L.ensure(), 9000, null); if (view !== 'rev' || !onScreen()) return; const tr = L.trades().slice(0, 30), b = $('#tcList', root), pl = planList();
    b.innerHTML = tr.length ? `<p class="aiv-dim">Compara lo que planeaste con lo que hiciste. El plan sale de tu caja Long/Short o del chat.</p>` + tr.map(t => { const k = L.keyOf(t), r = S.rev[k], has = !!T.matchPlan(t, pl); return `<div class="tc-tr"><button type="button" data-tc="rev" data-id="${esc(k)}" aria-expanded="${revOpen === k}"><span><b>${esc(t.sym)}</b> ${t.side === 'long' ? 'Long' : t.side === 'short' ? 'Short' : ''}<small>${when(t.ts)} · ${r && !r.none ? 'repasado' : has ? 'con plan' : 'sin plan guardado'}</small></span><em class="${t.pnl >= 0 ? 'up' : 'dn'}">${usd(t.pnl)}</em></button>${revOpen === k ? `<div class="tc-rv" id="tcRv">${revHtml(r, k)}</div>` : ''}</div>`; }).join('') : '<p class="tc-empty">Todavía no hay trades cerrados para repasar.</p>';
  }
  const revHtml = (r, k) => !r ? '<p class="tc-think"><i></i><i></i><i></i></p>' : r.none ? `<p>${esc(r.t)}</p>` : `<p><b>${esc(r.t)}</b></p>${r.later ? `<p>${esc(r.later)}</p>` : ''}<p class="tc-les"><small>Lección</small>${esc(r.l)}</p><button type="button" class="aiv-mini" data-tc="note" data-id="${esc(k)}" ${r.sv ? 'disabled' : ''}>${r.sv ? 'Guardada en Nexus Lens' : 'Guardar en Nexus Lens'}</button>`;
  async function review(k) {
    revOpen = k; view = 'rev'; paint(); const L = window.CCTLens; await within(L.ensure(), 9000, null); const t = L.trades().find(x => L.keyOf(x) === k); if (!t) { H().toast('No encontré ese trade'); return; } let r = S.rev[k]; if (r && !r.none) { await paintRev(); return; }
    const p = T.matchPlan(t, planList()); if (!p) r = {none: 1, t: 'No encontré un plan de antes de este trade. Dibuja tu caja Long/Short (o pide el plan en el chat) antes de entrar y el siguiente sí se podrá comparar.', at: Date.now()};
    else if (!Number.isFinite(t.exit)) r = {none: 1, t: 'Tu exchange no mandó el precio de salida de este trade, así que no se puede comparar con el plan.', at: Date.now()};
    else {
      let after = []; try { after = await within(H().candles(t.sym + 'USDT', T.fineTf(Date.now() - t.ts, '1h'), 1000), 9000, []); } catch {} const v = T.review(t, p, after, H().fmt), f = H().fmt; let l = v.lesson;
      try { const a = await X.callLLM([{role: 'system', content: 'Eres un coach de trading. Con los datos del trade, escribe UNA sola lección práctica en español: máximo 2 frases y 35 palabras, directa, sin saludo, sin listas, sin markdown. No inventes datos ni motivos que no estén. No regañes.'}, {role: 'user', content: `Trade: ${t.sym} ${t.side}. Resultado ${usd(t.pnl)}. Salida ${f(t.exit)}. Plan: entrada ${f(p.e)}, stop ${f(p.s)}, objetivo ${f(p.t)}. Comparación: ${v.t} ${v.later}\nLección sugerida por la app (mejórala sin contradecirla): ${v.lesson}`}], {maxTokens: 160, timeout: 25000}, null); const x = String(a.text || '').replace(/[*#_`]/g, '').trim(); if (x.length > 15 && x.length < 420) l = x; } catch {}
      r = {t: v.t, later: v.later, l, k: v.k, r: v.r, at: Date.now()};
    }
    S.rev[k] = r; save(); if (view === 'rev' && onScreen()) paintRev();
  }

  /* ───────── Botones ───────── */
  const msgOf = id => cur && cur.msgs.find(m => m.id === id);
  async function act(a, id, btn) {
    const m = msgOf(id); if (!m || btn.disabled) return; const p = m.p, h = H(), f = h.fmt; btn.disabled = true;
    try {
      if (a === 'alr' || a === 'als') { const w = m.w, v = a === 'alr' ? w.res : w.sup, al = h.alert(w.key, v, `${a === 'alr' ? 'Llegó a la resistencia' : 'Llegó al soporte'} que marcó el chat: vuelve a revisar`, w.px); if (al) { h.toast(`Alerta en ${f(v)}`); btn.lastChild.textContent = 'Alerta puesta'; return; } btn.disabled = false; return; }
      let last = null; try { const c = await h.candles(p.key, p.tf, 100); last = c[c.length - 1].c; } catch {}
      if (a === 'size') { if (p.key !== h.key() && !(await h.open(p.key, p.tf))) { h.toast('No pude abrir esa moneda'); btn.disabled = false; return; } h.risk(p); btn.disabled = false; return; }
      const over = last != null && (p.side > 0 ? last <= p.s : last >= p.s) ? 'el precio ya pasó el stop' : last != null && (p.side > 0 ? last >= p.t : last <= p.t) ? 'el precio ya llegó al objetivo' : '';
      if (over && a !== 'draw') { h.toast(`Este plan ya terminó: ${over}. Pide uno nuevo.`); btn.disabled = false; return; }
      if (a === 'inv') { const al = h.alert(p.key, p.s, `Se invalidó el plan ${p.side > 0 ? 'long' : 'short'} del chat`, last != null ? last : p.e); if (al) { h.toast(`Alerta en ${f(p.s)}: si llega ahí, el plan ya no vale`); btn.lastChild.textContent = 'Alerta puesta'; return; } btn.disabled = false; return; }
      const r = await h.draw(p, p.key, p.tf, a === 'watch'); if (!r) { h.toast('No pude abrir esa moneda'); btn.disabled = false; return; }
      if (a === 'watch') { p.wt = 1; cur.at = Date.now(); save(); btn.lastChild.textContent = 'Vigilando'; h.toast(r.off ? 'Plan dibujado, pero tienes apagados los avisos de caja inteligente (Configuración › Avisos)' : r.push ? 'Vigilando: te aviso en la entrada, el objetivo o el stop, aunque cierres la app' : 'Vigilando con la app abierta. Para avisos con la app cerrada, activa las notificaciones'); }
      else { h.toast('Plan dibujado en tu gráfico'); btn.disabled = false; } h.show();
    } catch (e) { btn.disabled = false; h.toast('No se pudo: ' + String(e && e.message || e).slice(0, 80)); }
  }
  async function sim() { // sin IA: puro cálculo
    if (busy) return; if (!cur) cur = newConv(); const cv = cur; if (!S.convs.includes(cv)) S.convs.unshift(cv); if (cv.key === H().key()) cv.tf = H().tf(); busy = true; cv.msgs.push({r: 'u', t: '¿Qué pasó las otras veces?', at: Date.now(), id: rid()}); if (!cv.title) cv.title = '¿Qué pasó las otras veces?'; cv.at = Date.now(); paint();
    const el = document.createElement('div'); el.className = 'aiv-msg bot typing'; el.innerHTML = '<p class="tc-think"><i></i><i></i><i></i></p>'; $('#tcLog', root).appendChild(el); bottom(); await new Promise(r => setTimeout(r, 30));
    let m; try { const s = await within(getSim(cv.key, cv.tf), 30000, null); m = s ? {r: 'a', t: T.similarText(s, cv.tf), sim: s} : {r: 'a', t: 'No hay suficiente historial de esta moneda en esta temporalidad para comparar en serio. Prueba en 1h o 4h.'}; } catch { m = {r: 'a', err: 1, t: 'No pude bajar el historial. Inténtalo de nuevo.'}; }
    busy = false; cv.msgs.push(Object.assign(m, {at: Date.now(), id: rid()})); cv.at = Date.now(); save(); if (cur === cv && view === 'chat' && onScreen()) paint();
  }
  function click(e) {
    const b = e.target.closest('[data-tc]'); if (!b || !root || !root.contains(b)) return; e.stopPropagation(); const a = b.dataset.tc, id = b.dataset.id;
    if (a === 'back') { if (view !== 'chat') { view = 'chat'; paint(); } else leave(); }
    else if (a === 'list') { view = 'convs'; pull(); paint(); } else if (a === 'tab') { view = b.dataset.v; revOpen = ''; paint(); } else if (a === 'new') { if (busy) return; cur = newConv(); atts = []; view = 'chat'; paint(); }
    else if (a === 'open') { if (busy) return; cur = S.convs.find(c => c.id === id) || cur; view = 'chat'; paint(); } else if (a === 'del') { if (!confirm('¿Borrar esta plática en todos tus dispositivos?')) return; S.del[id] = Date.now(); S.convs = S.convs.filter(c => c.id !== id); if (cur && cur.id === id) cur = null; save(); paint(); }
    else if (a === 'goto') { b.disabled = true; H().open(cur.key, cur.tf).then(() => paint()); }
    else if (a === 'analyze') ask('', {analyze: true, noImg: true}); else if (a === 'q') ask(b.dataset.q); else if (a === 'sim') sim(); else if (a === 'retry') retry(id);
    else if (a === 'clip') $('#tcFile', root).click(); else if (a === 'unclip') { atts.splice(+b.dataset.i, 1); paintAtts(); }
    else if (a === 'rev') { if (revOpen === id) { revOpen = ''; paintRev(); } else review(id); } else if (a === 'note') { const r = S.rev[id]; if (r && !r.sv) { window.CCTLens.addNote(id, 'Lección: ' + r.l); r.sv = 1; r.at = Date.now(); save(); b.disabled = true; b.textContent = 'Guardada en Nexus Lens'; } }
    else act(a, id, b);
  }
  function leave() { X.home(); }
  function mount(el, x) {
    X = x; if (root !== el) { root = el;
      el.addEventListener('click', click);
      el.addEventListener('submit', e => { if (e.target.id !== 'tcForm') return; e.preventDefault(); e.stopPropagation(); if (busy) { if (ctl) ctl.abort(); return; } const i = $('#tcIn', root), v = i.value; if (!v.trim() && !atts.length) return; i.value = ''; ask(v); });
      el.addEventListener('keydown', e => { if (e.target.id === 'tcIn' && e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); if (!busy) $('#tcForm', root).requestSubmit(); } });
      el.addEventListener('input', e => { if (e.target.id === 'tcIn') grow(e.target); });
      el.addEventListener('change', e => { if (e.target.id === 'tcFile') { const f = [...e.target.files]; e.target.value = ''; addFiles(f); } else if (e.target.id === 'tcUse') useChart = e.target.checked; });
      el.addEventListener('paste', e => { if (view !== 'chat' || !$('#tcWrap', root)) return; const f = [...((e.clipboardData && e.clipboardData.files) || [])]; if (f.some(q => /^image\//.test(q.type))) { e.preventDefault(); addFiles(f); } });
      el.addEventListener('dragover', e => { if ($('#tcIn', root)) e.preventDefault(); }); el.addEventListener('drop', e => { if (!$('#tcIn', root)) return; e.preventDefault(); addFiles(e.dataTransfer.files); });
      setInterval(() => { if (!onScreen() || document.hidden) return; const h = here(), k = h.key + '|' + h.tf; if (view === 'chat' && k !== seenKey && !busy) paint(); if (++tick % 30 === 0) pull(); }, 1500);
      document.addEventListener('visibilitychange', () => { if (document.hidden) { if (pushT) push(); } else if (onScreen()) pull(); }); }
    guard(); const h = here(), last = S.convs.find(c => c.key === h.key && c.msgs.length && Date.now() - c.at < 12 * 36e5); if (!busy && (!cur || !cur.msgs.length || cur.key !== h.key)) cur = last || newConv(); view = x.view || 'chat'; revOpen = ''; paint(); pull(); setTimeout(resolveAll, 1500);
  }
  window.CCTAIChat = {mount, ask: (q, extra) => { if (busy) { H().toast('Espera a que termine la respuesta anterior'); return; } cur = newConv(); atts = []; ask(q, {extra, noImg: true}); }, review, _: {merge, pack, state: () => S, push, pull, resolveAll: () => { resAt = 0; return resolveAll(); }}};
})();
