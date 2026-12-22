/* NOVA BOT LAB · bots que siguen al Screener completo (Nova 15 minutos, Nova 1 hora, Nova 4 horas). Solo simulación: nunca envía órdenes reales.
   · Una simulación por moneda del Screener (las 50 con más volumen, la misma lista). El capital se reparte por igual: cada moneda usa capital / 50.
   · Entra al precio de cierre de la vela donde el indicador Nova Nexus marca LONG o SHORT, en cuanto esa vela cierra.
   · Si una moneda sale de la lista, su operación abierta sigue hasta cerrar, pero ya no abre otra. Si regresa, solo cuentan las señales nuevas.
   · round() lo corre el servidor (scripts/botlab-retrain.js); hydrate() lo usa la app para enseñarlo. Pruebas en tests/botlab-universe.test.js.
   · Cada bot aprende por su cuenta y por moneda (learn, una vez al día en scripts/bots-learn.js): qué stop y take profit le quedan mejor y si le conviene operarla.
     3 pérdidas seguidas + mal historial en esa temporalidad → pasa a observación (se simula aparte, sin contar) y vuelve cuando mejora. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./botlab-engine.js'), require('./botlab-paper.js')); else root.CCTBotUni = factory(root.CCTBotLab, root.CCTBotPaper);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (B, P) {
  'use strict';
  const clone = o => JSON.parse(JSON.stringify(o)), KEEP = 3000, base = s => String(s).replace(/USDT$/, '');
  const specFor = (spec, sym, lr) => { const s = clone(spec); s.symbol = sym; if (lr && lr.sl) { s.risk.sl = {type: 'atr', v: lr.sl}; s.risk.ladder = lr.tp.slice(); } s.live = true; for (const k of ['basket', 'intervals', 'universe', 'learn']) delete s[k]; return s; };
  const slim = s => { delete s.spec; delete s.curve; delete s.notes; delete s.gaps; s.ledger = s.ledger.slice(-WATCH).map(t => ({side: t.side, entryT: t.entryT, exitT: t.exitT, entry: t.entry, exit: t.exit, net: t.net, h: t.h})); };
  const oldNet = s => s.old ? s.old.net : 0, netOf = s => s.cash - s.capital + (s.open ? s.open.unreal || 0 : 0);
  /* Desde qué vela puede decidir una moneda que empieza ahora: la que acaba de cerrar si la señal está fresca; si no, la siguiente */
  function freshFrom(now, iv) { const slot = Math.floor(now / iv) * iv, late = now - slot; return late <= Math.max(6 * 6e4, Math.min(20 * 6e4, iv * .1)) ? slot - iv : slot; }
  /* El libro no crece sin fin: las operaciones más viejas se resumen (cuántas, ganadas, neto) sin romper la cadena de hashes */
  function fold(list, keep) {
    const all = list.flatMap(s => s.ledger.slice(0, Math.max(0, s.ledger.length - 5)).map(t => t.exitT)).sort((a, b) => a - b), extra = list.reduce((a, s) => a + s.ledger.length, 0) - keep; if (extra <= 0 || !all.length) return;
    const cut = all[Math.min(all.length - 1, extra - 1)];
    for (const s of list) while (s.ledger.length > 5 && s.ledger[0].exitT <= cut) { const t = s.ledger.shift(), o = s.old || (s.old = {n: 0, w: 0, net: 0, h: '0'}); o.n++; if (t.net > 0) o.w++; o.net += t.net; o.h = t.h; }
  }
  /* ───────── Aprendizaje ───────── */
  const STRIKES = 3, WATCH = 3, K_CFG = 400, K_HIST = 60, BARS = {'15m': 17000, '1h': 16000, '4h': 8000};
  const CFG = [1, 1.5, 2, 3, 4].flatMap(sl => [[1, 1.75, 2.75], [1.5, 2.5, 4], [2, 3.5, 5.5], [3, 5, 8]].map(tp => ({sl, tp}))), BASE = CFG.findIndex(c => c.sl === 1 && c.tp[0] === 1.5);
  /* Las mismas reglas del bot en vivo sobre velas pasadas. r = resultado en veces lo arriesgado, con comisiones y tope de apalancamiento */
  function simulate(C, sg, cf, iv, costs, lev) {
    const fee = costs.feePct / 100, slip = costs.slipPct / 100, R = [], by = new Map(sg.map(s => [s.i, s])); let p = null;
    const fund = (costs.fundPct != null ? costs.fundPct : B.FUND_PCT) / 100, end = (px, i, tp, sig) => { const d = p.d, x = tp ? px : px * (1 - d * slip); R.push({a: p.t, b: C[i].t + iv, r: ((x - p.e) * d - (x + p.e) * fee - p.e * fund * B.fundTimes(p.t, C[i].t + (sig ? iv : 0))) / p.risk * Math.min(1, p.risk / p.e * lev)}); p = null; };
    for (let i = 0; i < C.length; i++) { const c = C[i];
      if (p) { const d = p.d, bad = d > 0 ? c.l : c.h, good = d > 0 ? c.h : c.l;
        if ((bad - p.sl) * d <= 0) end(d > 0 ? Math.min(p.sl, c.o) : Math.max(p.sl, c.o), i); else if ((good - p.tp[2]) * d >= 0) end(d > 0 ? Math.max(p.tp[2], c.o) : Math.min(p.tp[2], c.o), i, true); else if ((good - p.tp[1]) * d >= 0) p.sl = p.tp[0]; else if ((good - p.tp[0]) * d >= 0 && (p.sl - p.e) * d < 0) p.sl = p.e; }
      const s = by.get(i); if (!s) continue; const d = s.side === 'buy' ? 1 : -1; if (p && p.d !== d) end(c.c, i, false, true);
      if (!p) { const a = Math.abs(c.c - s.sl); const e = c.c * (1 + d * slip), sl = c.c - d * a * cf.sl; if (a > 0) p = {d, t: c.t + iv, c: c.c, e, sl, risk: Math.abs(e - sl), tp: cf.tp.map(x => c.c + d * a * x)}; } }
    return R;
  }
  const sum = L => ({n: L.length, z: L.reduce((a, x) => a + x.r, 0), w: L.filter(x => x.r > 0).length});
  /* Lo que se aprende de todas las monedas pesa sobre lo de cada una: con poca historia propia usa lo que le sirve al grupo; con mucha, manda la suya (así no confunde suerte con aprendizaje) */
  async function learn(spec, syms, getCandles, nova, now) {
    const iv = B.IV_MS[spec.interval], T = {}, q = [...new Set(syms)]; let k = 0;
    const work = async () => { while (k < q.length) { const sym = q[k++]; try { const C = await getCandles(sym, spec.interval, BARS[spec.interval] || 8000); if (C.length < 900) continue; const sg = nova.compute(C, {}).signals.filter(s => s.i >= 300); T[sym] = CFG.map(c => sum(simulate(C, sg, c, iv, spec.costs, spec.risk.maxLeverage / (spec.risk.riskPct / 100)))); } catch {} } };
    await Promise.all(Array.from({length: 4}, work)); return choose(T, now);
  }
  function choose(T, now) {
    const names = Object.keys(T); if (!names.length) return null; const pool = CFG.map((_, i) => { const n = names.reduce((a, s) => a + T[s][i].n, 0); return n ? names.reduce((a, s) => a + T[s][i].z, 0) / n : 0; }), best = pool.indexOf(Math.max(...pool)), by = {}, r3 = x => Math.round(x * 1000) / 1000;
    for (const s of names) { let bi = best, bv = -Infinity; CFG.forEach((_, i) => { const v = (T[s][i].z + K_CFG * pool[i]) / (T[s][i].n + K_CFG); if (v > bv) { bv = v; bi = i; } }); const x = T[s][bi]; by[s] = Object.assign({}, CFG[bi], {n: x.n, win: x.n ? Math.round(x.w / x.n * 100) : null, a: x.n ? r3(x.z / x.n) : 0, h: r3((x.z + K_HIST * pool[bi]) / (x.n + K_HIST))}); }
    return {at: now, by, pool: Object.assign({}, CFG[best], {n: 0, a: r3(pool[best]), h: r3(pool[best])}), base: r3(pool[BASE])};
  }
  const cfgText = l => `stop ${l.sl}× y TP ${l.tp.join(' / ')}×`, note = (D, t, k, sym, text) => { (D.notes = D.notes || []).push({t, k, sym, text}); if (D.notes.length > 150) D.notes.splice(0, D.notes.length - 150); };
  /* Aplica lo aprendido a cada moneda (las operaciones ya abiertas conservan su stop y sus TP) y deja una nota resumen */
  function applyLearn(D, L, now) {
    const first = !D.lat, list = D.s.filter(s => !s.out); let ch = 0; const cnt = {};
    for (const s of D.s) { const l = L.by[s.sym] || L.pool, o = s.lr; if (l.sl && (!o || o.sl !== l.sl || o.tp[0] !== l.tp[0])) ch++; s.lr = clone(l); }
    if (D.lat === L.at) return; D.lat = L.at; for (const s of list) { if (!s.lr.sl) continue; const t = cfgText(s.lr); cnt[t] = (cnt[t] || 0) + 1; }
    const top = Object.entries(cnt).sort((a, b) => b[1] - a[1])[0], rank = list.filter(s => s.lr.n >= 10).sort((a, b) => b.lr.h - a.lr.h), nm = l => l.map(s => base(s.sym)).join(', ');
    if (first || ch) note(D, now, 'ajuste', null, `${first ? 'Primer estudio' : 'Nuevo estudio'} de ${list.length} monedas: ${ch} ${ch === 1 ? 'cambió' : 'cambiaron'} de stop y take profit. ${top ? `Lo más usado: ${top[0]} ATR (${top[1]} monedas).` : ''}`);
    if (rank.length >= 6) note(D, now, 'estudio', null, `Con esta estrategia, en su historial las mejores son ${nm(rank.slice(0, 3))} y las peores ${nm(rank.slice(-3).reverse())}.`);
  }
  /* Después de cada vuelta: ¿alguna moneda pasa a observación o vuelve? */
  function judge(D, s, closed, now, iv) {
    const usd = x => (x >= 0 ? '+$' : '−$') + Math.abs(x).toFixed(2), b = base(s.sym), h = s.lr ? s.lr.h : 0; if (!s.lr) return; // antes de su primer estudio opera todas
    if (s.off) { const w = s.sh ? s.sh.ledger.slice(-WATCH) : [], up = w.length >= WATCH && w.reduce((a, t) => a + t.net, 0) > 0;
      if (up || (s.lr && h >= 0)) { note(D, now, 'vuelve', s.sym, `${b} vuelve a operar: ${up ? `mejoró en sus últimas ${WATCH} señales en observación` : 'su historial en esta temporalidad ya es positivo'}.`); s.off = null; s.sh = null; s.k = 0; if (!s.open) { s.last = null; s.anchorT = freshFrom(now, iv); } } return; }
    for (const t of closed) { s.k = t.net < 0 ? (s.k || 0) + 1 : 0; s.kn = t.net < 0 ? (s.kn || 0) + t.net : 0; if (s.k < STRIKES) continue;
      if (h < 0) { s.off = now; s.sh = null; note(D, now, 'pausa', s.sym, `Dejo de operar ${b}: perdió ${s.k} seguidas (${usd(s.kn)}) y su historial con esta estrategia también es malo. Queda en observación.`); return; }
      if (s.k === STRIKES) note(D, now, 'racha', s.sym, `${b} perdió ${s.k} seguidas (${usd(s.kn)}), pero su historial en esta temporalidad es bueno: la sigo operando.`); }
  }
  /* Una vuelta completa. D: documento anterior (o null) · top: símbolos del Screener · on: ¿está encendido? */
  async function round(D, bot, spec, top, on, getCandles, ropts, now) {
    const iv = B.IV_MS[spec.interval], cap = spec.risk.capital, each = cap / spec.universe, inTop = new Set(top);
    D = D ? clone(D) : {startT: now, capital: cap, s: [], curve: [[now, cap]]};
    const by = new Map(D.s.map(s => [s.sym, s])), out = {opened: [], closed: [], stepped: 0, failed: 0}, was = D.on;
    if (!on) { for (const s of D.s) if (s.open) { const x = P.closeOpen(s, now, 'Bot en pausa'); if (x) out.closed.push(Object.assign({sym: s.sym}, x)); } }
    else {
      for (const sym of top) if (!by.has(sym)) { const s = P.newSession({id: bot.id + '-' + sym, v: bot.mainV, spec: specFor(spec, sym), capital: each, startT: now}); s.sym = sym; s.anchorT = freshFrom(now, iv); D.s.push(s); by.set(sym, s); }
        else { const s = by.get(sym); if (was === false) s.sh = null; if ((s.out || was === false) && !s.open) { s.last = null; s.anchorT = freshFrom(now, iv); } s.out = false; }
      for (const s of D.s) if (!inTop.has(s.sym)) s.out = true;
      if (ropts.learn) applyLearn(D, ropts.learn, now);
      const q = D.s.filter(s => !s.out || s.open), live = q.map(s => Object.assign(s, {status: 'running', spec: specFor(spec, s.sym, s.lr)})), veto = ropts.gate ? ropts.gate(live) : () => null; let k = 0;
      const work = async () => { while (k < q.length) { const s = q[k++], sees = s.off && !s.out; if (sees && !s.sh) { s.sh = P.newSession({id: 'obs', v: bot.mainV, spec: specFor(spec, s.sym, s.lr), capital: each, startT: now}); s.sh.anchorT = freshFrom(now, iv); }
        if (sees && !(s.sh.last && now < s.sh.last.t + 2 * iv)) { const o = s.sh; Object.assign(o, {spec: specFor(spec, s.sym, s.lr), curve: [], notes: [], gaps: []}); try { await P.step(o, getCandles, {nova: ropts.nova}, now); judge(D, s, [], now, iv); } catch {} slim(o); }
        if (s.off && !s.open) continue; // en observación: no abre nada de verdad
        if (s.last && now < s.last.t + 2 * iv) continue;
        s.v = bot.mainV; s.status = 'running'; s.curve = s.curve || []; s.notes = s.notes || []; s.gaps = s.gaps || []; const n0 = s.ledger.length, o0 = s.open && s.open.entryT, g = veto(s);
        try { const r = await P.step(s, getCandles, {nova: ropts.nova, gate: s.out ? () => 'Fuera del Screener' : s.off ? () => 'En observación' : g}, now); s.err = null; if (r.changed) out.stepped++; if (ropts.quote) P.stamp(s, n0, o0, ropts.quote, now); }
        catch (e) { s.err = String(e.message || e).slice(0, 120); out.failed++; continue; }
        if (!s.off) judge(D, s, s.ledger.slice(n0), now, iv);
        for (const t of s.ledger.slice(n0)) { delete t.reasonIn; out.closed.push(Object.assign({sym: s.sym}, t)); if (t.entryT !== o0) out.opened.push(Object.assign({sym: s.sym}, t)); }
        if (s.open && s.open.entryT !== o0) out.opened.push(Object.assign({sym: s.sym}, s.open)); } };
      await Promise.all(Array.from({length: 6}, work));
    }
    fold(D.s, KEEP); const eq = cap + D.s.reduce((a, s) => a + netOf(s), 0);
    D.curve.push([now, Math.round(eq * 100) / 100]); while (D.curve.length > 600) D.curve = D.curve.filter((p, i, a) => i === 0 || i === a.length - 1 || i % 2);
    D.s = D.s.filter(s => !s.out || s.open || s.ledger.length || s.old || s.off); // monedas que salieron de la lista sin haber operado: no se guardan
    for (const s of D.s) { if (s.sh) slim(s.sh); delete s.spec; delete s.curve; if (s.notes) s.notes = s.notes.slice(-3); if (s.gaps) s.gaps = s.gaps.slice(-3); }
    Object.assign(D, {at: now, slot: Math.floor(now / iv), on, v: bot.mainV, capital: cap, retry: out.failed > top.length / 2, net: eq - cap});
    out.doc = D; return out;
  }
  /* Documento del servidor → simulaciones como las que ya sabe dibujar la app */
  function hydrate(D, spec) {
    return (D.s || []).map(s => { let e = s.capital + oldNet(s); const curve = [[s.startT, e]]; for (const t of s.ledger) { e += t.net; curve.push([t.exitT, Math.round(e * 100) / 100]); }
      return Object.assign({}, s, {spec: specFor(spec, s.sym, s.lr), status: D.on === false ? 'paused' : 'running', grp: 'uni', curve, by: 'servidor', checkedAt: D.at, notes: s.notes || [], gaps: []}); });
  }
  const px = x => (+x).toLocaleString('es', {maximumFractionDigits: x >= 1000 ? 0 : x >= 1 ? 3 : 8});
  function message(bot, spec, r) {
    const names = (a, f) => a.slice(0, 12).map(f).join(', ') + (a.length > 12 ? ` y ${a.length - 12} más` : ''), L = r.opened.filter(t => t.side === 'long'), S = r.opened.filter(t => t.side !== 'long'), net = r.closed.reduce((a, t) => a + t.net, 0), usd = x => (x >= 0 ? '+$' : '−$') + Math.abs(x).toFixed(2), body = [];
    if (L.length) body.push('LONG: ' + names(L, t => `${base(t.sym)} ${px(t.entry)}`)); if (S.length) body.push('SHORT: ' + names(S, t => `${base(t.sym)} ${px(t.entry)}`)); if (r.closed.length) body.push(`Cerró ${r.closed.length} (${usd(net)}): ` + names(r.closed, t => `${base(t.sym)} ${usd(t.net)}`));
    for (const x of (r.doc.notes || []).filter(x => x.t === r.doc.at && /^(pausa|vuelve)$/.test(x.k)).slice(0, 5)) body.push(x.text);
    const title = `${bot.name}: ${r.opened.length} ${r.opened.length === 1 ? 'entrada' : 'entradas'} · ${r.closed.length} ${r.closed.length === 1 ? 'cierre' : 'cierres'}`, text = body.join('\n').slice(0, 1500);
    return {title: 'VORTEX · ' + title, body: body.join(' · ').slice(0, 300) + ' · simulación', embed: {title, description: text, color: r.closed.length && net < 0 ? 0xf06b79 : 0x20bf9f, footer: {text: 'Nova Bot Lab · simulación (sin dinero real)'}, timestamp: new Date(r.doc.at).toISOString()}};
  }
  return {round, hydrate, message, fold, freshFrom, specFor, learn, choose, simulate, judge, applyLearn, cfgText, CFG, BASE, STRIKES};
});
