/* VORTEX · Mezcla de dos aparatos de la misma cuenta (PC, tablet y celular abiertos a la vez).
   Se compara contra la BASE (lo último que este aparato y la nube tuvieron igual), pieza por pieza: cada dibujo, cada indicador de cada pestaña,
   cada alerta, cada moneda… Lo que solo cambió en un lado se toma de ese lado; así agregar, editar y borrar llegan bien sin pisar lo del otro.
   Si los dos tocaron la misma pieza gana el cambio más reciente, y editar gana sobre borrar (nunca se pierde trabajo).
   La base se guarda como huellas (hash), no como copia: ocupa poco. La pestaña abierta es de cada aparato; su contenido es de la cuenta.
   Sin DOM: lo usan app.js y las pruebas. */
(function (root) {
  'use strict';
  const stable = v => v === null || typeof v !== 'object' ? (JSON.stringify(v) || 'null') : Array.isArray(v) ? '[' + v.map(stable).join(',') + ']' : '{' + Object.keys(v).filter(k => v[k] !== undefined).sort().map(k => JSON.stringify(k) + ':' + stable(v[k])).join(',') + '}';
  function hash(s) { let a = 0xdeadbeef, b = 0x41c6ce57; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); } a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909); return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36); }

  /* Tipos: hoja (se compara entera), nada (no se compara), mapa {clave: hijo}, ficha {campo: tipo propio} y lista [elementos con id] */
  const LEAF = {t: 'leaf'}, SKIP = {t: 'skip'}, map = c => ({t: 'map', of: () => c}), rec = (f, d) => ({t: 'map', of: k => Object.prototype.hasOwnProperty.call(f, k) ? f[k] : d || LEAF}), list = (id, c) => ({t: 'list', id, c: c || LEAF});
  const byId = x => x && x.id, isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
  const CFG = {indicators: map(LEAF), stdParams: map(LEAF), stdHide: map(LEAF), candleZ: map(LEAF), novaParams: map(LEAF), pine: list(x => x && x.sid), novaSaved: LEAF};
  const CFG_KEYS = Object.keys(CFG), WL = {symbols: list(x => x), groups: list(byId), symGroup: map(LEAF), symColor: map(LEAF)}, WL_KEYS = Object.keys(WL);
  const skips = ks => Object.fromEntries(ks.map(k => [k, SKIP]));
  const TOP = {drawings: map(list(byId)), alerts: list(byId), designs: list(byId), lastStyle: map(LEAF), ui: rec({panes: map(LEAF)}),
    tabs: list(byId, rec({cfg: rec({...CFG, pn: SKIP, chartStyle: SKIP, ctype: SKIP})})), wlists: list(byId, rec(WL))};
  const LIVE = ['symbol', 'interval', 'ctype', ...CFG_KEYS]; // lo que se está viendo: pertenece a la pestaña abierta
  const STATE = rec({...TOP, ...skips(['rev', 'listRev', 'kAt', 'tabRev', 'tab', 'layout', 'sb', ...LIVE, ...WL_KEYS])});

  const entries = (k, v) => { // [[id, valor]…]
    if (k.t === 'map') return isObj(v) ? Object.keys(v).filter(x => v[x] !== undefined && k.of(x) !== SKIP).map(x => [x, v[x]]) : [];
    const n = {}; return (Array.isArray(v) ? v : []).map(x => { let id = String(k.id(x) || ''); const c = n[id] = (Object.prototype.hasOwnProperty.call(n, id) ? n[id] : 0) + 1; if (c > 1 || !id) id += '#' + c; return [id, x]; });
  };
  const kid = (k, id) => k.t === 'map' ? k.of(id) : k.c;
  function sig(k, v) { // huella: hoja → texto; contenedor → [huella, [[id, huella]…]]
    if (v === undefined || k === SKIP) return undefined; if (k === LEAF) return hash(stable(v));
    const m = entries(k, v).map(([id, x]) => [id, sig(kid(k, id), x)]); if (k.t === 'map') m.sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0);
    return [hash(m.map(([id, s]) => id + '=' + top(s)).join('|')), m];
  }
  const top = s => s === undefined ? '' : typeof s === 'string' ? s : s[0], eq = (a, b) => top(a) === top(b);
  /* b = huella de la base (undefined = no existía o no se sabe), L = este aparato, R = la nube, pref = quién gana si los dos tocaron la misma pieza */
  function m3(k, b, L, R, pref) {
    if (k === SKIP) return L === undefined ? R : L;
    const sl = sig(k, L), sr = sig(k, R); if (eq(sl, sr)) return L;
    if (L === undefined) return b !== undefined && eq(sr, b) ? undefined : R;
    if (R === undefined) return b !== undefined && eq(sl, b) ? undefined : L;
    if (b !== undefined) { if (eq(sl, b)) return R; if (eq(sr, b)) return L; }
    if (k === LEAF) return pref === 'R' ? R : L;
    const eb = Array.isArray(b) ? b[1] : [], mb = new Map(eb), ml = new Map(entries(k, L)), mr = new Map(entries(k, R));
    const val = id => m3(kid(k, id), mb.get(id), ml.get(id), mr.get(id), pref);
    if (k.t === 'map') { const o = {}; for (const id of new Set([...mr.keys(), ...ml.keys()])) { const v = val(id); if (v !== undefined) o[id] = v; }
      for (const s of [R, L]) for (const x of Object.keys(s)) if (k.of(x) === SKIP && s[x] !== undefined) o[x] = s[x]; return o; }
    const ord = m => [...m.keys()].filter(id => mb.has(id)).join('|'), was = m => eb.map(e => e[0]).filter(id => m.has(id)).join('|'); // ¿quién cambió el orden?
    const movedL = ord(ml) !== was(ml), movedR = ord(mr) !== was(mr), first = b === undefined || movedL === movedR ? (pref === 'R' ? mr : ml) : movedL ? ml : mr;
    const out = []; for (const id of new Set([...first.keys(), ...ml.keys(), ...mr.keys()])) { const v = val(id); if (v !== undefined) out.push(v); } return out;
  }

  /* Plegar: lo que se está viendo se guarda dentro de su pestaña y de su lista. Vale también para lo escrito por una versión anterior de la app. */
  function fold(s) {
    const o = {...s};
    if (Array.isArray(s.tabs) && s.tabs.length) o.tabs = s.tabs.map(t => { if (t.id !== s.tab) return t; const cfg = {...(t.cfg || {})}; for (const k of CFG_KEYS) if (s[k] !== undefined) cfg[k] = s[k]; return {...t, s: s.symbol, i: s.interval, c: s.ctype || 'candles', cfg}; });
    const live = {}; for (const k of WL_KEYS) live[k] = s[k] !== undefined ? s[k] : k === 'symbols' || k === 'groups' ? [] : {};
    if (Array.isArray(s.wlists) && s.wlists.length) o.wlists = s.wlists.map(l => l.id === s.wlCur ? {...l, ...live} : l); else { o.wlists = [{id: '~', ...live}]; o.wlCur = '~'; }
    return o;
  }
  function unfold(o, L) { // la pestaña y la lista abiertas vuelven a ser «lo que se está viendo»
    const t = (o.tabs || []).find(x => x.id === o.tab);
    if (t) { o.symbol = t.s; o.interval = t.i; o.ctype = t.c; for (const k of CFG_KEYS) { const v = t.cfg && t.cfg[k] !== undefined ? t.cfg[k] : L[k]; if (v !== undefined) o[k] = v; } }
    const l = (o.wlists || []).find(x => x.id === o.wlCur) || (o.wlists || [])[0];
    if (l) { o.wlCur = l.id; for (const k of WL_KEYS) if (l[k] !== undefined) o[k] = l[k]; }
    if ((o.wlists || []).some(x => x.id === '~')) { o.wlists = o.wlists.filter(x => x.id !== '~'); if (!o.wlists.some(x => x.id === o.wlCur)) o.wlCur = o.wlists[0] ? o.wlists[0].id : ''; }
    return JSON.parse(JSON.stringify(o)); // sin partes compartidas entre lo visible y la pestaña
  }
  const base = s => sig(STATE, fold(s)); // huella de un estado completo
  const newest = (s, ks) => Math.max(0, ...ks.map(k => +(s.kAt || {})[k] || 0));
  const named = (b, id) => Array.isArray(b) ? [b[0], b[1].map(([k, v]) => k === 'wlists' && Array.isArray(v) ? [k, [v[0] + '~', v[1].map(e => e[0] === '~' ? [id, e[1]] : e)]] : [k, v])] : b; // la lista única recibe el nombre que le puso el otro lado
  function merge(b, L0, R0) { // b = base (null si no se conoce, 'igual' si aquí no hay nada sin subir: manda la nube) · devuelve el estado mezclado con la pestaña abierta de ESTE aparato
    if (!(R0.tabs || []).length && (L0.tabs || []).length) { const t = L0.tabs.find(x => !x.dk) || L0.tabs[0]; R0 = {...R0, tab: t.id, tabs: [{id: t.id, s: R0.symbol, i: R0.interval, c: R0.ctype || 'candles', dk: t.dk || ''}]}; } // cuenta de antes de las pestañas
    const L = fold(L0), R = fold(R0), had = (a, z) => a.map(t => { if (t.cfg) return t; const q = z.find(x => x.id === t.id); return q && q.cfg ? {...t, cfg: q.cfg} : t; });
    if (R.tabs && L.tabs) { const lt = L.tabs; L.tabs = had(L.tabs, R.tabs); R.tabs = had(R.tabs, lt); } // una pestaña sin configuración guardada no borra la del otro lado
    if (L.wlists[0].id === '~' && R.wlists[0].id !== '~') { L.wlists = [{...R.wlists[0], ...L.wlists[0], id: R.wlists[0].id}]; L.wlCur = R.wlists[0].id; b = named(b, L.wlCur); } // un lado aún no tenía varias listas
    else if (R.wlists[0].id === '~' && L.wlists[0].id !== '~') { R.wlists = [{...L.wlists[0], ...R.wlists[0], id: L.wlists[0].id}]; R.wlCur = L.wlists[0].id; b = named(b, R.wlCur); }
    if (b === 'igual') b = sig(STATE, L);
    const mb = new Map(b ? b[1] : []), out = {}, listL = (+L0.listRev || 0) >= (+R0.listRev || 0);
    if (!b && (R.tabs || []).length) { // sin base no se sabe qué pestaña se cerró: manda el lado que las cambió al último
      if ((+L0.tabRev || 0) > (+R0.tabRev || 0)) { const ids = new Set((L.tabs || []).map(t => t.id)); R.tabs = R.tabs.filter(t => ids.has(t.id)); } else { const ids = new Set(R.tabs.map(t => t.id)); L.tabs = (L.tabs || []).filter(t => ids.has(t.id)); }
    }
    for (const k of new Set([...Object.keys(R), ...Object.keys(L)])) {
      const kd = STATE.of(k); if (kd === SKIP) { const v = L0[k] !== undefined ? L0[k] : R0[k]; if (v !== undefined) out[k] = v; continue; }
      const pref = k === 'wlists' || k === 'wlCur' ? (listL ? 'L' : 'R') : k === 'tabs' ? (b || newest(L0, LIVE) > newest(R0, LIVE) ? 'L' : 'R') : k === 'drawings' || k === 'alerts' || k === 'designs' ? (b ? 'L' : 'R') : newest(L0, [k]) > newest(R0, [k]) ? 'L' : 'R';
      const v = m3(kd, mb.get(k), L[k], R[k], pref); if (v !== undefined) out[k] = v;
    }
    const kAt = {...(R0.kAt || {})}; for (const [k, v] of Object.entries(L0.kAt || {})) if (+v > (+kAt[k] || 0)) kAt[k] = +v; out.kAt = kAt;
    out.listRev = Math.max(+L0.listRev || 0, +R0.listRev || 0); out.tabRev = Math.max(+L0.tabRev || 0, +R0.tabRev || 0); out.rev = Math.max(+L0.rev || 0, +R0.rev || 0);
    const ts = out.tabs || [], here = id => ts.some(t => t.id === id); // cada aparato conserva SU pestaña abierta; si el otro la cerró, pasa a la de junto
    if (ts.length) out.tab = here(L0.tab) ? L0.tab : b ? ts[Math.min(Math.max(0, (L0.tabs || []).findIndex(t => t.id === L0.tab)), ts.length - 1)].id : here(R0.tab) ? R0.tab : ts[0].id;
    return unfold(out, L0);
  }
  /* Deshacer/Rehacer: aplica solo lo que cambió ese paso (de «from» a «to») sobre lo que hay ahora, sin tocar lo que llegó de otro aparato */
  const KEYS = {...TOP, ...CFG, ...WL}, key3 = (k, from, to, now) => { const kd = Object.prototype.hasOwnProperty.call(KEYS, k) ? KEYS[k] : LEAF; return m3(kd, sig(kd, from), to, now, 'L'); };
  const SCR = list(byId), scripts = {sig: a => sig(SCR, a), merge: (b, L, R) => m3(SCR, b || undefined, L, R, 'L')};
  /* El «Oscilador 2» (cat:nova-osc2) pasó a ser el único Oscilador (cat:nova-osc). Se convierte al cargar, esté donde esté (gráfica, pestañas, plantillas, alertas, alturas):
     conserva los ajustes del 2 y, si en una misma gráfica estaban los dos, queda uno. Los dos ajustes de la banda cambiaron de lugar (22 y 23 → 49 y 50). */
  const O1 = 'cat:nova-osc', O2 = 'cat:nova-osc2', oKey = k => /^\d+$/.test(k) ? String(+k < 22 ? +k : +k < 24 ? +k + 27 : +k - 2) : k, oStr = t => t.split(O2).join(O1);
  function oneOsc(s) {
    if (!s || typeof s !== 'object' || !JSON.stringify(s).includes(O2)) return s;
    const go = (v, name) => {
      if (typeof v === 'string') return oStr(v);
      if (Array.isArray(v)) {
        const two = name === 'pine' && v.some(x => x && x.sid === O2), a = (two ? v.filter(x => !(x && x.sid === O1)) : v).map(x => go(x, ''));
        return v.some(x => typeof x === 'string' && x.includes(O2)) ? [...new Set(a)] : a;
      }
      if (!v || typeof v !== 'object') return v;
      const o = {}, ks = Object.keys(v); for (const k of ks) { const n = oStr(k); if (n === k && ks.some(q => q !== k && oStr(q) === k)) continue; o[n] = go(v[k], k); }
      if (v.sid === O2 && v.inputs && typeof v.inputs === 'object') o.inputs = Object.fromEntries(Object.entries(v.inputs).map(([k, x]) => [oKey(k), x]));
      return o;
    };
    return go(s, '');
  }
  const api = {base, merge, eq, key3, scripts, LIVE, oneOsc};
  if (typeof module !== 'undefined' && module.exports) module.exports = api; root.CCTSync = api;
})(typeof window !== 'undefined' ? window : globalThis);
