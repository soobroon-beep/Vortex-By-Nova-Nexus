/* VORTEX · Recuento del año: lo que se va juntando para el resumen de cada cuenta (al estilo de los recuentos de fin de año).
   Aquí solo se GUARDA y se SUMA; la presentación se hará aparte con CCTRecap.summary(año).
   - Solo con la sesión iniciada. Vive en los ajustes de la cuenta (prefs-sync.js, clave vx_recap): lo lee solo su dueño y se borra con la cuenta.
   - Nunca guarda montos, precios, saldos, textos ni nombres de scripts propios. El latido anónimo de vx-usage.js no lleva nada de esto.
   - Cada aparato escribe solo en su parte ({y: {2027: {aparato: {mapa: {clave: número}}}}}) y los números solo crecen: mezclar dos copias es quedarse
     con el mayor de cada uno, siempre con el mismo texto en los dos lados (si no, los aparatos se quedarían escribiendo sin parar).
   Mapas que se suman entre aparatos: d segundos por día (MMDD) · h por hora · s por moneda · t por temporalidad · n por indicador · w por sección ·
   e por estilo · k por tipo de aparato · c conteos (al alertas creadas, dr dibujos, ia preguntas, or órdenes enviadas, rp repeticiones, ec Ecos, op veces que abrió) ·
   q dibujos por herramienta · i segundos con la app a la vista sin tocarla.
   Mapas que ven varios aparatos a la vez (se toma el mayor, no la suma): af alertas que sonaron por día · rt trades reales por día, moneda y lado ·
   gn y gw operaciones cerradas y ganadas por día en Gravedad Cero. */
