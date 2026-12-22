/* NOVA BOT LAB · paper trading (simulación hacia adelante con capital virtual). NO envía órdenes reales ni toca fondos.
   Cómo funciona (verificable en tests/botlab-paper.test.js):
   · La sesión congela la versión del bot (su especificación) y arranca PLANA en un instante. Solo se decide con velas cerradas posteriores al inicio.
   · Cada actualización descarga velas cerradas de Binance y avanza el MISMO motor del backtest (entrada en la apertura siguiente, comisiones, deslizamiento, SL/TP).
   · Las operaciones cerradas se anexan a un libro inmutable con cadena de hashes (si alguien lo edita, se detecta). Nada se reescribe hacia atrás.
   · Puede ponerse al día después de días sin abrir la app: el resultado es el mismo que habría salido en vivo (si hay un hueco de datos, se registra). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./botlab-engine.js')); else root.CCTBotPaper = factory(root.CCTBotLab);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (B) {
  'use strict'; const KD = () => (typeof globalThis !== 'undefined' && globalThis.CCTBotKinds) || (typeof require === 'function' ? require('./botlab-kinds.js') : null);
  const clone = o => JSON.parse(JSON.stringify(o)), WARM = 420, CAP = 6000;
  const fnv = s => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return (h >>> 0).toString(16).padStart(8, '0'); };
  const core = t => `${t.side}|${t.entryT}|${t.exitT}|${t.entry}|${t.exit}|${Math.round(t.net * 1e6)}`;
  /* Velas de calentamiento: al menos 420, o 1.5× el periodo más largo que use el bot (p. ej. EMA 800) para que sus indicadores existan */
  const warmOf = spec => { if (spec.live) return 990; /* bots del Screener: siempre 1000 velas, para que la señal salga igual que en el gráfico */ let mx = 0; JSON.stringify(spec, (k, v) => { if (k === 'n' && typeof v === 'number' && v > mx) mx = v; return v; }); return Math.min(CAP - 600, Math.max(WARM, Math.ceil(mx * 1.5) + 50)); };
  function newSession(o) {
    const spec = B.normalizeSpec(o.spec); return {id: o.id, v: o.v, spec: clone(spec), capital: o.capital, cash: o.capital, peak: o.capital, startT: o.startT, anchorT: o.startT, status: 'running', ledger: [], curve: [[o.startT, o.capital]], open: null, last: null, halted: false, gaps: [], notes: [], pausedAt: null};
  }
  function verify(s) { let h = s.old ? s.old.h : '0'; for (const t of s.ledger) { h = fnv(h + core(t)); if (t.h !== h) return false; } return true; }
  const thin = (a, n) => { while (a.length > n) { const out = [a[0]]; for (let i = 1; i < a.length - 1; i += 2) out.push(a[i]); out.push(a[a.length - 1]); a = out; } return a; };
  /* DCA y Grid: el estado del simulador viaja con la sesión (s.kst) y avanza solo con velas nuevas. Las vueltas de una rejilla se anotan juntas
     por día (pueden ser decenas): cada día terminado es una línea del libro, que ya no cambia. */
  function book(s, t) { const h = fnv((s.ledger.length ? s.ledger[s.ledger.length - 1].h : s.old ? s.old.h : '0') + core(t)); s.ledger.push(Object.assign({n: s.ledger.length + 1}, t, {h})); }
  function flushDay(s) { const d = s.kday; if (!d) return; s.kday = null; book(s, {side: d.side, entryT: d.a, exitT: d.b, entry: d.ev / d.q, exit: d.xv / d.q, qty: d.q, net: d.net, fees: d.fees, fund: d.fund, r: null, bars: null, why: `${d.n} ${d.n === 1 ? 'vuelta' : 'vueltas'} de la rejilla`, reasonIn: 'Grid', trips: d.n}); }
  async function stepKind(s, getCandles, ropts, now) {
    const K = KD(), spec = s.spec, iv = B.IV_MS[spec.interval], from = s.last ? s.last.t : s.anchorT, C = await getCandles(spec.symbol, spec.interval, Math.min(CAP, Math.max(260, Math.ceil((now - from) / iv) + 210)), s); if (!C || C.length < 80) throw new Error('Pocas velas disponibles para ' + spec.symbol);
    const isNew = c => s.last ? c.t > s.last.t : c.t >= s.anchorT, i0 = C.findIndex(isNew); if (i0 < 0) return {changed: false, newTrades: 0}; if (s.last && C[i0].t - s.last.t > 1.5 * iv) s.gaps.push({from: s.last.t, to: C[i0].t, why: 'Hueco de datos: la app estuvo cerrada más tiempo del que se puede recalcular'});
    const go = K.signals(C, spec, B.rsi), n0 = s.ledger.length; if (!s.kst) s.kst = K.init(spec, s.cash, C[i0].t);
    for (let i = i0; i < C.length; i++) { const c = C[i], day = Math.floor(c.t / 864e5); if (s.kday && s.kday.day !== day) flushDay(s);
      for (const t of K.step(s.kst, c, iv, spec, go(i), ropts && ropts.gate)) { if (t.trip) { const d = s.kday || (s.kday = {day, side: t.side, a: t.entryT, b: t.exitT, q: 0, ev: 0, xv: 0, net: 0, fees: 0, fund: 0, n: 0}); d.a = Math.min(d.a, t.entryT); d.b = Math.max(d.b, t.exitT); d.q += t.qty; d.ev += t.entry * t.qty; d.xv += t.exit * t.qty; d.net += t.net; d.fees += t.fees; d.fund += t.fund; d.n++; } else { flushDay(s); book(s, {side: t.side, entryT: t.entryT, exitT: t.exitT, entry: t.entry, exit: t.exit, qty: t.qty, sl: t.sl, tp: t.tp, net: t.net, fees: t.fees, fund: t.fund, r: null, bars: t.bars == null ? null : t.bars, why: t.why, reasonIn: spec.kind === 'dca' ? 'DCA' : 'Grid', fills: t.fills}); } }
      const e = K.equity(s.kst, c.c); if (e > s.peak) s.peak = e; if (c.t >= s.startT) s.curve.push([c.t, Math.round(e * 100) / 100]); }
    const last = C[C.length - 1]; s.last = {t: last.t, c: last.c}; s.cash = s.kst.cash; s.curve = thin(s.curve, 400); const o = K.openOf(s.kst, last.c); s.open = o; if (s.kst.dead && !s.halted) { s.halted = true; s.notes.push({t: now, text: s.kst.dead}); }
    return {changed: true, newTrades: s.ledger.length - n0};
  }
  /* Avanza la sesión hasta la última vela cerrada. getCandles(symbol, interval, count) → velas cerradas (orden ascendente). ropts: {nova, user(series alineadas a las velas devueltas)} */
  async function step(s, getCandles, ropts, now) {
    if (s.status !== 'running') return {changed: false, newTrades: 0};
    if (s.spec.kind) return stepKind(s, getCandles, ropts, now || Date.now());
    now = now || Date.now(); const spec = s.spec, iv = B.IV_MS[spec.interval], warm = warmOf(spec), need = Math.ceil((now - s.anchorT) / iv) + warm, count = Math.min(CAP, Math.max(warm + (spec.live ? 10 : 5), need));
    const C = await getCandles(spec.symbol, spec.interval, count, s); if (!C || C.length < 80) throw new Error('Pocas velas disponibles para ' + spec.symbol);
    let ai = C.findIndex(c => c.t >= s.anchorT); if (ai < 0) return {changed: false, newTrades: 0}; // aún no cerró ninguna vela después del inicio
    if (ai < warm && need > CAP) { const na = C[Math.min(C.length - 1, warm)].t; s.gaps.push({from: s.anchorT, to: na, why: 'Hueco de datos: la app estuvo cerrada más tiempo del que se puede recalcular'}); s.open = null; s.anchorT = na; ai = C.findIndex(c => c.t >= na); }
    const ropts2 = ropts && ropts.user ? ropts.user : null, sp = clone(spec); sp.risk.capital = s.cash;
    /* Nada se decide dos veces: las velas que ya se revisaron en una actualización anterior no pueden abrir operaciones nuevas
       (antes, al recalcular con otra ventana de velas, aparecían o desaparecían entradas viejas: avisos de compras que luego no estaban). */
    const seen = s.last ? C.findIndex(c => c.t === s.last.t) : -1, carry = s.open && s.last ? Object.assign({}, s.open, {lastT: s.last.t}) : null;
    if (carry && seen < 0) { s.notes.push({t: now, text: 'No se encontró la última vela revisada: la posición abierta se recalculó desde su entrada'}); }
    const from = s.halted ? C.length : Math.max(ai, seen >= 0 ? seen + (spec.live ? 1 : 0) : 0); // live: la última vela revisada ya se decidió a su cierre
    const res = B.backtest(C, sp, {nova: ropts && ropts.nova, user: ropts2 || undefined, live: !!spec.live, tradeFrom: from, peak: s.peak, gate: ropts && ropts.gate, carry: carry && seen >= 0 ? carry : null});
    const oldAnchor = s.anchorT, closed = res.trades.filter(t => !t.open), openT = res.trades.find(t => t.open); let h = s.ledger.length ? s.ledger[s.ledger.length - 1].h : s.old ? s.old.h : '0';
    for (const t of closed) { h = fnv(h + core(t)); s.ledger.push({n: s.ledger.length + 1, side: t.side, entryT: t.entryT, exitT: t.exitT, entry: t.entry, exit: t.exit, qty: t.qty, sl: t.sl, tp: t.tp, net: t.net, fees: t.fees, r: t.r, bars: t.bars, why: t.why, reasonIn: t.reasonIn, ctx: t.ctx, h}); { const x = s.ledger[s.ledger.length - 1]; if (t.fund) x.fund = t.fund; if (s.open && s.open.entryT === t.entryT && s.open.rp) { x.rp = s.open.rp; x.rt = s.open.rt; } } s.cash += t.net; }
    if (closed.length) { const lastX = closed[closed.length - 1].exitT; for (const p of res.equity) if (p.t <= lastX && p.e > s.peak) s.peak = p.e; s.anchorT = lastX; }
    if (res.halted && !s.halted) { s.halted = true; s.notes.push({t: now, text: 'El módulo de riesgo detuvo las entradas: ' + (typeof res.halted === 'string' ? res.halted : 'límite de drawdown alcanzado')}); }
    const lastC = C[C.length - 1]; s.last = {t: lastC.t, c: lastC.c};
    const o0 = s.open; s.open = openT ? {side: openT.side, entryT: openT.entryT, entry: openT.entry, qty: openT.qty, sl: openT.sl, tp: openT.tp, reasonIn: openT.reasonIn, unreal: openT.net, ctx: openT.ctx, st: openT.st} : null; if (s.open && o0 && o0.entryT === s.open.entryT && o0.rp) { s.open.rp = o0.rp; s.open.rt = o0.rt; }
    s.curve = s.curve.filter(p => p[0] <= oldAnchor); for (const p of res.equity) if (p.t > oldAnchor && p.t >= s.startT) s.curve.push([p.t, Math.round(p.e * 100) / 100]); s.curve = thin(s.curve, 400);
    return {changed: true, newTrades: closed.length};
  }
  function stats(s) {
    const unreal = s.open ? s.open.unreal : 0, eq = s.cash + unreal, st = B.tradeStats(s.ledger.map(t => ({net: t.net, fees: t.fees})), s.capital); let pk = -Infinity, dd = 0; for (const p of s.curve) { if (p[1] > pk) pk = p[1]; const d = (pk - p[1]) / pk * 100; if (d > dd) dd = d; } if (s.open) { const d = (Math.max(pk, s.cash) - eq) / Math.max(pk, s.cash) * 100; if (d > dd) dd = d; }
    return Object.assign(st, {equity: eq, net: eq - s.capital, retPct: (eq - s.capital) / s.capital * 100, maxDDPct: dd, unreal, days: Math.max(0, ((s.last ? s.last.t : s.startT) - s.startT) / 864e5), nClosed: s.ledger.length});
  }
  /* Cierra la posición abierta al último precio conocido y la anota en el libro (con su hash): al pausar/apagar un bot no se pierde la operación. */
  function closeOpen(s, now, why) {
    if (s && s.kst) { flushDay(s); s.kst = null; } // al reanudar arma su posición desde cero con el capital que quedó
    if (!s || !s.open || !s.last || !(s.last.c > 0)) { if (s) s.open = null; return null; }
    const o = s.open, net = typeof o.unreal === 'number' && isFinite(o.unreal) ? o.unreal : (o.side === 'short' ? (o.entry - s.last.c) : (s.last.c - o.entry)) * o.qty, exitT = Math.max(s.last.t, o.entryT);
    const t = {side: o.side, entryT: o.entryT, exitT, entry: o.entry, exit: s.last.c, qty: o.qty, sl: o.sl, tp: o.tp, net, fees: 0, r: null, bars: null, why: why || 'Pausa', reasonIn: o.reasonIn, ctx: o.ctx};
    if (o.fee) { t.net = net - o.fee; t.fees = o.fee; } // DCA y Grid: la comisión de entrada ya salió del capital
    if (o.rp) { t.rp = o.rp; t.rt = o.rt; }
    const h = fnv((s.ledger.length ? s.ledger[s.ledger.length - 1].h : s.old ? s.old.h : '0') + core(t)); s.ledger.push(Object.assign({n: s.ledger.length + 1}, t, {h})); s.cash += net; if (s.cash > s.peak) s.peak = s.cash;
    s.open = null; s.curve.push([Math.max(exitT, (s.curve[s.curve.length - 1] || [0])[0]), Math.round(s.cash * 100) / 100]); (s.notes = s.notes || []).push({t: now || Date.now(), text: 'Posición cerrada al pausar (' + (why || 'pausa') + ') al último precio: queda en el historial'}); return t;
  }
  /* Precio que DE VERDAD había en BingX en el momento de avisar (compra al ask, vende al bid). Se anota junto a la operación, sin cambiar el libro:
     el examen lo usa para saber si lo simulado se podía conseguir. Solo si la entrada o la salida acaba de pasar (una puesta al día no se puede medir). */
  const AT_MARKET = /^(Señal contraria|Regla de salida|Tiempo máximo)/;
  function stamp(s, n0, o0, quote, now) {
    const iv = B.IV_MS[s.spec.interval] || 36e5, fresh = t => now - t <= Math.min(2 * iv, iv + 30 * 6e4), q = quote && quote(s.spec.symbol); if (!q || !(q.a > 0 && q.b > 0)) return;
    if (s.open && s.open.entryT !== o0 && !s.open.rp && fresh(s.open.entryT)) { s.open.rp = s.open.side === 'long' ? q.a : q.b; s.open.rt = now; }
    for (const t of s.ledger.slice(n0)) if (!t.xp && AT_MARKET.test(t.why || '') && fresh(t.exitT)) t.xp = t.side === 'long' ? q.b : q.a;
  }
  return {newSession, flushDay, step, stats, verify, fnv, closeOpen, stamp};
});
