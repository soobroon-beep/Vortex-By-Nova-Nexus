/* VORTEX · Ajustes de Atlas: su propia ventana. De lo sencillo a lo fino: estilo de un toque → IA → qué se ve → secciones plegadas con los números.
   Cada cambio se ve y se guarda al momento (no hay «Aceptar» que se pueda olvidar); «Deshacer cambios» regresa a como estaba al abrir.
   Los valores se leen y escriben SIEMPRE por CCT_atlasHost: aquí no se guarda ninguna copia del indicador (la sincronización lo reemplaza por dentro). */
(function (root) {
  'use strict';
  /* ── Estilos de un toque. «Medio» = lo de fábrica (vacío). Solo aspecto: nunca SL, TP, distancias ni señales ── */
  const PRE = {
    est: {minimo: {vx_ew1: 1.7, vx_ew2: .9, vx_eal: 75, vx_eop: 0, vx_eni: 0, vx_ebr: 0, vx_eet: false}, suave: {vx_ew1: 2, vx_ew2: 1.2, vx_eal: 80, vx_eop: 50, vx_eni: 40, vx_ebr: 30}, medio: {}, intenso: {vx_ew1: 3.4, vx_ew2: 2.3, vx_eop: 170, vx_eni: 160, vx_ebr: 170}},
    rev: {minimo: {vx_rw2: 1, vx_rw1: 0, vx_ral: 45, vx_rop: 20, vx_rbr: 0, vx_ret: false}, suave: {vx_rw2: 1.4, vx_rw1: .6, vx_ral: 65, vx_rop: 50, vx_rbr: 30}, medio: {}, intenso: {vx_rw2: 2.8, vx_rw1: 1.4, vx_rop: 170, vx_rbr: 170}},
    ter: {minimo: {vx_tint: 40, vx_tw: .6, vx_prev: false, vx_h4: false}, suave: {vx_tint: 65, vx_tw: .8}, medio: {}, intenso: {vx_tint: 160, vx_tw: 1.5}},
    zon: {minimo: {vx_int: 'Suave', vx_rec: 'Chico'}, suave: {vx_int: 'Suave'}, medio: {}, intenso: {vx_int: 'Intensa'}}};
  const LV = [['minimo', 'Minimalista', 'Solo las líneas'], ['suave', 'Suave', 'Colores ligeros'], ['medio', 'Medio', 'Como viene'], ['intenso', 'Intenso', 'Más fuerza']];
  const keysOf = p => [...new Set(Object.values(PRE[p]).flatMap(o => Object.keys(o)))];
  /* valores completos de un nivel: lo que el nivel no menciona regresa a fábrica (undefined) */
  const patch = (p, lv) => { const o = {}; for (const k of keysOf(p)) o[k] = PRE[p][lv][k]; return o; };
  const same = (a, b) => typeof b === 'number' ? Math.abs(+a - b) < 1e-9 : a === b;
  const levelOf = (p, get, def) => { const l = LV.find(([lv]) => keysOf(p).every(k => same(get(k), PRE[p][lv][k] === undefined ? def(k) : PRE[p][lv][k]))); return l ? l[0] : ''; };
  const allLevel = (get, def) => { const l = Object.keys(PRE).map(p => levelOf(p, get, def)); return l.every(x => x && x === l[0]) ? l[0] : ''; };
  const api = {PRE, LV, keysOf, patch, levelOf, allLevel};
  if (typeof module === 'object' && module.exports) { module.exports = api; return; }

  const doc = document, H = () => root.CCT_atlasHost, A = () => root.CCTAtlas, L = () => root.CCTLLM, esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const hx = v => /^#[0-9a-f]{6}/i.test(v || '') ? v.slice(0, 7) : '#8c9dbd';
  let el = null, items = [], by = new Map(), was = null, openS = new Set(), key = {open: false, busy: false, msg: '', ok: true, prov: ''}, pine = [];
  const def = k => (by.get(k) || {}).def, get = k => { const v = (H().inputs() || {})[k]; return v === undefined ? def(k) : v; };
  function set(o, quiet) { const n = {}; for (const k of Object.keys(o)) n[k] = o[k] === undefined || same(o[k], def(k)) ? undefined : o[k]; H().setInputs(n, quiet); if (A()) A().refresh(); foot(); }

  /* ── Piezas ── */
  const I = {x: 'M6 6l12 12M18 6 6 18', ch: 'm6 9 6 6 6-6', ia: 'M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9zM19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z', est: 'M3 17c4 0 5-9 9-9s5 4 9-3M3 21c4 0 5-9 9-9s5 4 9-3', rev: 'M3 6c5 5 13 5 18 0M3 18c5-5 13-5 18 0', ter: 'M4 16 16 4M8 20 20 8', zon: 'M4 5h16v5H4zM4 15h16v4H4z', sl: 'M4 7h16M4 12h10M4 17h13', st: 'M5 12l4 4L19 6', av: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.5v5M9 14.5v5', key: 'M2.586 17.414A2 2 0 0 0 2 18.828V21a1 1 0 0 0 1 1h3a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h1a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h.172a2 2 0 0 0 1.414-.586l.814-.814a6.5 6.5 0 1 0-4-4zM16.5 7.5h.01'};
  const ic = (k, c = '') => `<svg class="${c}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${I[k]}"/></svg>`;
  /* miniatura del gráfico con ese estilo, en los colores que él tiene puestos */
  function mini(lv) {
    const e = Object.assign({vx_ew1: 2.7, vx_ew2: 1.8, vx_eal: 100, vx_eop: 100, vx_eni: 100}, PRE.est[lv]), v = Object.assign({vx_rw2: 2.1, vx_rw1: 1, vx_ral: 100, vx_rop: 100}, PRE.rev[lv]), c = hx(get('vx_ec1')), q = hx(get('vx_rc1')), F = 'M0 47C18 46 24 33 40 32S62 24 80 14', S = 'C62 32 56 40 40 41S18 54 0 55';
    const vel = [[6, 40, 9, 1], [15, 36, 8, 1], [24, 29, 9, 1], [33, 25, 7, 0], [42, 22, 8, 1], [51, 19, 7, 0], [60, 13, 9, 1], [69, 7, 8, 1]];
    return `<svg class="ac-mini" viewBox="0 0 80 60" preserveAspectRatio="none" aria-hidden="true"><path d="M0 14C24 16 50 8 80-3V-9C50 2 24 9 0 7Z" fill="${q}" fill-opacity="${.3 * v.vx_rop / 100}"/>${v.vx_rw1 ? `<path d="M0 14C24 16 50 8 80-3" fill="none" stroke="${q}" stroke-opacity="${.5 * v.vx_ral / 100}" stroke-width="${v.vx_rw1 * .7}"/>` : ''}<path d="M0 7C24 9 50 2 80-9" fill="none" stroke="${q}" stroke-opacity="${v.vx_ral / 100}" stroke-width="${v.vx_rw2 * .8}"/>
      <path d="${F}V22${S}Z" fill="${c}" fill-opacity="${Math.min(.6, .26 * e.vx_eop / 100)}"/><path d="${F}V4C62 14 56 22 40 22S18 36 0 37Z" fill="${c}" fill-opacity="${Math.min(.4, .15 * e.vx_eni / 100)}"/><path d="M0 55C18 54 24 42 40 41S62 32 80 22" fill="none" stroke="${c}" stroke-opacity="${.75 * e.vx_eal / 100}" stroke-width="${e.vx_ew2 * .8}"/><path d="${F}" fill="none" stroke="${c}" stroke-opacity="${e.vx_eal / 100}" stroke-width="${e.vx_ew1 * .8}"/>${vel.map(([x, y, h, u]) => `<path d="M${x} ${y - 3}V${y + h + 3}" stroke="${u ? '#089981' : '#f23645'}" stroke-width=".8"/><rect x="${x - 2}" y="${y}" width="4" height="${h}" fill="${u ? '#089981' : '#f23645'}"/>`).join('')}</svg>`; }
  const sw = (k, t, s) => { const on = !!get(k); return `<label class="ac-sw"><span><b>${esc(t)}</b>${s ? `<small>${esc(s)}</small>` : ''}</span><input type="checkbox" role="switch" data-k="${k}" ${on ? 'checked' : ''}><i class="toggle" aria-hidden="true"></i></label>`; };
  const seg = (k, l, cur, attr = 'data-seg') => `<div class="ac-seg" role="radiogroup">${l.map(([v, t]) => `<button type="button" role="radio" aria-checked="${v === cur}" ${attr}="${k}" data-v="${esc(v)}">${esc(t)}</button>`).join('')}</div>`;
  const tip = i => i.tooltip ? `<button type="button" class="ac-i" data-tip="${esc(i.key)}" aria-label="Qué es ${esc(i.title)}">?</button>` : '';
  /* Color: la fila enseña solo el cuadrito; su opacidad (conOp) sale en la paleta */
  const paleta = (i, c, t) => { const o = i.conOp && by.get(i.conOp); return CCTOpa.swatch(o ? {v: get(o.key), min: o.min, max: o.max, c, label: String(o.title).replace(/\s*\(%\)$/, ''), attrs: `data-k="${o.key}"`} : {v: null, c}, `data-k="${i.key}" aria-label="${esc(t)}"`); };
  function field(i) {
    if (i.enPaleta) return '';
    const v = get(i.key), t = String(i.title || i.key).replace(/\s*\(%\)$/, '').replace(/\s*\((×\s*)?ATR\)$/, ''), u = /\(%\)|porcentaje/i.test(i.title || '') ? '%' : /ATR\)?$/.test(i.title || '') ? 'ATR' : /^Ancho/.test(i.title || '') ? 'px' : '', ch = !same(v, i.def) ? ' ch' : '';
    if (i.type === 'bool') return `<div class="ac-f">${sw(i.key, t).replace('</span><input', `</span>${tip(i)}<input`)}</div>`;
    if (i.type === 'color') return `<div class="ac-f${ch}"><span class="ac-l">${esc(t)}</span>${tip(i)}${paleta(i, hx(v), t)}</div>`;
    if (i.options && i.options.length) return i.options.length <= 3 && i.options.join('').length < 30 ? `<div class="ac-f${ch} col"><span class="ac-l">${esc(t)}${tip(i)}</span>${seg(i.key, i.options.map(o => [o, o]), v)}</div>` : `<div class="ac-f${ch}"><span class="ac-l">${esc(t)}</span>${tip(i)}<select data-k="${i.key}" aria-label="${esc(t)}">${i.options.map(o => `<option ${String(o) === String(v) ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select></div>`;
    if (i.type !== 'int' && i.type !== 'float') return `<div class="ac-f${ch}"><span class="ac-l">${esc(t)}</span>${tip(i)}<input type="text" data-k="${i.key}" value="${esc(v)}" aria-label="${esc(t)}"></div>`;
    const st = i.step || (i.type === 'int' ? 1 : .1), num = `<span class="ac-n"><input type="text" inputmode="decimal" data-k="${i.key}" data-n value="${esc(v)}" aria-label="${esc(t)}">${u ? `<em>${u}</em>` : ''}</span>`;
    return i.slide ? `<div class="ac-f${ch} col"><span class="ac-l">${esc(t)}${tip(i)}</span><span class="ac-r"><input type="range" min="${i.min}" max="${i.max}" step="${st}" value="${v}" data-k="${i.key}" data-s style="--p:${pct(i, v)}%" aria-label="${esc(t)}">${num}</span></div>`
      : `<div class="ac-f${ch}"><span class="ac-l">${esc(t)}</span>${tip(i)}<span class="ac-st"><button type="button" data-stp="${i.key}" data-d="-1" aria-label="Bajar ${esc(t)}">−</button>${num}<button type="button" data-stp="${i.key}" data-d="1" aria-label="Subir ${esc(t)}">+</button></span></div>`; }
  const pct = (i, v) => Math.max(0, Math.min(100, (v - i.min) / (i.max - i.min) * 100));

  /* ── Secciones ── */
  const MAIN = ['vx_est', 'vx_rev', 'vx_canal', 'vx_rango', 'vx_puertas', 'vx_tend', 'vx_metas', 'vx_limpio'];
  function secs() {
    const G = A().G, g = n => items.filter(i => i.group === n && !MAIN.includes(i.key)), tr = [...g(G.GT)], num = l => l.map(i => Object.assign({slide: true}, i)), sl = g(G.GL).filter(i => { const m = get('vx_slm'), p = get('vx_tpm') === 'Porcentaje'; return ({vx_slp: m === 'Porcentaje', vx_sla: m === 'ATR', vx_t1r: !p, vx_t2r: !p, vx_t1p: p, vx_t2p: p})[i.key] !== false; });
    const rest = items.filter(i => !Object.values(G).includes(i.group) || i.group === G.GT2 || (i.group === G.GE && !MAIN.includes(i.key)));
    return [['est', 'Estela doble', num(g(G.GD)), 'est'], ['rev', 'Bandas de reversión', num(g(G.GR)), 'rev'], ['ter', 'Canales y rangos', num(tr), 'ter'], ['zon', 'Zonas y señales', g(G.GA), 'zon'], ['sl', 'Stop loss y take profit', sl], ['st', 'Estrategia', g(G.GS)], ['av', 'Avanzado', rest]].filter(x => x[2].length); }
  const NAME = () => { const G = A().G; return {[G.GD]: 'est', [G.GR]: 'rev', [G.GT]: 'ter', [G.GA]: 'zon', [G.GL]: 'sl', [G.GS]: 'st'}; };
  function section([id, t, l, p]) {
    const on = openS.has(id), ch = l.filter(i => !same(get(i.key), i.def)).length, lv = p && levelOf(p, get, def), gs = [...new Set(l.map(i => i.group))];
    return `<section class="ac-sec${on ? ' on' : ''}" data-sec="${id}"><button type="button" class="ac-sh" data-tog="${id}" aria-expanded="${on}">${ic(id)}<b>${t}</b>${ch ? `<small>${ch === 1 ? '1 cambio' : ch + ' cambios'}</small>` : ''}${ic('ch', 'ac-ch')}</button>${on ? `<div class="ac-sb">${p ? seg(p, LV.map(x => [x[0], x[1] === 'Minimalista' ? 'Mínimo' : x[1]]), lv, 'data-lv') : ''}${id === 'av' ? gs.map(q => `${q ? `<h5>${esc(q)}</h5>` : ''}${l.filter(i => i.group === q).map(field).join('')}`).join('') + '<button type="button" class="ac-lk" data-vis>Elegir en qué temporalidades se muestra</button>' : l.map(field).join('')}${ch ? `<button type="button" class="ac-lk" data-rs="${id}">Restablecer esta sección</button>` : ''}</div>` : ''}</section>`; }

  /* ── IA ── */
  const own = () => { try { const o = L() && L().ownLoad(); return o && o.on ? o : null; } catch { return null; } }, prov = o => (((L() || {}).OWN || {})[o.provider] || {}).name || 'Tu IA';
  /* Lo incluido (una lectura por moneda y temporalidad) y lo que abre tu API key. La llave es una sola: la de «Tu IA» de Vortex; si ya está, Atlas la toma sola y aquí se puede apagar */
  const estado = () => { const x = A() && A().iaInfo && A().iaInfo(); return !x ? '' : `${x.sym} en ${x.tf}: ` + (x.busy ? 'leyendo ahora…' : x.at ? 'lista desde las ' + new Date(x.at).toLocaleTimeString('es', {hour: 'numeric', minute: '2-digit'}) : 'disponible'); };
  function ia() {
    const on = !!get('vx_ia'), o = own(), usa = get('vx_iaf') !== 'IA de Vortex', O = (L() && L().OWN) || {}, P = O[key.prov], st = estado();
    const form = `<div class="ac-form"><select data-prov aria-label="Proveedor"><option value="">Elige tu proveedor</option>${Object.entries(O).filter(([, v]) => !v.local).filter(([k]) => k !== 'custom').map(([k, v]) => `<option value="${k}" ${k === key.prov ? 'selected' : ''}>${esc(v.name)}</option>`).join('')}</select>${P ? `<input type="password" data-key autocomplete="off" spellcheck="false" placeholder="${esc(P.keyHint || 'Pega tu API key')}" aria-label="API key"><input type="text" data-model value="${esc(P.model || '')}" spellcheck="false" aria-label="Modelo"><button type="button" class="ac-pri" data-ksave ${key.busy ? 'disabled' : ''}>${key.busy ? 'Probando…' : 'Probar y conectar'}</button>` : ''}<button type="button" class="ac-lk" data-kop>${o ? 'Seguir con la que tengo' : 'Ahora no'}</button></div><p>Se guarda cifrada en tu cuenta y también la usará el resto de Vortex. El consumo te lo cobra tu proveedor.</p>`;
    const mia = key.open ? form : o ? `<div class="ac-key">${ic('st')}<span><b>${esc(prov(o))}</b><small>${esc(o.model)}</small></span><button type="button" class="ac-lk" data-kop>Cambiar</button></div><label class="ac-sw ac-use"><span><b>Usarla en Atlas</b><small>${usa ? 'Es la que ya configuraste en Vortex' : 'Conectada en Vortex, apagada aquí'}</small></span><input type="checkbox" role="switch" data-mia ${usa ? 'checked' : ''}><i class="toggle" aria-hidden="true"></i></label>` : '<button type="button" class="ac-pri ac-con" data-kop>Conectar mi API key</button>';
    return `<section class="ac-ia${on ? ' on' : ''}" data-sec="ia">${sw('vx_ia', 'Inteligencia artificial', on ? 'Te explica el gráfico en palabras claras' : 'Apagada. Las zonas y señales siguen igual')}${!on ? '' : `<div class="ac-iab"><div class="ac-pl">${ic('ia')}<div><b>Una lectura incluida por gráfico</b><p>La primera vez en el día que abres una moneda en una temporalidad, Atlas la analiza por ti. Si te vas y vuelves, tu lectura sigue ahí.</p><small data-ist ${st ? '' : 'hidden'}>${esc(st)}</small></div></div>
      <div class="ac-pl">${ic('key')}<div><b>Todo lo demás, con tu API key</b><p>Pregunta lo que quieras las veces que quieras, actualiza la lectura y analiza las noticias antes de entrar.</p>${mia}</div></div>${key.msg ? `<p class="ac-msg ${key.ok ? 'ok' : 'no'}" role="status">${esc(key.msg)}</p>` : ''}</div>`}</section>`; }
  const iaSync = () => { const e = el && el.querySelector('[data-ist]'), t = estado(); if (e) { e.textContent = t; e.hidden = !t; } };
  async function saveKey() {
    const k = el.querySelector('[data-key]'), m = el.querySelector('[data-model]'), P = L().OWN[key.prov], c = {on: true, provider: key.prov, key: k.value.trim(), model: (m.value.trim() || P.model), url: P.url || ''}; if (!c.key) { key.msg = 'Pega tu API key primero.'; key.ok = false; draw(); return; }
    key.busy = true; key.msg = ''; const b = el.querySelector('[data-ksave]'); b.disabled = true; b.textContent = 'Probando…';
    try { await L().ownTest(c); L().ownSave(c); doc.dispatchEvent(new CustomEvent('vx-ownai', {detail: c})); set({vx_iaf: undefined}); Object.assign(key, {open: false, prov: '', msg: 'Conectada. Ya puedes preguntarle a Atlas lo que quieras.', ok: true}); }
    catch (e) { key.ok = false; key.msg = 'No funcionó: ' + String((e && e.message) || e).split(c.key).join('•••').slice(0, 140) + '. Revisa la llave y el modelo.'; key.busy = false; b.disabled = false; b.textContent = 'Probar y conectar'; let q = el && el.querySelector('.ac-msg'); if (el && !q) { q = doc.createElement('p'); el.querySelector('.ac-iab').appendChild(q); } if (q) { q.className = 'ac-msg no'; q.setAttribute('role', 'status'); q.textContent = key.msg; } return; } // lo que escribió se queda
    key.busy = false; draw(); }

  /* ── Pintar ── */
  function draw() {
    if (!el) return; const b = el.querySelector('.ac-b'), y = b.scrollTop, lv = allLevel(get, def), vis = [['vx_est', 'Estela doble'], ['vx_rev', 'Reversión'], ['vx_canal', 'Canales'], ['vx_rango', 'Rangos'], ['vx_puertas', 'Zonas long y short'], ['vx_tend', 'Señales de tendencia'], ['vx_metas', 'Metas (TP)'], ['vx_limpio', 'Modo limpio']];
    b.innerHTML = `<section><h4>Estilo</h4><div class="ac-pre" role="radiogroup" aria-label="Estilo">${LV.map(([k, t, s]) => `<button type="button" role="radio" aria-checked="${k === lv}" data-all="${k}">${mini(k)}<b>${t}</b><small>${s}</small></button>`).join('')}</div>${lv ? '' : '<p class="ac-own">Ahora lo tienes a tu medida. Elegir un estilo cambia grosores y rellenos, no tus colores.</p>'}</section>
      ${ia()}<section><h4>Qué se ve</h4><div class="ac-vis">${vis.filter(x => by.has(x[0])).map(([k, t]) => `<button type="button" aria-pressed="${!!get(k)}" data-vk="${k}"><i class="toggle" aria-hidden="true"></i>${t}</button>`).join('')}</div></section><section class="ac-list"><h4>Personalizar</h4>${secs().map(section).join('')}</section>`;
    b.scrollTop = y; foot(); }
  function foot() { if (!el) return; const c = JSON.stringify(H().inputs() || {}) !== was; el.querySelector('[data-undo]').disabled = !c; el.querySelector('[data-reset]').disabled = !Object.keys(H().inputs() || {}).length; }
  function marks(t) { const f = t.closest('.ac-f'), i = by.get(t.dataset.k); if (f && i) f.classList.toggle('ch', !same(get(i.key), i.def)); }

  function onInput(e) {
    const t = e.target, k = t.dataset.k; if (!k) return; const i = by.get(k); if (!i) return;
    if (t.type === 'color') { set({[k]: t.value}, true); marks(t); if (e.type === 'change') el.querySelectorAll('.ac-pre .ac-mini').forEach((m, q) => { m.outerHTML = mini(LV[q][0]); }); return; }
    if (t.type === 'range') { const v = i.type === 'int' ? Math.round(+t.value) : +(+t.value).toFixed(3); set({[k]: v}, e.type !== 'change'); t.style.setProperty('--p', pct(i, v) + '%'); const n = t.parentNode.querySelector('[data-n]'); if (n) n.value = v; marks(t); if (e.type === 'change') soft(); return; }
    if (e.type !== 'change') return;
    if (t.type === 'checkbox') { set({[k]: t.checked}); if (k === 'vx_ia') key.msg = ''; draw(); return; }
    if (t.dataset.n !== undefined) { let v = CCTPrefs.num(t.value); if (!Number.isFinite(v)) { t.value = get(k); return; } if (i.min != null) v = Math.max(i.min, v); if (i.max != null) v = Math.min(i.max, v); v = i.type === 'int' ? Math.round(v) : v; set({[k]: v}); t.value = v; const g = t.closest('.ac-f').querySelector('[data-s]'); if (g) { g.value = v; g.style.setProperty('--p', pct(i, v) + '%'); } marks(t); soft(); return; } // sin repintar: el clic que sacó el foco no se pierde
    set({[k]: i.type === 'int' || i.type === 'float' ? +t.value : t.value}); draw(); }
  const soft = () => { const lv = allLevel(get, def); el.querySelectorAll('[data-all]').forEach(b => b.setAttribute('aria-checked', String(b.dataset.all === lv))); el.querySelectorAll('[data-lv]').forEach(b => b.setAttribute('aria-checked', String(b.dataset.v === levelOf(b.dataset.lv, get, def)))); };
  function onClick(e) {
    const b = e.target.closest('button'); if (!b || !el.contains(b)) return; const d = b.dataset;
    if (d.all) { let o = {}; for (const p of Object.keys(PRE)) Object.assign(o, patch(p, d.all)); set(o); draw(); }
    else if (d.lv) { set(patch(d.lv, d.v)); draw(); }
    else if (d.seg) { key.msg = ''; key.open = false; set({[d.seg]: d.v}); draw(); }
    else if (d.vk) { set({[d.vk]: !get(d.vk)}); draw(); }
    else if (d.tog) { openS.has(d.tog) ? openS.delete(d.tog) : openS.add(d.tog); draw(); if (openS.has(d.tog)) el.querySelector(`[data-sec=${d.tog}]`).scrollIntoView({block: 'nearest'}); const q = el.querySelector(`[data-tog=${d.tog}]`); if (q) q.focus({preventScroll: true}); }
    else if (d.stp) { const i = by.get(d.stp), st = i.step || (i.type === 'int' ? 1 : .1); let v = +(+get(i.key) + d.d * st).toFixed(6); if (i.min != null) v = Math.max(i.min, v); if (i.max != null) v = Math.min(i.max, v); set({[i.key]: v}, true); const f = b.closest('.ac-f'); f.querySelector('[data-n]').value = v; marks(f.querySelector('[data-n]')); }
    else if (d.tip) { const f = b.closest('.ac-f'), n = f.nextElementSibling; if (n && n.classList.contains('ac-tip')) n.remove(); else { const t = doc.createElement('p'); t.className = 'ac-tip'; t.textContent = by.get(d.tip).tooltip; f.after(t); } e.preventDefault(); }
    else if (d.rs) { const s = secs().find(x => x[0] === d.rs), o = {}; for (const i of s[2]) o[i.key] = undefined; if (d.rs === 'sl') for (const i of items) if (i.group === A().G.GL) o[i.key] = undefined; set(o); draw(); }
    else if (d.kop !== undefined) { key.open = !key.open; key.msg = ''; key.prov = ''; draw(); }
    else if (d.ksave !== undefined) saveKey();
    else if (d.vis !== undefined) { close(); H().visDialog(); }
    else if (d.undo !== undefined) { const a = JSON.parse(was), o = {}; for (const k of new Set([...Object.keys(H().inputs() || {}), ...Object.keys(a)])) o[k] = a[k]; H().setInputs(o); if (A()) A().refresh(); draw(); }
    else if (d.reset !== undefined) { const o = {}; for (const k of Object.keys(H().inputs() || {})) o[k] = undefined; H().setInputs(o); if (A()) A().refresh(); draw(); if (H().toast) H().toast('Atlas quedó como viene de fábrica. «Deshacer cambios» lo regresa'); }
    else if (d.x !== undefined) close(); }

  const POS = 'cct_atlas_cfg_pos';
  function drag(box, head) {
    const small = () => innerWidth <= 760; let p = null, off = {x: 0, y: 0}; try { off = Object.assign(off, JSON.parse(localStorage.getItem(POS) || '{}')); } catch {}
    const put = () => { if (small()) { box.style.transform = ''; return; } box.style.transform = ''; const r = box.getBoundingClientRect(); off.x = Math.max(8 - r.left, Math.min(innerWidth - 8 - r.right, off.x)); off.y = Math.max(8 - r.top, Math.min(innerHeight - 90 - r.top, off.y)); box.style.transform = `translate(${off.x}px,${off.y}px)`; }; put();
    head.addEventListener('pointerdown', e => { if (small() || e.button > 0 || e.target.closest('button')) return; p = {x: e.clientX - off.x, y: e.clientY - off.y}; head.setPointerCapture(e.pointerId); e.preventDefault(); });
    head.addEventListener('pointermove', e => { if (!p) return; off = {x: e.clientX - p.x, y: e.clientY - p.y}; box.style.transform = `translate(${off.x}px,${off.y}px)`; });
    const end = () => { if (!p) return; p = null; put(); try { localStorage.setItem(POS, JSON.stringify(off)); } catch {} }; head.addEventListener('pointerup', end); head.addEventListener('pointercancel', end); }
  const esck = e => { if (e.key === 'Escape' && el && !doc.querySelector('.cp-pop')) { e.stopPropagation(); close(); } };
  function close() { if (!el) return; const x = el; el = null; const f = x.contains(doc.activeElement) ? doc.activeElement : null; if (f) f.blur(); // un número a medio escribir se guarda
    x.classList.add('off'); setTimeout(() => x.remove(), 160); doc.removeEventListener('keydown', esck, true); if (root.CCTColorPick) CCTColorPick.close(); }
  function open(inputs) {
    if (inputs) pine = inputs; if (el) { draw(); return; } items = A().mix(pine).filter(i => i.key != null); by = new Map(items.map(i => [i.key, i])); was = JSON.stringify(H().inputs() || {}); key = {open: false, busy: false, msg: '', ok: true, prov: ''}; openS = new Set();
    el = doc.createElement('div'); el.className = 'ac-w'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Ajustes de Atlas');
    el.innerHTML = `<header class="ac-h"><span class="ac-lg">${ic('est')}</span><div><b>Atlas</b><small>Cada cambio se guarda solo</small></div><button type="button" class="ac-x" data-x aria-label="Cerrar">${ic('x')}</button></header><div class="ac-b"></div><footer class="ac-ft"><button type="button" class="ac-lk" data-reset>Restablecer todo</button><button type="button" class="ac-lk" data-undo>Deshacer cambios</button><button type="button" class="ac-pri" data-x>Listo</button></footer>`;
    doc.body.appendChild(el); for (const ev of ['input', 'change']) el.addEventListener(ev, onInput); el.addEventListener('click', onClick); el.addEventListener('change', e => { if (e.target.dataset.prov !== undefined) { key.prov = e.target.value; key.msg = ''; draw(); } if (e.target.dataset.mia !== undefined) { set({vx_iaf: e.target.checked ? undefined : 'IA de Vortex'}); key.msg = ''; draw(); } });
    el.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('[data-n]')) e.target.blur(); if (e.key === 'Enter' && e.target.matches('[data-key],[data-model]')) saveKey(); if (e.key !== 'Escape') e.stopPropagation(); }); for (const ev of ['keyup', 'keypress', 'wheel']) el.addEventListener(ev, e => e.stopPropagation(), {passive: true}); doc.addEventListener('keydown', esck, true);
    draw(); drag(el, el.querySelector('.ac-h')); }
  function go(group) { const id = NAME()[group] || group; if (!el || !id) return; if (id === 'ia') key.open = !own(); else openS.add(id); draw(); const s = el.querySelector(`[data-sec=${id}]`); if (s) s.scrollIntoView({block: 'start'}); }
  root.CCTAtlasCfg = Object.assign(api, {open, close, go, iaSync, on: () => !!el});
})(typeof window !== 'undefined' ? window : globalThis);
