/* NOVA BOT LAB · que tus bots SIEMPRE quepan en tu cuenta (lo usan la app y el servidor; pruebas en tests/botlab-compact.test.js).
   Cada cuenta guarda sus bots en un documento de máximo 1 MB. Cada mejora automática abre simulaciones nuevas y deja las anteriores como
   historial con una copia completa de sus reglas y su curva: el 25 nov 2026 se llenó, la app dejó de poder guardar y de ahí salían los bots
   que «se apagaban» y el aviso de mejora que volvía a salir. Aquí se quita SOLO lo repetido o lo que se puede recalcular:
   · simulaciones terminadas que nunca operaron · reglas copiadas en cada simulación terminada (siguen en Versiones) · puntos de sobra de las curvas
   Nunca se toca: qué bots tienes, si están encendidos, sus versiones, ni las operaciones cerradas (y su cadena de hashes). */
(function (root, factory) { if (typeof module === 'object' && module.exports) module.exports = factory(); else root.CCTBotCompact = factory(); })(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const list = a => Array.isArray(a) ? a : [], val = p => Array.isArray(p) ? +p[1] : p && typeof p === 'object' ? +p.e : +p;
  function thin(a, n) { // menos puntos conservando el primero, el último y el máximo y mínimo de cada tramo (la caída máxima no cambia)
    a = list(a); if (a.length <= n || n < 6) return a; const k = Math.floor((n - 2) / 2), m = a.length - 2, keep = new Set([0, a.length - 1]);
    for (let i = 0; i < k; i++) { const f = 1 + Math.floor(i * m / k), t = 1 + Math.floor((i + 1) * m / k); let lo = f, hi = f; for (let j = f; j < t; j++) { if (val(a[j]) < val(a[lo])) lo = j; if (val(a[j]) > val(a[hi])) hi = j; } keep.add(lo); keep.add(hi); }
    return [...keep].sort((x, y) => x - y).map(i => a[i]);
  }
  const L = [ // niveles: se usa el primero que quepa
    {run: 160, stop: 30, full: 100, trades: 200, avoid: 80, eq: 200, jour: 150, runs: 6},
    {run: 90, stop: 16, full: 40, trades: 100, avoid: 30, eq: 120, jour: 100, runs: 4},
    {run: 50, stop: 8, full: 10, trades: 40, avoid: 0, eq: 60, jour: 60, runs: 2, agents: 1},
    {run: 24, stop: 6, full: 0, trades: 0, avoid: 0, eq: 30, jour: 30, runs: 1, agents: 1, deep: 1}];
  const bare = t => { const o = Object.assign({}, t); delete o.reasonIn; delete o.ctx; delete o.sl; delete o.tp; return o; };
  function session(x, l) {
    const on = x.status === 'running' || x.status === 'paused', sp = x.spec || {}, led = list(x.ledger), o = Object.assign({}, x, {curve: thin(x.curve, on ? l.run : l.stop), ledger: on ? led.map((t, i) => i < led.length - l.full ? bare(t) : t) : led.map(bare), notes: list(x.notes).slice(-8), gaps: list(x.gaps).slice(-12)});
    if (!on) { o.spec = {symbol: sp.symbol, interval: sp.interval, risk: {capital: sp.risk && sp.risk.capital}}; o.open = null; delete o.kst; delete o.kday; }
    return o;
  }
  function bot(b, l) {
    const pap = list(b.paper), live = pap.some(x => x.status === 'running' || x.status === 'paused'), lastG = pap.length ? pap[pap.length - 1].grp || pap[pap.length - 1].id : '';
    const runs = list(b.runs), main = runs.filter(r => r.v === b.mainV).pop() || runs[runs.length - 1];
    const o = Object.assign({}, b, {chat: list(b.chat).slice(-30), journal: list(b.journal).slice(-l.jour),
      paper: b.uni ? [] : pap.filter(x => x.status !== 'stopped' || list(x.ledger).length || (!live && (x.grp || x.id) === lastG)).map(x => session(x, l)),
      runs: runs.filter((r, i) => r === main || i >= runs.length - l.runs).map(r => Object.assign({}, r, r === main ? {trades: l.trades ? list(r.trades).slice(-l.trades) : [], avoid: l.avoid ? list(r.avoid).slice(-l.avoid) : [], equity: thin(r.equity, l.eq), bh: thin(r.bh, l.eq)} : {trades: [], avoid: [], bh: [], equity: []}))});
    if (l.deep) { if (o.server) o.server = {at: o.server.at, v: o.server.v, status: o.server.status, decision: o.server.decision, reasons: o.server.reasons, applied: o.server.applied, monitor: o.server.monitor}; const vs = list(b.versions); if (vs.length > 20) o.versions = vs.filter((v, i) => i >= vs.length - 20 || v.v === b.mainV || v.state === 'principal' || v.v === 1 || vs.some(z => z.probation && z.probation.prevV === v.v)); }
    return o;
  }
  const agent = (a, l) => a && a.s && l.agents ? {cfg: a.cfg, s: null} : a && a.s ? Object.assign({}, a, {s: Object.assign({}, a.s, {preds: list(a.s.preds).slice(-250), events: list(a.s.events).slice(-60)})}) : a; // su sesión completa vive en data/<agente>_server
  function pack(S, max) { // texto listo para guardar, siempre del nivel más completo que quepa
    max = max || 850000; let str = ''; const size = s => typeof TextEncoder !== 'undefined' ? new TextEncoder().encode(s).length : s.length;
    for (const l of L) { str = JSON.stringify(Object.assign({}, S, {bots: list(S.bots).map(b => bot(b, l)), claudio: agent(S.claudio, l), felipe: agent(S.felipe, l), claudia: agent(S.claudia, l)})); if (size(str) <= max) break; }
    return str;
  }
  /* La «limpieza» de diciembre archivaba bots sola. ¿Este quedó archivado por ella (y no porque tú lo archivaste)? */
  const autoArch = b => !!b && b.status === 'archived' && !b.archBy && list(b.journal).some(j => /Archivado en la limpieza de la versión estable/.test(j.text || ''));
  return {pack, thin, session: (x, n) => session(x, L[n || 0]), autoArch};
});
