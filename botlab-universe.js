/* NOVA BOT LAB · bots que siguen al Screener completo (Nova 15 minutos, Nova 1 hora, Nova 4 horas). Solo simulación: nunca envía órdenes reales.
   · Una simulación por moneda del Screener (las 50 con más volumen, la misma lista). El capital se reparte por igual: cada moneda usa capital / 50.
   · Entra al precio de cierre de la vela donde el indicador Nova Nexus marca LONG o SHORT, en cuanto esa vela cierra.
   · Si una moneda sale de la lista, su operación abierta sigue hasta cerrar, pero ya no abre otra. Si regresa, solo cuentan las señales nuevas.
   · round() lo corre el servidor (scripts/botlab-retrain.js); hydrate() lo usa la app para enseñarlo. Pruebas en tests/botlab-universe.test.js. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./botlab-engine.js'), require('./botlab-paper.js')); else root.CCTBotUni = factory(root.CCTBotLab, root.CCTBotPaper);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (B, P) {
  'use strict';
  const clone = o => JSON.parse(JSON.stringify(o)), KEEP = 3000, base = s => String(s).replace(/USDT$/, '');
  const specFor = (spec, sym) => { const s = clone(spec); s.symbol = sym; s.live = true; for (const k of ['basket', 'intervals', 'universe', 'learn']) delete s[k]; return s; };
  const oldNet = s => s.old ? s.old.net : 0, netOf = s => s.cash - s.capital + (s.open ? s.open.unreal || 0 : 0);
  /* Desde qué vela puede decidir una moneda que empieza ahora: la que acaba de cerrar si la señal está fresca; si no, la siguiente */
  function freshFrom(now, iv) { const slot = Math.floor(now / iv) * iv, late = now - slot; return late <= Math.max(6 * 6e4, Math.min(20 * 6e4, iv * .1)) ? slot - iv : slot; }
  /* El libro no crece sin fin: las operaciones más viejas se resumen (cuántas, ganadas, neto) sin romper la cadena de hashes */
  function fold(list, keep) {
    const all = list.flatMap(s => s.ledger.slice(0, Math.max(0, s.ledger.length - 5)).map(t => t.exitT)).sort((a, b) => a - b), extra = list.reduce((a, s) => a + s.ledger.length, 0) - keep; if (extra <= 0 || !all.length) return;
    const cut = all[Math.min(all.length - 1, extra - 1)];
    for (const s of list) while (s.ledger.length > 5 && s.ledger[0].exitT <= cut) { const t = s.ledger.shift(), o = s.old || (s.old = {n: 0, w: 0, net: 0, h: '0'}); o.n++; if (t.net > 0) o.w++; o.net += t.net; o.h = t.h; }
  }
  /* Una vuelta completa. D: documento anterior (o null) · top: símbolos del Screener · on: ¿está encendido? */
  async function round(D, bot, spec, top, on, getCandles, ropts, now) {
    const iv = B.IV_MS[spec.interval], cap = spec.risk.capital, each = cap / spec.universe, inTop = new Set(top);
    D = D ? clone(D) : {startT: now, capital: cap, s: [], curve: [[now, cap]]};
    const by = new Map(D.s.map(s => [s.sym, s])), out = {opened: [], closed: [], stepped: 0, failed: 0}, was = D.on;
    if (!on) { for (const s of D.s) if (s.open) { const x = P.closeOpen(s, now, 'Bot en pausa'); if (x) out.closed.push(Object.assign({sym: s.sym}, x)); } }
    else {
      for (const sym of top) if (!by.has(sym)) { const s = P.newSession({id: bot.id + '-' + sym, v: bot.mainV, spec: specFor(spec, sym), capital: each, startT: now}); s.sym = sym; s.anchorT = freshFrom(now, iv); D.s.push(s); by.set(sym, s); }
        else { const s = by.get(sym); if ((s.out || was === false) && !s.open) { s.last = null; s.anchorT = freshFrom(now, iv); } s.out = false; }
      for (const s of D.s) if (!inTop.has(s.sym)) s.out = true;
      const q = D.s.filter(s => !s.out || s.open), live = q.map(s => Object.assign(s, {status: 'running', spec: specFor(spec, s.sym)})), veto = ropts.gate ? ropts.gate(live) : () => null; let k = 0;
      const work = async () => { while (k < q.length) { const s = q[k++]; if (s.last && now < s.last.t + 2 * iv) continue;
        s.v = bot.mainV; s.status = 'running'; s.curve = s.curve || []; s.notes = s.notes || []; s.gaps = s.gaps || []; const n0 = s.ledger.length, o0 = s.open && s.open.entryT, g = veto(s);
        try { const r = await P.step(s, getCandles, {nova: ropts.nova, gate: s.out ? () => 'Fuera del Screener' : g}, now); s.err = null; if (r.changed) out.stepped++; }
        catch (e) { s.err = String(e.message || e).slice(0, 120); out.failed++; continue; }
        for (const t of s.ledger.slice(n0)) { delete t.reasonIn; out.closed.push(Object.assign({sym: s.sym}, t)); if (t.entryT !== o0) out.opened.push(Object.assign({sym: s.sym}, t)); }
        if (s.open && s.open.entryT !== o0) out.opened.push(Object.assign({sym: s.sym}, s.open)); } };
      await Promise.all(Array.from({length: 6}, work));
    }
    fold(D.s, KEEP); const eq = cap + D.s.reduce((a, s) => a + netOf(s), 0);
    D.curve.push([now, Math.round(eq * 100) / 100]); while (D.curve.length > 600) D.curve = D.curve.filter((p, i, a) => i === 0 || i === a.length - 1 || i % 2);
    D.s = D.s.filter(s => !s.out || s.open || s.ledger.length || s.old); // monedas que salieron de la lista sin haber operado: no se guardan
    for (const s of D.s) { delete s.spec; delete s.curve; if (s.notes) s.notes = s.notes.slice(-3); if (s.gaps) s.gaps = s.gaps.slice(-3); }
    Object.assign(D, {at: now, slot: Math.floor(now / iv), on, v: bot.mainV, capital: cap, retry: out.failed > top.length / 2, net: eq - cap});
    out.doc = D; return out;
  }
  /* Documento del servidor → simulaciones como las que ya sabe dibujar la app */
  function hydrate(D, spec) {
    return (D.s || []).map(s => { let e = s.capital + oldNet(s); const curve = [[s.startT, e]]; for (const t of s.ledger) { e += t.net; curve.push([t.exitT, Math.round(e * 100) / 100]); }
      return Object.assign({}, s, {spec: specFor(spec, s.sym), status: D.on === false ? 'paused' : 'running', grp: 'uni', curve, by: 'servidor', checkedAt: D.at, notes: s.notes || [], gaps: []}); });
  }
  const px = x => (+x).toLocaleString('es', {maximumFractionDigits: x >= 1000 ? 0 : x >= 1 ? 3 : 8});
  function message(bot, spec, r) {
    const names = (a, f) => a.slice(0, 12).map(f).join(', ') + (a.length > 12 ? ` y ${a.length - 12} más` : ''), L = r.opened.filter(t => t.side === 'long'), S = r.opened.filter(t => t.side !== 'long'), net = r.closed.reduce((a, t) => a + t.net, 0), usd = x => (x >= 0 ? '+$' : '−$') + Math.abs(x).toFixed(2), body = [];
    if (L.length) body.push('LONG: ' + names(L, t => `${base(t.sym)} ${px(t.entry)}`)); if (S.length) body.push('SHORT: ' + names(S, t => `${base(t.sym)} ${px(t.entry)}`)); if (r.closed.length) body.push(`Cerró ${r.closed.length} (${usd(net)}): ` + names(r.closed, t => `${base(t.sym)} ${usd(t.net)}`));
    const title = `${bot.name}: ${r.opened.length} ${r.opened.length === 1 ? 'entrada' : 'entradas'} · ${r.closed.length} ${r.closed.length === 1 ? 'cierre' : 'cierres'}`, text = body.join('\n').slice(0, 1500);
    return {title: 'VORTEX · ' + title, body: body.join(' · ').slice(0, 300) + ' · simulación', embed: {title, description: text, color: r.closed.length && net < 0 ? 0xf06b79 : 0x20bf9f, footer: {text: 'Nova Bot Lab · simulación (sin dinero real)'}, timestamp: new Date(r.doc.at).toISOString()}};
  }
  return {round, hydrate, message, fold, freshFrom, specFor};
});
