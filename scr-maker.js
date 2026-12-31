/* VORTEX · Crear screener: cada quien arma el suyo (con sus palabras y la IA, con un indicador que ya marca señales o con sus reglas).
   Se guardan en tu cuenta (users/<tú>/data/screeners) y salen igual en todos tus dispositivos. El Screener de Nova Nexus es el de siempre y va por defecto.
   El cálculo vive en scr-core.js; la lista de monedas la pinta screener.js; los avisos con la app cerrada los manda scripts/scr-mine.js. */
(function () {
  'use strict';
  if (typeof window === 'undefined' || /[?&]pane=/.test(location.search)) return;
  const C = window.CCTScrCore, H = () => window.CCT_host, CP = () => window.CCTCloudPriv, can = f => !window.CCTPlans || CCTPlans.can(f); if (!C) return;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c])), clone = o => JSON.parse(JSON.stringify(o));

  /* ───────── Guardado por cuenta ───────── */
  const uid = () => { const c = CP(); return (c && c.uid && c.uid()) || ''; }, key = () => 'cct_scr_mine_v1' + (uid() ? '_' + uid() : '');
  let S = {items: [], sel: 'nova', selAt: 0}, who = null, pulled = '', pullAt = 0, pullBad = 0, dirty = false, timer = 0;
  const readL = () => { try { const v = JSON.parse(localStorage.getItem(key()) || '{}') || {}; return {items: C.merge(v.items, []), sel: String(v.sel || 'nova'), selAt: +v.selAt || 0, dirty: v.dirty === true}; } catch { return {items: [], sel: 'nova', selAt: 0}; } };
  const writeL = () => { try { localStorage.setItem(key(), JSON.stringify({items: S.items, sel: S.sel, selAt: S.selAt, dirty})); } catch {} };
  const own = () => { if (who !== uid()) { who = uid(); const v = readL(); S = {items: v.items, sel: v.sel, selAt: v.selAt}; dirty = !!v.dirty; pulled = ''; pullBad = 0; pullAt = 0; } return S; };
  const list = () => own().items.filter(x => !x.del).sort((a, b) => a.name.localeCompare(b.name, 'es', {numeric: true})), get = id => list().find(x => x.id === id) || null, cur = () => get(own().sel), wants = () => list().some(x => x.av.on), act = () => wants() || (list().length > 0 && !!(window.CCTRadar && CCTRadar.on()) && can('pixel')); // act: el servidor lee tus screeners (tus avisos o Nexus Pixel)
  let sentAct = null;
  /* Primera vez en el Screener (cuenta nueva): todavía no elige ni crea ninguno. 'wait' = su cuenta aún se está leyendo. El creador ya lo trae configurado. */
  const first = () => { own(); const c = CP(); if (S.selAt || list().length || (window.CCTPlans && CCTPlans.owner)) return false; if (!c || !c.ready()) return false; return pulled === uid() ? true : pullBad >= 2 ? false : 'wait'; };
  const tell = () => document.dispatchEvent(new CustomEvent('vx:scr'));
  async function push() {
    clearTimeout(timer); const c = CP(); if (!dirty || !c || !c.ready() || window.__vxAcctSwitch) return; if (pulled !== uid()) return pull();
    const u = uid(), snap = JSON.stringify(S); try { await c.set('screeners', {items: JSON.stringify(S.items), sel: S.sel, selAt: S.selAt, act: act(), upd: Date.now()}); sentAct = act(); if (u === uid() && snap === JSON.stringify(S)) { dirty = false; writeL(); } } catch { timer = setTimeout(push, 30000); } }
  async function pull(force) {
    own(); const c = CP(); if (!c || !c.ready() || (!force && pulled === uid() && Date.now() - pullAt < 6e4)) return; const u = uid(); pullAt = Date.now();
    let d; try { d = await c.get('screeners'); } catch { pullBad++; pullAt = 0; return; } if (u !== uid()) return; pullBad = 0; let r = []; try { r = JSON.parse((d && d.items) || '[]'); } catch {}
    own(); sentAct = !!(d && d.act); if (list().length && sentAct !== act()) dirty = true; const f0 = pulled !== u; pulled = u; const was = JSON.stringify([S.items, S.sel]); S.items = C.merge(S.items, r); if (d && +d.selAt > S.selAt) { S.sel = String(d.sel || 'nova'); S.selAt = +d.selAt; } if (JSON.stringify(S.items) !== JSON.stringify(C.merge(r, []))) dirty = true; writeL(); if (f0 || was !== JSON.stringify([S.items, S.sel])) tell(); push(); }
  document.addEventListener('vx:radar', () => { if (pulled && pulled === uid() && sentAct !== null && list().length && sentAct !== act()) { sentAct = act(); dirty = true; clearTimeout(timer); timer = setTimeout(push, 800); } }); // encendiste o apagaste a Pixel
  const change = () => { dirty = true; writeL(); clearTimeout(timer); timer = setTimeout(push, 800); tell(); };
  const setSel = id => { own(); if (S.sel === id && S.selAt) return; S.sel = id; S.selAt = Date.now(); change(); };
  function save(d) { own(); const n = C.norm(d); if (!n) return null; if (!n.id) { if (list().length >= C.MAX) return null; n.id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6); } n.at = Date.now(); S.items = S.items.filter(x => x.id !== n.id).concat(n); S.sel = n.id; S.selAt = n.at; change(); return n; }
  function del(id) { own(); S.items = S.items.filter(x => x.id !== id).concat({id, del: 1, at: Date.now()}); if (S.sel === id) { S.sel = 'nova'; S.selAt = Date.now(); } change(); }
  document.addEventListener('vx:account', () => { let n = 0; const t = setInterval(() => { own(); if (pulled === uid() || n++ > 20) clearInterval(t); else pull(true); }, 1000); tell(); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') push(); else pull(); });

  /* ───────── Ventana ───────── */
  const IC = d => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`, X = IC('<path d="M6 6l12 12M18 6 6 18"/>'), BACK = IC('<path d="m15 6-6 6 6 6"/>');
  let el = null, V = 'home', d = null, back = null, ai = null, ind = null, chk = null, chkT = 0, err = '';
  const tf0 = () => (window.CCTScreener && CCTScreener.tf()) || '1h';
  const blank = () => ({id: '', name: '', long: [], short: [], inputs: {}, av: {on: false, h1: true, h4: true}});
  function open(id) {
    if (!can('screener')) return; back = back || document.activeElement; err = ''; ai = {txt: '', ask: '', hist: [], busy: false}; ind = null; chk = null; const x = id && get(id); if (!x && list().length >= C.MAX) return H().toast(`Puedes guardar hasta ${C.MAX} screeners. Borra uno para crear otro.`);
    d = x ? clone(x) : blank(); V = x ? 'edit' : 'home';
    if (!el) { el = document.createElement('div'); el.className = 'ar-wrap sm-wrap'; el.innerHTML = '<div class="ar-panel" role="dialog" aria-modal="true" aria-label="Crear screener"><div class="ar-hd"><button type="button" class="ar-x sm-back" data-sm="back" aria-label="Atrás">' + BACK + '</button><h3></h3><button type="button" class="ar-x" data-sm="close" aria-label="Cerrar">' + X + '</button></div><div class="ar-b"></div><div class="sm-ft"></div></div>';
      el.addEventListener('click', onClick); el.addEventListener('change', onChange); el.addEventListener('input', onInput); document.body.appendChild(el); document.addEventListener('keydown', onKey, true); }
    draw(true); if (x) check(); }
  function close() { if (!el) return; el.remove(); el = null; clearTimeout(chkT); document.removeEventListener('keydown', onKey, true); if (back && back.isConnected) back.focus({preventScroll: true}); back = null; }
  const onKey = e => { if (e.key === 'Escape' && el && !document.querySelector('.vxa-back, .pl-ov:not([hidden])')) { e.stopPropagation(); close(); } };
  function go(v) { V = v; err = ''; draw(true); }
  function draw(top) {
    if (!el) return; const B = el.querySelector('.ar-b'), y = B.scrollTop, F = el.querySelector('.sm-ft'), v = {home: home, ai: aiV, ind: indV, edit: editV}[V](); el.querySelector('h3').textContent = v.t; el.querySelector('.sm-back').hidden = V === 'home' || (V === 'edit' && !!d.id); B.innerHTML = v.b; F.innerHTML = v.f || ''; F.hidden = !v.f; B.scrollTop = top ? 0 : y;
    if (top) { const f = B.querySelector('[data-sm-focus]') || el.querySelector('[data-sm=close]'); if (f && (f.tagName === 'BUTTON' || !matchMedia('(pointer: coarse)').matches)) f.focus({preventScroll: true}); } }
  const opt = (a, i, t, s, x) => `<button type="button" class="sm-opt" ${a}><span class="sm-ic">${IC(i)}</span><span><b>${t}</b><small>${s}</small></span>${x || ''}</button>`;
  function home() { const n = own().sel === 'nova' || !cur(); return {t: 'Crear screener', b: `<p class="ar-s">Elige cómo quieres encontrar tus monedas.</p>`
    + opt('data-sm="go" data-v="ai" data-scr-ai', '<path d="M4 5h16v11H9l-5 4z"/><path d="M8 9h8M8 12h5"/>', 'Díselo a la IA', 'Escribe qué quieres ver y ella arma las reglas')
    + opt('data-sm="go" data-v="ind"', '<path d="M4 17l5-6 4 3 7-8"/><circle cx="9" cy="11" r="1.7"/><circle cx="20" cy="6" r="1.7"/>', 'Usa un indicador', 'Uno tuyo o de VORTEX que ya marque señales')
    + opt('data-sm="rules"', '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>', 'Arma tus reglas', 'Elige las condiciones tú, una por una')
    + `<h4>Por defecto</h4>` + opt('data-sm="nova"', '<path d="M12 3l2.4 6.6L21 12l-6.6 2.4L12 21l-2.4-6.6L3 12l6.6-2.4z"/>', 'Screener de Nova Nexus', 'Las señales de siempre, sin configurar nada', n ? '<em>En uso</em>' : '')}; }

  /* IA */
  const EX = ['RSI abajo de 30 con volumen alto', 'Rompe el máximo de 20 velas con volumen', 'Arriba de la EMA 200 y el MACD cruza hacia arriba'];
  function aiV() { return {t: 'Díselo a la IA', b: `<p class="ar-s">${ai.ask ? esc(ai.ask) : '¿Qué monedas quieres encontrar?'}</p><textarea class="sm-ta" data-sm-f="ai" data-sm-focus rows="4" maxlength="800" aria-label="Qué quieres encontrar" placeholder="${ai.ask ? 'Tu respuesta' : 'Ej.: long cuando el precio cruza arriba de la EMA 100 con volumen, y short al revés'}">${esc(ai.txt)}</textarea>${ai.ask ? '' : `<div class="sm-ex">${EX.map(x => `<button type="button" data-sm="ex">${esc(x)}</button>`).join('')}</div>`}${err ? `<p class="sm-err" role="alert">${esc(err)}</p>` : ''}`, f: `<button type="button" class="sm-go" data-sm="ai" ${ai.busy ? 'disabled' : ''}>${ai.busy ? 'Armando las reglas…' : 'Crear reglas'}</button>`}; }
  async function askAI() {
    const t = ai.txt.trim(), A = ai; if (!t || A.busy) return; if (!can('aiLab')) return; A.busy = true; err = ''; draw(); A.hist.push({role: 'user', content: t}); let out = null, fail = '';
    try { for (let i = 0; i < 2 && !out; i++) { const r = await CCTLLM.chat([{role: 'system', content: C.SYS()}, ...A.hist.slice(-8)], {maxTokens: 1000, temperature: .1, timeout: 60000}); out = C.fromAI(r.text); A.hist.push({role: 'assistant', content: String(r.text).slice(0, 3000)}); if (!out) A.hist.push({role: 'user', content: 'Ese JSON no es válido. Devuelve solo el JSON con el esquema y las claves indicadas.'}); } }
    catch (e) { fail = 'La IA no respondió. ' + (CCTLLM.friendly ? CCTLLM.friendly(e) : '') + ' Puedes armar las reglas tú.'; }
    A.busy = false; if (!el || ai !== A || V !== 'ai') return;
    if (out && out.d) { d = Object.assign(out.d, {id: d.id, av: d.av}); V = 'edit'; draw(true); return check(); }
    if (out && out.ask) { A.ask = out.ask; A.txt = ''; } else err = fail || 'No pude convertirlo en reglas. Dilo con más detalle, por ejemplo qué indicador y qué valor.'; draw(true); }

  /* Indicador */
  const GN = {on: 'En tu gráfico', mine: 'Mis indicadores', nova: 'Nova Nexus', free: 'De VORTEX', com: 'Comunidad'}, nrm = t => String(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  function indList() {
    const q = nrm(ind.q || '').trim(), L = H().inds().filter(x => !q || nrm(x.name + ' ' + (x.by || '')).includes(q)), g = x => x.on ? 'on' : x.g, out = [];
    for (const k in GN) { let l = L.filter(x => g(x) === k); if (!l.length) continue; if (!q && (k === 'free' || k === 'com')) l = l.filter(x => x.sg); const n = q ? 40 : k === 'com' ? 12 : 30, more = l.length - n; out.push(`<h4>${GN[k]}</h4>` + l.slice(0, n).map(x => `<button type="button" class="sm-in" data-sm="pick" data-sid="${esc(x.sid)}" ${x.lock ? 'data-lock="1"' : ''}><span>${esc(x.name)}${x.by ? `<small>${esc(x.by)}</small>` : ''}</span>${x.lock ? '<em>Infinity</em>' : ''}</button>`).join('') + (more > 0 ? `<p class="ar-n">Hay ${more} más. Escribe su nombre para encontrarlos.</p>` : '')); }
    return out.join('') || '<p class="ar-n">No hay ninguno con ese nombre.</p>'; }
  function indV() {
    ind = ind || {q: ''}; const i = ind;
    if (!i.sid) return {t: 'Elige un indicador', b: `<input class="sm-q" type="search" data-sm-f="q" data-sm-focus placeholder="Buscar indicador" aria-label="Buscar indicador" value="${esc(i.q)}"><div class="sm-il">${indList()}</div>`};
    if (i.busy) return {t: i.name, b: '<p class="ar-s" role="status">Buscando sus señales…</p>'};
    if (!i.src) return {t: i.name, b: `<p class="ar-s">${esc(i.err)}</p>`, f: '<button type="button" class="sm-go" data-sm="repick">Elegir otro</button>'};
    const sel = (k, n) => `<label class="sm-f"><span>${n}</span><select data-sm-f="${k}"><option value="">No usar</option>${i.src.map(x => `<option value="${esc(x.src)}" ${i[k] === x.src ? 'selected' : ''}>${esc(x.label)}, ${x.count} ${x.count === 1 ? 'vez' : 'veces'}</option>`).join('')}</select></label>`;
    return {t: i.name, b: `<p class="ar-s">Esto es lo que marca. Dinos cuál es long y cuál es short.</p>${sel('buy', 'Long')}${sel('sell', 'Short')}<p class="ar-n">Contado en BTC ${esc(i.tf)}, en las últimas ${i.n} velas, con los ajustes que tiene ahora en tu gráfico.</p>${err ? `<p class="sm-err" role="alert">${esc(err)}</p>` : ''}`, f: '<button type="button" class="sm-go" data-sm="indok">Continuar</button>'}; }
  async function pick(sid) {
    const x = H().inds().find(q => q.sid === sid); if (!x) return; if (x.lock) { close(); if (window.CCTPlans) CCTPlans.open('infinity'); return; }
    const I = ind = {q: ind.q, sid, name: x.name, busy: true, tf: tf0(), inputs: H().indInputs(sid)}; draw(true);
    try { const cs = await H().klines('BTCUSDT', I.tf), r = await H().runInd(sid, I.inputs, 'BTCUSDT', I.tf, cs, 40000); if (!r || !r.ok) throw new Error('No se pudo calcular: ' + ((r && r.error && r.error.msg) || 'error desconocido')); I.n = cs.length;
      const s = window.CCTBotOpt.extractSources(r, cs.length).filter(q => q.kind === 'señal').sort((a, b) => a.count - b.count).slice(0, 60); if (!s.length) I.err = 'Este indicador no marcó ninguna señal de compra o venta en esas velas, así que no sirve para un screener. Elige otro o arma tus reglas.';
      else { I.src = s.map(({src, label, count, hint}) => ({src, label, count, hint})); const f = (re, no, h) => (I.src.find(q => re.test(q.label) && !no.test(q.label)) || I.src.find(q => q.hint === h && !no.test(q.label)) || {}).src || '', b = /compra|buy|long|alcista|bull|▲/i, v = /venta|vende|sell|short|bajista|bear|▼/i; I.buy = f(b, v, 'buy'); I.sell = f(v, b, 'sell'); if (I.sell === I.buy) I.sell = ''; } }
    catch (e) { I.err = String(e.message || e); } I.busy = false; if (el && ind === I && V === 'ind') draw(true); }
  function indOk() {
    const i = ind; if (!i.buy && !i.sell) { err = 'Elige al menos una señal.'; return draw(); } if (i.buy === i.sell) { err = 'Long y short no pueden ser la misma señal.'; return draw(); }
    const c = s => ({a: {k: 'user', sid: i.sid, src: s, sname: i.name, sl: i.src.find(x => x.src === s).label}, op: 'is'}); for (const [s, L] of [[i.buy, 'long'], [i.sell, 'short']]) if (s) { if (d[L].length >= C.MAX_COND) { err = `Máximo ${C.MAX_COND} condiciones por lado.`; return draw(); } d[L].push(c(s)); }
    d.inputs = Object.assign({}, d.inputs, {[i.sid]: i.inputs}); if (!d.name) d.name = i.name.replace(/^Nova Nexus© - /, '').slice(0, 40); ind = null; V = 'edit'; draw(true); check(); }

  /* Reglas */
  const P = window.CCTBotLab.OPERANDS, PN = {n: 'velas', d: 'desviación', f: 'rápida', s: 'lenta', g: 'señal'};
  const newOp = k => Object.assign({k}, (P[k] || {}).p || {}), defC = k => C.isSig({k}) ? {a: newOp(k), op: 'is'} : C.OPS[k][1] === 'osc' ? {a: newOp(k), op: k === 'rsi' ? 'lt' : 'gt', b: {k: 'num', v: C.OPS[k][3]}} : {a: newOp(k), op: 'gt', b: k === 'close' ? {k: 'ema', n: 100} : {k: 'close'}};
  function sel(o, path, side) { const G = {}; for (const [k, v] of Object.entries(C.OPS)) { if (side === 'b' && v[1] === 'sig') continue; if (C.PRO(k) && !can('novaNexus') && k !== o.k) continue; (G[v[2]] = G[v[2]] || []).push(`<option value="${k}" ${k === o.k ? 'selected' : ''}>${esc(v[0])}</option>`); }
    return `<span class="sm-op"><select data-sm-p="${path}" aria-label="${side === 'a' ? 'Qué se mide' : 'Con qué se compara'}">${side === 'b' ? `<option value="num" ${o.k === 'num' ? 'selected' : ''}>Un número</option>` : ''}${Object.entries(G).map(([g, l]) => `<optgroup label="${g}">${l.join('')}</optgroup>`).join('')}</select>${o.k === 'num' ? `<input type="number" step="any" inputmode="decimal" data-sm-n="${path}.v" value="${o.v}" aria-label="Número">` : Object.keys((P[o.k] || {}).p || {}).map(q => `<input type="number" min="1" max="500" step="${q === 'd' ? '0.1' : '1'}" inputmode="decimal" data-sm-n="${path}.${q}" value="${o[q]}" aria-label="${PN[q] || q}" title="${PN[q] || q}">`).join('')}</span>`; }
  const row = (c, L, i) => `<div class="sm-c">${c.a.k === 'user' ? `<span class="sm-us">${esc(C.condTxt(c))}</span>` : sel(c.a, `${L}.${i}.a`, 'a') + (c.op === 'is' ? '' : `<select data-sm-o="${L}.${i}" aria-label="Cómo se compara">${Object.entries(C.CMP).map(([k, n]) => `<option value="${k}" ${k === c.op ? 'selected' : ''}>${n}</option>`).join('')}</select>` + sel(c.b, `${L}.${i}.b`, 'b'))}<button type="button" class="ar-x" data-sm="rm" data-l="${L}" data-i="${i}" aria-label="Quitar condición">${X}</button></div>`;
  function editV() {
    const sw = (k, t, s, on) => `<label class="ar-sw"><span><b>${t}</b><small>${s}</small></span><input type="checkbox" role="switch" data-sm-av="${k}" ${on ? 'checked' : ''}><i class="toggle" aria-hidden="true"></i></label>`, side = (L, t) => `<div class="sm-s"><h4>${t}</h4>${d[L].map((c, i) => row(c, L, i)).join('')}${d[L].length < C.MAX_COND ? `<button type="button" class="sm-add" data-sm="add" data-l="${L}">Agregar condición</button>` : ''}${!d[L].length && C.mirror(d[L === 'long' ? 'short' : 'long']).length ? `<button type="button" class="sm-add" data-sm="mir" data-l="${L}">Hacerlo al revés del ${L === 'long' ? 'short' : 'long'}</button>` : ''}</div>`;
    const P0 = window.VortexPush, ready = !!(P0 && P0.on);
    return {t: d.id ? 'Editar screener' : 'Tu screener', b: `<label class="sm-f"><span>Nombre</span><input type="text" maxlength="40" data-sm-f="name" placeholder="Mi screener" value="${esc(d.name)}"></label><p class="ar-n">Una moneda sale cuando se cumplen todas las condiciones de un lado.</p>${side('long', 'Long')}${side('short', 'Short')}<button type="button" class="sm-add" data-sm="addind">Sumar la señal de un indicador</button><p class="ar-n sm-chk" role="status">${esc(chkTxt())}</p>
      <h4>Avisos</h4>${sw('on', 'Avisarme aunque la app esté cerrada', 'Cuando salga una señal nueva en las 50 criptos con más volumen', d.av.on)}${d.av.on ? sw('h1', 'Velas de 1h', 'Se revisa cada hora', d.av.h1) + sw('h4', 'Velas de 4h', 'Se revisa cada 4 horas', d.av.h4) + (ready ? '' : '<p class="ar-n">Falta encender las notificaciones de este dispositivo en Configuración, en Avisos.</p>') : ''}${err ? `<p class="sm-err" role="alert">${esc(err)}</p>` : ''}`,
      f: `${d.id ? '<button type="button" class="sm-del" data-sm="del">Borrar</button>' : ''}<button type="button" class="sm-go" data-sm="save">${d.id ? 'Guardar cambios' : 'Guardar y buscar'}</button>`}; }
  const times = n => n === 1 ? '1 vez' : n + ' veces';
  const chkTxt = () => !d.long.length && !d.short.length ? 'Agrega al menos una condición.' : !chk ? 'Probando tus reglas en BTC…' : chk.err ? chk.err : `Prueba en BTC ${chk.tf}, últimas ${chk.n} velas: ${[d.long.length ? `long ${times(chk.long)}` : '', d.short.length ? `short ${times(chk.short)}` : ''].filter(Boolean).join(', ')}.${chk.long + chk.short === 0 ? ' Es muy estricto: casi no va a dar señales.' : ''}`;
  let chkN = 0, chkC = null, runC = {};
  function check() { chk = null; clearTimeout(chkT); const n = ++chkN; paintChk(); chkT = setTimeout(async () => { const x = C.norm(d), tf = tf0(); if (!x || !el) return; let r;
    try { if (!chkC || chkC.tf !== tf || Date.now() - chkC.at > 12e4) { chkC = {tf, at: Date.now(), cs: await H().klines('BTCUSDT', tf)}; runC = {}; } const cs = chkC.cs, user = await C.userSeries(x, cs.length, (sid, inp) => { const k = sid + JSON.stringify(inp); return runC[k] = runC[k] || H().runInd(sid, inp, 'BTCUSDT', tf, cs, 40000); }); r = Object.assign({tf, n: cs.length}, C.count(cs, x, {nova: window.NovaNexus, user})); }
    catch (e) { r = {err: 'No se pudo probar: ' + String(e.message || e)}; runC = {}; } if (n === chkN && el) { chk = r; paintChk(); } }, 500); }
  const paintChk = () => { const e = el && el.querySelector('.sm-chk'); if (e) e.textContent = chkTxt(); };
  function doSave() {
    if (el.querySelector('.ar-b input:invalid')) { err = 'Revisa los números: hay uno fuera de rango.'; return draw(); } const n = C.norm(d); if (!n || n.long.length !== d.long.length || n.short.length !== d.short.length) { err = d.long.length + d.short.length ? 'Falta un número en una de las condiciones.' : 'Agrega al menos una condición.'; return draw(); }
    if (n.av.on && !n.av.h1 && !n.av.h4) { err = 'Elige al menos una temporalidad para los avisos.'; return draw(); } const nu = !d.id, r = save(n); if (!r) { err = `Puedes guardar hasta ${C.MAX} screeners.`; return draw(); }
    close(); H().toast(nu ? 'Screener guardado' : 'Cambios guardados'); if (window.VortexPush && VortexPush.sync) VortexPush.sync(true); }

  const at = p => p.split('.').reduce((o, k) => o[k], d);
  function onClick(e) {
    if (e.target === el) { if (V === 'home') close(); return; } const b = e.target.closest('[data-sm]'); if (!b) return; const a = b.dataset.sm, L = b.dataset.l;
    if (a === 'close') close(); else if (a === 'go') { if (b.dataset.v === 'ind') ind = null; go(b.dataset.v); } else if (a === 'back') { if (V === 'ind' && ind && ind.sid) { ind = {q: ind.q}; go('ind'); } else { const has = d.long.length || d.short.length; go(V !== 'edit' && has ? 'edit' : 'home'); if (V === 'home') { d = blank(); chk = null; } } }
    else if (a === 'rules') { d.long = [defC('close')]; go('edit'); check(); } else if (a === 'nova') { setSel('nova'); close(); }
    else if (a === 'ex') { ai.txt = b.textContent; draw(); } else if (a === 'ai') askAI(); else if (a === 'pick') pick(b.dataset.sid); else if (a === 'repick') { ind = {q: ind.q}; draw(true); } else if (a === 'indok') indOk();
    else if (a === 'add') { d[L].push(defC(d[L].length ? 'rsi' : 'close')); err = ''; draw(); check(); } else if (a === 'rm') { d[L].splice(+b.dataset.i, 1); draw(); check(); } else if (a === 'mir') { d[L] = C.mirror(d[L === 'long' ? 'short' : 'long']); draw(); check(); } else if (a === 'addind') { ind = null; go('ind'); }
    else if (a === 'save') doSave(); else if (a === 'del') { const id = d.id, yes = () => { del(id); close(); H().toast('Screener borrado'); if (window.VortexPush && VortexPush.sync) VortexPush.sync(true); }; if (window.CCT_ask) CCT_ask({title: '¿Borrar este screener?', text: `«${d.name}» se quita de tu cuenta y dejas de recibir sus avisos.`, ok: 'Borrar', danger: true, always: true}).then(y => { if (y) yes(); }); else if (confirm('¿Borrar este screener?')) yes(); } }
  function onChange(e) {
    const t = e.target, D = t.dataset; if (D.smP) { const [L, i, s] = D.smP.split('.'); if (s === 'a') d[L][i] = defC(t.value); else d[L][i].b = t.value === 'num' ? {k: 'num', v: (C.OPS[d[L][i].a.k] || [])[3] || 0} : newOp(t.value); draw(); check(); }
    else if (D.smO) { const [L, i] = D.smO.split('.'); d[L][i].op = t.value; check(); } else if (D.smAv) { d.av[D.smAv] = t.checked; draw(); } else if (D.smF === 'buy' || D.smF === 'sell') { ind[D.smF] = t.value; } }
  function onInput(e) {
    const t = e.target, D = t.dataset; if (D.smF === 'ai') ai.txt = t.value; else if (D.smF === 'name') d.name = t.value; else if (D.smF === 'q') { ind.q = t.value; el.querySelector('.sm-il').innerHTML = indList(); } else if (D.smN) { const k = D.smN.split('.'), q = k.pop(); at(k.join('.'))[q] = t.value === '' ? NaN : +t.value; check(); } }

  document.addEventListener('click', e => { if (e.target.closest('[data-scr-new]')) open(); else { const b = e.target.closest('[data-scr-edit]'); if (b) open(b.dataset.scrEdit); } });
  window.CCTScrMine = {first, max: C.MAX, list, get, /* ya se leyeron los de tu cuenta, y cuándo cambió el último */ sure: () => { own(); return !!uid() && pulled === uid(); }, at: () => own().items.reduce((a, x) => Math.max(a, +x.at || 0), 0), cur, sel: () => own().sel, setSel, save, del, pull, push, open, close, wants};
})();
