/* NOVA BOT LAB · ejecución: de la señal del bot a la orden del exchange (puro, sin red; pruebas en tests/botlab-live.test.js).
   Lo usan la app (textos y resúmenes) y scripts/bots-live.js (servidor). Tres niveles, siempre en este orden:
   · sombra: calcula la orden exacta y a qué precio se habría llenado con el libro de BingX de ese momento. No envía nada.
   · demo:   la envía a la cuenta demo de BingX (dinero virtual).
   · real:   la envía con dinero real. Solo si el bot pasó el examen en vivo y la prueba de laboratorio, y tú lo activaste.
   Regla de oro: una entrada solo se copia si es reciente. Nunca se persigue un precio que ya pasó ni se copia una posición que ya estaba abierta. */
(function (root, factory) { if (typeof module === 'object' && module.exports) module.exports = factory(); else root.CCTBotLive = factory(); })(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const FRESH = 12 * 6e4, MAX_RISK = 2, MAX_LEV = 5, fin = Number.isFinite, MODES = {shadow: 'Sombra', demo: 'Demo de BingX', real: 'Dinero real'};
  const bx = s => String(s).replace(/USDT$/, '-USDT'), base = s => String(s || '').replace(/USDT$/, '');
  const floorTo = (x, d) => { const k = Math.pow(10, d); return Math.floor(x * k + 1e-9) / k; }, roundTo = (x, d) => { const k = Math.pow(10, d); return Math.round(x * k) / k; };
  function validate(c) { const er = []; if (!c || !MODES[c.mode]) er.push('Elige sombra, demo o real'); if (!(c && c.capital >= 10 && c.capital <= 100000)) er.push('El capital debe estar entre $10 y $100,000'); if (!(c && c.lev >= 1 && c.lev <= MAX_LEV && c.lev % 1 === 0)) er.push(`Apalancamiento entero de 1 a ${MAX_LEV}`); if (!(c && c.maxLossPct >= 2 && c.maxLossPct <= 50)) er.push('La pérdida máxima debe estar entre 2 % y 50 % del capital'); return er; }
  /* ¿Este tipo de bot se puede ejecutar? */
  const canRun = sp => sp.kind ? {ok: false, why: 'Los bots DCA y Grid por ahora solo se simulan: ponen muchas órdenes a la vez y todavía no se envían al exchange.'} : !sp.risk.sl ? {ok: false, why: 'Este bot no tiene stop loss. Sin stop no se envía ninguna orden: agrégale uno en Mejorar.'} : {ok: true};
  /* Posición que el bot quiere tener ahora en una moneda (null = ninguna) */
  function want(ses) { const o = ses && ses.open; if (!o) return null; const sl = o.st && fin(o.st.sl) ? o.st.sl : o.sl; return {side: o.side, entryT: o.entryT, entry: o.entry, qty: o.qty, sl, sl0: o.sl, tp: fin(o.tp) ? o.tp : null}; }
  /* Tamaño real: el del bot llevado a tu capital, sin pasar de 2 % de riesgo ni de tu apalancamiento, y redondeado a lo que acepta BingX */
  function size(w, px, k, cfg, ct, used) {
    const d = w.side === 'long' ? 1 : -1, dist = (px - w.sl) * d; if (!(dist > 0)) return {err: 'el precio ya pasó el stop'}; if (!(px > 0 && k > 0)) return {err: 'sin precio'};
    let q = w.qty * k; q = Math.min(q, cfg.capital * MAX_RISK / 100 / dist, Math.max(0, cfg.capital * cfg.lev - (used || 0)) * .98 / px);
    if (!ct) return {err: 'no existe en BingX perpetuos'}; if (ct.status !== 1 || ct.open === false) return {err: 'BingX no permite abrirla ahora'}; q = floorTo(q, ct.qp); const usd = q * px;
    if (!(q > 0) || q < ct.minQ || usd < ct.minU) return {err: `la orden ($${usd.toFixed(2)}) es menor al mínimo de BingX ($${Math.max(ct.minU, ct.minQ * px).toFixed(2)})`, small: true};
    return {qty: q, usd, sl: roundTo(w.sl, ct.pp), tp: w.tp ? roundTo(w.tp, ct.pp) : null};
  }
  /* Precio promedio al que se llenaría una orden a mercado recorriendo el libro. L: [[precio, cantidad]…] del mejor al peor */
  function walk(L, q) { let left = q, cost = 0; for (const [p, v] of L || []) { const x = Math.min(left, +v); cost += x * +p; left -= x; if (left <= 1e-12) return {px: cost / q, full: true}; } return {px: q > left ? cost / (q - left) : null, full: false}; }
  const contract = c => c ? {sym: String(c.symbol).replace('-', ''), qp: +c.quantityPrecision, pp: +c.pricePrecision, minQ: +c.tradeMinQuantity || 0, minU: +c.tradeMinUSDT || 2, taker: +c.takerFeeRate || .0005, status: +c.status, open: String(c.apiStateOpen) !== 'false'} : null;
  /* Qué hay que hacer en una moneda. lane: {pos, skip}. since: cuándo se activó. Devuelve pasos en orden: close, open, sl, skip */
  function plan(lane, ses, since, now) {
    const w = want(ses), p = lane.pos, out = []; if (p && (!w || w.entryT !== p.entryT)) { const t = (ses.ledger || []).filter(x => x.entryT === p.entryT).pop(); out.push({t: 'close', why: (t && t.why) || 'Cierre del bot', simExit: t ? t.exit : null, simExitT: t ? t.exitT : null, simNet: t ? t.net : null}); }
    if (w && (!p || w.entryT !== p.entryT) && lane.skip !== w.entryT) { if (w.entryT < since) out.push({t: 'skip', entryT: w.entryT, quiet: true}); else if (now - w.entryT > FRESH) out.push({t: 'skip', entryT: w.entryT, late: Math.round((now - w.entryT) / 6e4)}); else out.push({t: 'open', w}); }
    if (w && p && w.entryT === p.entryT && fin(w.sl) && fin(p.simSl) && Math.abs(w.sl - p.simSl) > Math.abs(p.simSl) * 1e-6) out.push({t: 'sl', sl: w.sl});
    return out;
  }
  const isTrigger = why => /^(Stop|Take|Trailing)/.test(why || '');
  /* Resumen: lo que dijo la simulación contra lo que se consiguió. fills: [{sym, side, qty, simIn, in, simOut, out, net, simNet, …}] */
  function summary(F) {
    const L = (F || []).filter(x => x.done && fin(x.net)), n = L.length, s = a => a.reduce((x, y) => x + y, 0); if (!n) return {n: 0, net: 0, sim: 0, slip: null, win: null, pf: null};
    const slip = L.map(x => { const d = x.side === 'long' ? 1 : -1; return ((x.in - x.simIn) * d + (x.simOut - x.out) * d) / x.simIn * 100; }).filter(fin), gw = s(L.filter(x => x.net > 0).map(x => x.net)), gl = -s(L.filter(x => x.net < 0).map(x => x.net));
    return {n, net: s(L.map(x => x.net)), sim: s(L.map(x => x.simNet).filter(fin)), slip: slip.length ? s(slip) / slip.length : null, win: L.filter(x => x.net > 0).length / n * 100, pf: gl > 0 ? gw / gl : null};
  }
  /* ¿Puede pasar al siguiente nivel? */
  const NEED = {shadow: 20, demo: 20};
  function gate(mode, o) { // o: {exam, lab, sh: resumen sombra, demo: resumen demo, spec, owner}
    const it = [], add = (t, ok, d) => it.push({t, ok: !!ok, d}), c = canRun(o.spec); add('Tiene stop loss y se puede enviar a BingX', c.ok, c.ok ? '' : c.why);
    if (mode === 'demo' || mode === 'real') add(`${NEED.shadow} operaciones en sombra`, (o.sh || {}).n >= NEED.shadow, `Lleva ${(o.sh || {}).n || 0}.`);
    if (mode === 'real') { add(`${NEED.demo} operaciones en la demo de BingX`, (o.demo || {}).n >= NEED.demo, `Lleva ${(o.demo || {}).n || 0}.`); add('Pasó la prueba de laboratorio', o.lab && o.lab.ok, o.lab ? `${o.lab.pass} de ${o.lab.total}.` : 'Todavía no se hace.'); add('Pasó el examen en vivo', o.exam && o.exam.ready, o.exam ? `${o.exam.pass} de ${o.exam.total}.` : 'Todavía no opera en vivo.'); }
    return {items: it, ok: it.every(x => x.ok)};
  }
  return {FRESH, MAX_RISK, MAX_LEV, MODES, NEED, bx, base, floorTo, roundTo, validate, canRun, want, size, walk, contract, plan, isTrigger, summary, gate};
});
