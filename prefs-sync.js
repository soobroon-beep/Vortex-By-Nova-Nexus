/* VORTEX · Ajustes en tu cuenta (los que antes se quedaban solo en el dispositivo).
   Gráfico, indicadores, dibujos, bots, scripts, alertas, Tu IA, diario y exchange ya se guardan en tu cuenta por su lado;
   esto suma el resto: Nexus Pixel (reglas y personalización), Gravedad Cero (simulador), copia de la demo anterior, avisos de tus trades, libro de órdenes,
   filtros de Noticias, última herramienta de cada grupo, leyenda abierta/cerrada, posición de la cápsula del celular, Claudio local
   la configuración de la IA y el estilo de la app (Clásico, Minimal o Espacial). Cada cambio sube solo (users/<tú>/data/prefs) y en tus otros dispositivos se aplica al abrir VORTEX; Gravedad Cero, además, en vivo.
   Gana siempre el cambio más reciente de cada ajuste. */
(function () {
  'use strict';
  if (typeof window === 'undefined' || !window.localStorage || /[?&]pane=/.test(location.search)) return;
  const KEYS = ['cct_pixel_v1', 'cct_trade_v1', 'cct_trade_ui_v1', 'cct_tw_v1', 'cct_book_ui_v1', 'cct_news_filter', 'cct_news_tab', 'cct_railLast_v1', 'cct_legOpen_v1', 'cct_pill_pos_v1', 'cct_claudio_local_v1', 'cct_llm_v1', 'vx-style', 'vx-perf', 'cct_app_icon_v1', 'cct_bot_up_seen_v1', 'cct_sim_v1', 'cct_nov_gz', 'cct_nov_eco', 'vx_eco', 'cct_ai_pick', 'vx_atlas_av', 'vx_recap', 'cct_lang']; // el ícono de la app también es de tu cuenta (antes era del dispositivo y otra cuenta en el mismo navegador veía el tuyo)
  const SEAL = ['cct_llm_v1'], remBox = {}; // llevan claves de IA: viajan cifrados con la llave de tu cuenta (vault.js)
  const MERGE = {vx_recap: (l, r) => (window.CCTRecap ? CCTRecap.mergeStr(l, r) : r), // recuento del año: cada aparato su parte, se queda el mayor de cada número
    cct_sim_v1: (l, r) => (window.CCTSimEngine ? CCTSimEngine.mergeStr(l, r) : r),
    vx_atlas_av: (l, r) => { const p = s => { try { return JSON.parse(s) || {}; } catch { return {}; } }, a = p(l), b = p(r), d = (+a.at || 0) - (+b.at || 0); return d > 0 ? l : d < 0 ? r : !!a.on !== !!b.on ? (a.on ? l : r) : l > r ? l : r; }}; // avisos de Atlas: gana el último cambio (mismo resultado en los dos lados) // Gravedad Cero: dos aparatos pueden operar a la vez; se mezclan, ninguno pisa al otro
  const META = 'cct_prefs_at', MAX_VAL = 250000, LS = window.localStorage, t0 = Date.now();
  const C = () => window.CCTCloudPriv;
  let at = {}; try { at = JSON.parse(LS.getItem(META) || '{}') || {}; } catch {}
  const tellApp = ks => { try { window.dispatchEvent(new CustomEvent('cct-prefs', {detail: ks})); } catch {} };
  let applying = false, busy = false, pulled = false, timer = 0, uidSeen = '';
  const set0 = Storage.prototype.setItem, rem0 = Storage.prototype.removeItem;
  const mark = k => { at[k] = Date.now(); try { set0.call(LS, META, JSON.stringify(at)); } catch {} clearTimeout(timer); timer = setTimeout(push, MERGE[k] ? 400 : 2000); };
  Storage.prototype.setItem = function (k, v) { const mine = this === LS && !applying && KEYS.includes(k), same = mine && at[k] && LS.getItem(k) === String(v); set0.call(this, k, v); if (mine && !same) mark(k); }; // volver a guardar lo mismo no es un cambio (los avisos de trades lo hacen a cada rato)
  Storage.prototype.removeItem = function (k) { rem0.call(this, k); if (this === LS && !applying && KEYS.includes(k)) mark(k); };

  /* En vivo: lo que haces en Gravedad Cero en un aparato llega a los demás sin recargar. Solo las claves de MERGE; el resto se aplica al abrir. */
  let off = null, offUid = '', offAt = 0;
  function listen() {
    const c = C(); if (!c || !c.ready() || !c.watch) return; const uid = c.uid(); if (off && offUid === uid) return; if (off) { try { off(); } catch {} off = null; }
    if (Date.now() - offAt < 20000 && offUid === uid) return; offUid = uid; offAt = Date.now();
    try { off = c.watch('prefs', d => { if (pulled && c.uid() === uid && !window.__vxAcctSwitch) live(d); }, () => { off = null; }); } catch { off = null; }
  }
  function live(d) {
    const ra = (d && d.at) || {}, rv = (d && d.v) || {}, ch = []; let up = false;
    for (const k of Object.keys(MERGE)) { const r = rv[k], l = LS.getItem(k); if (!r || r === l) continue; const m = l ? MERGE[k](l, r) : r;
      if (m !== l) { set0.call(LS, k, m); ch.push(k); } if (m === r) at[k] = +ra[k] || Date.now(); else { at[k] = Math.max(Date.now(), (+ra[k] || 0) + 1); up = true; } }
    try { set0.call(LS, META, JSON.stringify(at)); } catch {} if (ch.length) tellApp(ch); if (up) { clearTimeout(timer); timer = setTimeout(push, 700 + Math.random() * 900); } // aquí había algo que allá falta
  }

  async function push() {
    clearTimeout(timer); const c = C(); if (!pulled || !c || !c.ready() || window.__vxAcctSwitch) return;
    const v = {}, a = {};
    for (const k of KEYS) { if (!at[k]) continue; let x = LS.getItem(k); if (x != null && x.length > MAX_VAL) continue;
      if (x && SEAL.includes(k)) { const V = window.CCTVault, b = V ? await V.seal(x) : null; if (!b) { const r = remBox[k]; if (r) { v[k] = r.box; a[k] = r.at; } continue; } x = b; } // ajustes con claves: solo CIFRADOS (si la bóveda no está lista, se suben después)
      v[k] = x; a[k] = at[k]; }
    try { const d = await c.get('prefs'), ra = (d && d.at) || {}, rv = (d && d.v) || {}; for (const k of Object.keys(MERGE)) if (v[k] && rv[k] && v[k] !== rv[k]) { const m = MERGE[k](v[k], rv[k]); a[k] = Math.max(+a[k] || 0, (+ra[k] || 0) + 1); v[k] = m; if (m !== LS.getItem(k)) { set0.call(LS, k, m); tellApp([k]); } at[k] = a[k]; }
      for (const k of Object.keys(ra)) if ((+ra[k] || 0) > (+a[k] || 0)) { a[k] = ra[k]; if (k in rv) v[k] = rv[k]; else delete v[k]; } } catch { timer = setTimeout(push, 15000); return; } // lo que otro aparato cambió después no se pisa con la copia vieja de este
    try { await c.set('prefs', {v, at: a, upd: Date.now()}); } catch (e) { clearTimeout(timer); timer = setTimeout(push, 15000); } // sin conexión: se reintenta
  }
  async function pull() {
    const c = C(); if (!c || !c.ready()) return;
    const uid = (c.uid && c.uid()) || 'x'; if (pulled && uid === uidSeen) return; uidSeen = uid;
    if (busy) return; busy = true;
    let d = null; try { d = await c.get('prefs'); } catch { return; } finally { busy = false; }
    pulled = true; const changed = [];
    let other = false; { let ow = ''; try { ow = LS.getItem('cct_prefs_uid') || ''; } catch {} if (ow && ow !== uid) { at = {}; other = true; } try { set0.call(LS, 'cct_prefs_uid', uid); } catch {} } // ajustes de otra cuenta en este navegador: gana lo de TU cuenta y no se suben a ella
    const ra = (d && d.at) || {}, rv = Object.assign({}, (d && d.v) || {}), skip = new Set();
    for (const k of SEAL) if (window.CCTVault && CCTVault.isBox(rv[k])) { remBox[k] = {box: rv[k], at: +ra[k] || 0}; const pt = await CCTVault.open(rv[k]); if (pt == null) skip.add(k); else rv[k] = pt; } // no se pudo abrir: ese ajuste se deja como está aquí
    applying = true;
    try { if (other) for (const k of KEYS) if (!(+ra[k] > 0) && LS.getItem(k) != null) { LS.removeItem(k); changed.push(k); } } catch {} // la personalización es POR CUENTA: lo que dejó la otra cuenta en este navegador no se hereda
    try { for (const k of KEYS) { if (skip.has(k)) continue; const t = +ra[k] || 0; if (MERGE[k] && !other && rv[k] && LS.getItem(k) && LS.getItem(k) !== rv[k]) { const m = MERGE[k](LS.getItem(k), rv[k]); if (m !== LS.getItem(k)) { LS.setItem(k, m); changed.push(k); } at[k] = m === rv[k] ? t : Math.max(t, at[k] || 0) + 1; continue; } if (t > (at[k] || 0)) { if ((rv[k] == null ? null : String(rv[k])) === LS.getItem(k)) { at[k] = t; continue; } if (rv[k] == null) LS.removeItem(k); else LS.setItem(k, rv[k]); at[k] = t; changed.push(k); } } }
    finally { applying = false; }
    try { set0.call(LS, META, JSON.stringify(at)); } catch {}
    listen();
    if (KEYS.some(k => !skip.has(k) && (at[k] || 0) > (+ra[k] || 0))) push(); // lo de este dispositivo que es más nuevo, a tu cuenta
    if (changed.length) tellApp(changed);
    if (changed.includes('vx-style') && window.VXTheme && window.VXTheme.refresh) window.VXTheme.refresh(); // el estilo se aplica al momento
    if (changed.includes('cct_app_icon_v1') && window.CCTAppIcons && CCTAppIcons.adopt) { applying = true; try { CCTAppIcons.adopt(LS.getItem('cct_app_icon_v1') || 'i01'); } finally { applying = false; } } // ícono de tu cuenta, sin pedirte «preparar instalación»
    if (changed.includes('vx-perf') && window.VXTheme && window.VXTheme.refreshPerf) window.VXTheme.refreshPerf(); // modo ligero/completo: al momento
    /* Nunca se recarga la app por un ajuste que llegó de otro aparato: se reiniciaba sola a medio abrir (en el celular, casi siempre después de usar la PC).
       Los módulos que guardan copia en memoria (Nexus Pixel y los avisos de tus trades) la vuelven a leer con el aviso «cct-prefs»; los demás leen lo guardado al momento. */
  }
  // Al abrir se revisa seguido, para aplicar lo de tu cuenta en cuanto la sesión esté lista.
  const early = setInterval(() => { if (pulled || Date.now() - t0 > 15000) { clearInterval(early); return; } pull(); }, 250);
  setInterval(() => { pull(); if (pulled) listen(); }, 3000); window.addEventListener('online', () => push());
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') push(); else if (pulled) { pulled = false; uidSeen = ''; pull(); } });
  window.addEventListener('pagehide', () => push());
  window.CCTPrefsSync = {push, pull, KEYS, quiet: (k, v) => set0.call(LS, k, v), note: mark, /* recap.js: guardar aquí sin subir, y avisar cuando toca subir */ waiting: () => !pulled && !!C() && (C().ready() || (!!LS.getItem('cct_last_uid') && Date.now() - t0 < 12000))}; // waiting: hay cuenta y todavía no llega lo suyo
})();