(function (root) {
  'use strict';
  const LS = 'vx_recap', CAP = {s: 150, n: 90, rt: 600, q: 90}, CAP0 = 400, MAX_DEV = 16, MAX_TXT = 220000, MAXV = 4e7;
  const MAPS = ['d', 'h', 's', 't', 'n', 'w', 'e', 'k', 'c', 'q', 'i', 'af', 'rt', 'gn', 'gw'], BOTH = new Set(['af', 'rt', 'gn', 'gw']);
  const okKey = k => /^[\w.@:~^=/-]{1,48}$/.test(k) && k !== '__proto__', p2 = n => String(n).padStart(2, '0');
  const mmdd = t => p2(t.getMonth() + 1) + p2(t.getDate());

  /* ───────── Cuentas puras (tests/recap.test.js) ───────── */
  function cleanMap(name, m) { // números enteros, claves válidas, las más grandes si son demasiadas, y siempre en el mismo orden
    let e = Object.keys(m || {}).filter(okKey).map(k => [k, Math.min(MAXV, Math.floor(+m[k]) || 0)]).filter(x => x[1] > 0); const cap = CAP[name] || CAP0;
    if (e.length > cap) e = e.sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, cap);
    return Object.fromEntries(e.sort((a, b) => (a[0] < b[0] ? -1 : 1)));
  }
  const secs = b => Object.values(b.d || {}).reduce((a, v) => a + v, 0);
  function san(o) {
    const y = {}, Y = (o && typeof o === 'object' && o.y) || {};
    for (const yr of Object.keys(Y).filter(k => /^20\d\d$/.test(k)).sort()) {
      let L = Object.keys(Y[yr] || {}).filter(k => /^[A-Za-z0-9]{6,32}$/.test(k)).sort().map(id => { const b = {}; for (const m of MAPS) { const c = cleanMap(m, (Y[yr][id] || {})[m]); if (Object.keys(c).length) b[m] = c; } return [id, b]; }).filter(x => Object.keys(x[1]).length);
      if (L.length > MAX_DEV) { const keep = new Set(L.slice().sort((a, b) => secs(b[1]) - secs(a[1]) || (a[0] < b[0] ? -1 : 1)).slice(0, MAX_DEV).map(x => x[0])); L = L.filter(x => keep.has(x[0])); }
      if (L.length) y[yr] = Object.fromEntries(L);
    }
    const out = {v: 1, y};
    while (JSON.stringify(out).length > MAX_TXT) { // tope de los ajustes de la cuenta: sale el aparato con menos uso del año más viejo
      const yr = Object.keys(y)[0], id = Object.keys(y[yr]).sort((a, b) => secs(y[yr][a]) - secs(y[yr][b]) || (a < b ? -1 : 1))[0]; delete y[yr][id]; if (!Object.keys(y[yr]).length) delete y[yr];
    }
    return out;
  }
  const parse = s => { try { return san(JSON.parse(s)); } catch { return {v: 1, y: {}}; } };
  function merge(a, b) {
    const o = {v: 1, y: {}};
    for (const x of [a, b]) for (const yr of Object.keys((x && x.y) || {})) for (const id of Object.keys(x.y[yr])) for (const m of Object.keys(x.y[yr][id])) {
      const t = (((o.y[yr] = o.y[yr] || {})[id] = o.y[yr][id] || {})[m] = o.y[yr][id][m] || {}), f = x.y[yr][id][m]; for (const k of Object.keys(f)) if (!(t[k] >= f[k])) t[k] = f[k]; }
    return san(o);
  }
  const mergeStr = (l, r) => JSON.stringify(merge(parse(l), parse(r)));
  function addTo(o, dev, delta, abs) { // suma lo nuevo de este aparato; abs = fotos del total del día (se queda el mayor)
    for (const yr of Object.keys(delta || {})) { const b = ((o.y[yr] = o.y[yr] || {})[dev] = o.y[yr][dev] || {}); for (const m of Object.keys(delta[yr])) { const t = b[m] = b[m] || {}; for (const k of Object.keys(delta[yr][m])) t[k] = (t[k] || 0) + delta[yr][m][k]; } }
    for (const yr of Object.keys(abs || {})) { const b = ((o.y[yr] = o.y[yr] || {})[dev] = o.y[yr][dev] || {}); for (const m of Object.keys(abs[yr])) { const t = b[m] = b[m] || {}; for (const k of Object.keys(abs[yr][m])) t[k] = Math.max(t[k] || 0, abs[yr][m][k]); } }
    return san(o);
  }
  function simDays(S) { // Gravedad Cero: operaciones cerradas por día, según su historial (sin contar las de la Repetición)
    const o = {}; for (const a of (S && S.acc) || []) for (const h of a.hist || []) { if (!(h.t1 > 0)) continue; const t = new Date(h.t1), y = (o[t.getFullYear()] = o[t.getFullYear()] || {gn: {}, gw: {}}), k = mmdd(t); y.gn[k] = (y.gn[k] || 0) + 1; if (h.net > 0) y.gw[k] = (y.gw[k] || 0) + 1; } return o;
  }
  const top = (m, n) => Object.entries(m).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, n || 10), sum = m => Object.values(m).reduce((a, v) => a + v, 0);
  function summary(o, year) { // todo lo que necesita la presentación; null si ese año no hay nada
    const Y = san(o).y[year]; if (!Y) return null; const T = {}; for (const m of MAPS) T[m] = {};
    for (const id of Object.keys(Y)) for (const m of Object.keys(Y[id])) for (const k of Object.keys(Y[id][m])) T[m][k] = BOTH.has(m) ? Math.max(T[m][k] || 0, Y[id][m][k]) : (T[m][k] || 0) + Y[id][m][k];
    for (const k of Object.keys(T.d)) T.d[k] = Math.min(86400, T.d[k]);
    const days = Object.keys(T.d).sort(), at = k => Date.UTC(year, +k.slice(0, 2) - 1, +k.slice(2)), mon = {}, wd = {}; let best = 0, run = 0, prev = 0, end = '';
    for (const k of days) { const t = at(k); run = t - prev === 864e5 ? run + 1 : 1; prev = t; if (run > best) { best = run; end = k; } mon[k.slice(0, 2)] = (mon[k.slice(0, 2)] || 0) + T.d[k]; const w = new Date(t).getUTCDay(); wd[w] = (wd[w] || 0) + T.d[k]; }
    const real = {}; let long = 0, short = 0; for (const k of Object.keys(T.rt)) { const [b, s] = k.slice(4).split(':'); real[b] = (real[b] || 0) + T.rt[k]; if (s === 'L') long += T.rt[k]; else short += T.rt[k]; }
    return {year: +year, seconds: sum(T.d), idle: T.i.s || 0, days: days.length, since: days[0] || '', streak: {days: best, end}, byDay: T.d, topDay: top(T.d, 1)[0] || null, topMonth: top(mon, 1)[0] || null, months: mon, weekday: top(wd, 1)[0] || null, hour: top(T.h, 1)[0] || null, hours: T.h,
      symbols: top(T.s), symbolCount: Object.keys(T.s).length, tfs: top(T.t), indicators: top(T.n), sections: top(T.w), styles: top(T.e), devices: top(T.k), tools: top(T.q), counts: T.c, alertsFired: sum(T.af),
      sim: {closed: sum(T.gn), won: sum(T.gw)}, real: {total: long + short, long, short, symbols: top(real)}};
  }
  const api = {LS, san, parse, merge, mergeStr, addTo, simDays, summary: (y, o) => summary(o || parse(root.localStorage && root.localStorage.getItem(LS)), y || new Date().getFullYear()), mmdd, add() {}, flush: async () => {}, bind() {}};
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
  root.CCTRecap = api;
  if (/[?&]pane=/.test(root.location.search)) return; // las ventanas de gráfico lado a lado no cuentan aparte

  /* ───────── Lo que va pasando en la app ───────── */
  const TICK = 5, SAVE = 30e3, SEND = 15 * 6e4, IDLE = 10 * 6e4, STAMP = 'vx_recap_t', doc = root.document, ls = root.localStorage;
  let D = {}, H = null, touched = Date.now(), savedAt = 0, sentAt = Date.now(), dirty = false, who = '', opened = false;
  const C = () => root.CCTCloudPriv, PS = () => root.CCTPrefsSync, uid = () => { try { return C() && C().ready() ? C().uid() : ''; } catch { return ''; } };
  const put = (m, k, n) => { k = String(k); if (!okKey(k)) return; const t = new Date(), y = (D[t.getFullYear()] = D[t.getFullYear()] || {}), o = (y[m] = y[m] || {}); o[k] = (o[k] || 0) + n; };
  api.add = (k, tool) => { try { put('c', k, 1); if (tool) put('q', tool, 1); } catch {} };
  api.day = (m, tail) => { try { put(m, mmdd(new Date()) + (tail || ''), 1); } catch {} }; // af y rt: lo mismo lo pueden ver varios aparatos
  api.bind = h => { H = h; };
  const live = () => { touched = Date.now(); }; for (const e of ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart']) root.addEventListener(e, live, {passive: true, capture: true});
  function tick() {
    const u = uid(); if (u !== who) { if (who) D = {}; who = u; } // otra cuenta: lo que no se guardó de la anterior no pasa a esta
    if (!u) { if (!ls.getItem('cct_last_uid') || Date.now() - t0 > 6e4) D = {}; return; } // sin sesión no se cuenta nada (al abrir se espera a que entre)
    if (doc.visibilityState === 'visible') {
      const now = Date.now(); let st = 0; try { st = +ls.getItem(STAMP) || 0; } catch {}
      if (!(now - st >= 0 && now - st < (TICK - 1) * 1000)) { // con dos ventanas abiertas en la misma computadora el tiempo cuenta una vez
        try { ls.setItem(STAMP, String(now)); } catch {}
        if (now - touched > IDLE) put('i', 's', TICK);
        else {
          const t = new Date(); put('d', mmdd(t), TICK); put('h', p2(t.getHours()), TICK); if (!opened) { opened = true; put('c', 'op', 1); }
          try { const U = root.CCTUsage, w = U && U.where && U.where(); if (w) put('w', w, TICK); if (U && U.devType) put('k', U.devType(), TICK); } catch {}
          put('e', doc.documentElement.getAttribute('data-vx-style') || 'clasico', TICK);
          if (H && H.chart()) { put('s', H.sym(), TICK); put('t', H.tf(), TICK); for (const k of H.inds().slice(0, 30)) put('n', k, TICK); }
        }
      }
    }
    if (Date.now() - savedAt >= SAVE) keep(Date.now() - sentAt >= SEND);
  }
  function keep(send) { // guarda en este aparato; cada 15 min, o al salir, además sube a la cuenta
    const P = PS(), u = uid(); if (!P || !P.quiet || !u || u !== who || root.__vxAcctSwitch) return false; savedAt = Date.now();
    try { if (ls.getItem('cct_prefs_uid') !== u) return false; } catch { return false; } // lo guardado aquí todavía no es de esta cuenta
    let dev = ''; try { dev = root.CCTUsage ? root.CCTUsage.devId() : ''; } catch {} if (!dev) return false;
    const was = ls.getItem(LS); let now = ''; const abs = {}; try { const S = root.CCTSim && root.CCTSim._ && root.CCTSim._.S; if (S) Object.assign(abs, simDays(S)); } catch {}
    try { now = JSON.stringify(addTo(parse(was), dev, D, abs)); if (now !== was) { P.quiet(LS, now); dirty = true; } D = {}; } catch { return false; } // sin espacio: se intenta en la siguiente vuelta
    if (send && dirty) { dirty = false; sentAt = Date.now(); P.note(LS); } return true;
  }
  api.flush = async () => { if (keep(true) && PS().push) await PS().push(); };
  api.keep = keep; const t0 = Date.now();
  setInterval(tick, TICK * 1000);
  doc.addEventListener('visibilitychange', () => { if (doc.visibilityState === 'hidden') keep(true); else live(); }); // se carga antes que prefs-sync.js: así su envío al salir ya lleva esto
  root.addEventListener('pagehide', () => keep(true));
})(typeof self !== 'undefined' ? self : globalThis);
