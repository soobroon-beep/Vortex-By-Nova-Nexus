/* NOVA BOT LAB · examen para dinero real y recomendaciones (puro, sin DOM; pruebas en tests/botlab-exam.test.js).
   Responde con números tres preguntas de cada bot, usando SOLO su simulación en vivo (nunca el backtest):
   · exam():   ¿ya demostró lo suficiente para probarlo con poco dinero real? Diez requisitos; si falta uno, no pasa.
   · advice(): ¿lo dejo, le cambio algo (qué) o lo elimino? Solo recomienda: nada se aplica ni se borra solo.
   · versus(): ¿la versión nueva es de verdad mejor que la anterior, en las mismas velas, o fue suerte?
   «Suerte» se mide remuestreando DÍAS completos (las operaciones de un mismo día se parecen entre sí y no cuentan como pruebas separadas).
   Pasar el examen no garantiza ganancias: dice que el resultado simulado es sólido y que los precios que usó existían de verdad. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(); else root.CCTBotExam = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const DAY = 864e5, NEED = {n: 100, days: 30, pf: 1.2, dd: 20, real: 30, minOrder: 5}, fin = Number.isFinite;
  const sum = a => a.reduce((x, y) => x + y, 0), base = s => String(s || '').replace(/USDT$/, ''), n1 = x => (Math.round(x * 10) / 10).toLocaleString('es');
  const usd = x => (x < 0 ? '−$' : '+$') + Math.abs(x).toLocaleString('es', {maximumFractionDigits: Math.abs(x) < 100 ? 2 : 0});
  const rng = seed => { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  const byDay = (L, f) => { const m = new Map(); for (const t of L) { const d = Math.floor(t.exitT / DAY); m.set(d, (m.get(d) || 0) + f(t)); } return m; };
  /* Probabilidad de que la suma sea positiva y rango del 90 %, remuestreando días. Siempre da lo mismo con los mismos datos. */
  function luck(vals, runs) {
    const n = vals.length, R = rng(7 + n), out = []; if (n < 2) return {p: null, lo: null, hi: null};
    for (let k = 0; k < (runs || 2000); k++) { let s = 0; for (let i = 0; i < n; i++) s += vals[Math.floor(R() * n)]; out.push(s); }
    out.sort((a, b) => a - b); return {p: out.filter(x => x > 0).length / out.length, lo: out[Math.floor(out.length * .05)], hi: out[Math.floor(out.length * .95)]};
  }
  /* Resultado con el precio que de verdad había en BingX cuando el bot avisó (rp al entrar, xp al salir por señal) en lugar del de la vela */
  const realNet = t => { const d = t.side === 'long' ? 1 : -1; return t.net + (fin(t.rp) ? (t.entry - t.rp) * d * t.qty : 0) + (fin(t.xp) ? (t.xp - t.exit) * d * t.qty : 0); };

  function measure(o) { // o: {ledger, capital, startT, now, slipPct, maxDDPct?, extra?: {n, net}}
    const L = (o.ledger || []).filter(t => t && fin(t.net)).slice().sort((a, b) => a.exitT - b.exitT), cap = o.capital || 1, hid = Math.min(0, +o.unreal || 0); // pérdida de lo que sigue abierto: cuenta como si se cerrara hoy (un DCA o un Grid esconden ahí lo que pierden)
    if (hid < 0) L.push({side: 'long', entryT: o.now, exitT: o.now, net: hid, fees: 0, open: 1}); const nets = L.map(t => t.net), net = sum(nets);
    const gw = sum(nets.filter(x => x > 0)), gl = -sum(nets.filter(x => x < 0)), days = Math.max(0, (o.now - o.startT) / DAY), lk = luck([...byDay(L, t => t.net).values()]);
    let eq = cap, pk = cap, dd = 0; for (const x of nets) { eq += x; if (eq > pk) pk = eq; dd = Math.max(dd, (pk - eq) / pk * 100); }
    const half = L.length >> 1, best3 = sum(nets.slice().sort((a, b) => b - a).slice(0, 3)), slip = (o.slipPct || 0) / 100;
    const extraCost = sum(L.map(t => (t.fees || 0) + (fin(t.qty) ? (t.entry + t.exit) * t.qty * slip : 0))), seen = L.filter(t => fin(t.rp)), size = L.filter(t => fin(t.qty)).map(t => t.entry * t.qty).sort((a, b) => a - b);
    return {n: L.length - (hid < 0 ? 1 : 0), L: L.filter(t => !t.open), hid, net, retPct: net / cap * 100, win: L.length ? nets.filter(x => x > 0).length / L.length * 100 : null, pf: gl > 0 ? gw / gl : gw > 0 ? 99 : 0, dd: Math.max(dd, o.maxDDPct || 0), days, p: lk.p, lo: lk.lo, hi: lk.hi,
      h1: sum(nets.slice(0, half)), h2: sum(nets.slice(half)), noBest: net - best3, stress: net - extraCost, seenN: seen.length, seenSim: sum(seen.map(t => t.net)), seenReal: sum(seen.map(realNet)),
      minCap: size.length ? Math.ceil(cap * NEED.minOrder / Math.max(1e-9, size[Math.floor(size.length * .1)]) / 10) * 10 : null};
  }
  /* Diez requisitos. ok: true pasó · false no pasó · null todavía no se puede saber */
  function exam(o) {
    const m = measure(o), few = m.n < 20, it = [], add = (k, t, ok, d) => it.push({k, t, ok, d});
    add('n', `${NEED.n} operaciones cerradas en vivo`, m.n >= NEED.n ? true : null, `Lleva ${m.n}.`);
    add('days', `${NEED.days} días de simulación en vivo`, m.days >= NEED.days ? true : null, `Lleva ${Math.floor(m.days)}.`);
    add('net', 'Gana después de todos los costos', few ? null : m.net > 0 && m.pf >= NEED.pf, few ? 'Faltan operaciones.' : `${usd(m.net)}. Gana ${n1(m.pf)} por cada 1 que pierde (mínimo ${n1(NEED.pf)}).${m.hid < 0 ? ` Ya resta ${usd(m.hid)} de lo que sigue abierto.` : ''}`);
    add('luck', 'No parece suerte', few || m.p == null ? null : m.lo > 0, few || m.p == null ? 'Faltan operaciones.' : `${Math.round(m.p * 100)} % de probabilidad de que gane de verdad (mínimo 95 %).`);
    add('dd', `Caída máxima menor a ${NEED.dd} %`, m.n ? m.dd < NEED.dd : null, `La peor fue de ${n1(m.dd)} %.`);
    add('half', 'Gana en la primera y en la segunda mitad', few ? null : m.h1 > 0 && m.h2 > 0, few ? 'Faltan operaciones.' : `${usd(m.h1)} y ${usd(m.h2)}.`);
    add('few', 'No depende de tres golpes de suerte', few ? null : m.noBest > 0, few ? 'Faltan operaciones.' : `Sin sus 3 mejores operaciones: ${usd(m.noBest)}.`);
    add('cost', 'Aguanta el doble de costos', few ? null : m.stress > 0, few ? 'Faltan operaciones.' : `Con comisión y deslizamiento al doble: ${usd(m.stress)}.`);
    add('real', 'Los precios existían en BingX', m.seenN >= NEED.real ? m.seenReal > 0 : null, m.seenN ? `En ${m.seenN} operaciones medidas: ${usd(m.seenSim)} simulado, ${usd(m.seenReal)} con el precio real.` : 'Se mide desde que el servidor registra el precio real.');
    add('book', 'Su historial está completo', o.verified !== false && !(o.gaps > 0), o.verified === false ? 'El historial fue modificado.' : o.gaps > 0 ? `Tiene ${o.gaps} hueco(s) sin datos.` : 'Sin huecos ni cambios.');
    const pass = it.filter(x => x.ok === true).length, bad = it.filter(x => x.ok === false).length;
    return {items: it, pass, bad, total: it.length, ready: pass === it.length, level: pass === it.length ? 'listo' : bad ? 'no' : 'falta', m};
  }

  /* Grupos que pierden de forma clara (moneda, lado, horario). Se miran muchos a la vez, así que se exige más: 15 operaciones y 97.5 % de seguridad. */
  function leaks(L) {
    const G = {sym: t => t.sym, side: t => t.side, hour: t => Math.floor(new Date(t.entryT).getUTCHours() / 4) * 4}, out = [];
    for (const [k, f] of Object.entries(G)) { const m = {}; for (const t of L) { const g = f(t); if (g != null) (m[g] = m[g] || []).push(t); } const names = Object.keys(m); if (names.length < 2) continue;
      for (const g of names) { const a = m[g], net = sum(a.map(t => t.net)); if (a.length < 15 || net >= 0) continue; const lk = luck([...byDay(a, t => t.net).values()], 4000); if (lk.p != null && lk.p <= .025) out.push({k, g, n: a.length, net}); } }
    return out.sort((a, b) => a.net - b.net).slice(0, 3);
  }
  const mxHour = h => (h + 18) % 24; // centro de México = UTC−6
  const leakText = x => x.k === 'sym' ? `Quítale ${base(x.g)}: perdió ${usd(x.net)} en ${x.n} operaciones.` : x.k === 'side' ? `Déjalo solo con ${x.g === 'long' ? 'ventas' : 'compras'}: las ${x.g === 'long' ? 'compras' : 'ventas'} perdieron ${usd(x.net)} en ${x.n} operaciones.` : `Evita entrar de ${mxHour(+x.g)}:00 a ${mxHour(+x.g + 4)}:00 (hora del centro): perdió ${usd(x.net)} en ${x.n} operaciones.`;
  function advice(o) {
    const e = exam(o), m = e.m, lk = leaks(m.L), tips = lk.map(leakText), bars = o.ivMs ? (o.now - o.startT) / o.ivMs : 0;
    const R = (k, title, why) => ({k, title, why, tips, exam: e});
    if (e.ready) return R('listo', 'Pasó el examen', `Ya puedes pensar en probarlo con poco dinero real (mínimo ${m.minCap ? '$' + m.minCap.toLocaleString('es') : '—'} para que sus órdenes se acepten).`);
    if (!m.n && !o.open && m.days >= 14 && bars >= 80) return R('cambiar', 'No opera: cámbiale las reglas', `En ${Math.floor(m.days)} días no ha encontrado ni una entrada. Sus condiciones casi nunca se cumplen juntas: quítale una.`);
    if (m.n >= 60 && m.p != null && m.p <= .05) return R('eliminar', 'No funciona: te recomiendo eliminarlo', `Perdió ${usd(m.net)} en ${m.n} operaciones y hay ${Math.round((1 - m.p) * 100)} % de probabilidad de que siga perdiendo.`);
    if (m.n >= 30 && m.dd >= 35) return R('eliminar', 'Cae demasiado: te recomiendo eliminarlo', `Llegó a caer ${n1(m.dd)} % de su capital.`);
    if (m.n >= 30 && m.net < 0) return R('cambiar', 'Va perdiendo: hay que cambiarle algo', `${usd(m.net)} en ${m.n} operaciones. Todavía no es seguro que no sirva.${tips.length ? '' : ' No hay una moneda, lado u horario claro que lo explique: prueba otro stop u otro objetivo.'}`);
    if (m.n < 30) return R('esperar', 'Todavía es pronto', `Lleva ${m.n} operaciones; con menos de 30 cualquier resultado puede ser suerte.`);
    return R('seguir', tips.length ? 'Va ganando, y puede mejorar' : 'Va bien: déjalo seguir', `${usd(m.net)} en ${m.n} operaciones. Cumple ${e.pass} de ${e.total} requisitos para dinero real.`);
  }

  /* Junta las simulaciones de un bot (una por moneda) en lo que piden exam() y advice(). verify = CCTBotPaper.verify */
  function inputOf(spec, ss, now, ivMs, verify, curve0) {
    const l = (ss || []).filter(Boolean); if (!l.length) return null; const cap = sum(l.map(s => s.capital)), ledger = l.flatMap(s => (s.ledger || []).map(t => Object.assign({sym: (s.spec && s.spec.symbol) || s.sym}, t)));
    let pk = -Infinity, dd = 0; const see = e => { if (e > pk) pk = e; dd = Math.max(dd, (pk - e) / pk * 100); };
    if (curve0) for (const p of curve0) see(p[1]);
    else { const T = [...new Set(l.flatMap(s => (s.curve || []).map(p => p[0])))].sort((a, b) => a - b), last = l.map(s => s.capital), ix = l.map(() => 0); for (const t of T) { l.forEach((s, k) => { const c = s.curve || []; while (ix[k] < c.length && c[ix[k]][0] <= t) last[k] = c[ix[k]++][1]; }); see(sum(last)); } }
    return {ledger, capital: cap, startT: Math.min(...l.map(s => s.startT)), now, slipPct: (spec.costs || {}).slipPct, ivMs, maxDDPct: dd, open: l.some(s => s.open), unreal: sum(l.map(s => s.open && fin(s.open.unreal) ? s.open.unreal : 0)), verified: !verify || l.every(s => verify(s)), gaps: sum(l.map(s => (s.gaps || []).filter(g => !/pausa/i.test(g.why || '')).length))};
  }

  /* Versión nueva contra la anterior corridas en las MISMAS velas: a, b = {ledger, capital, unreal} */
  function versus(a, b) {
    const f = (x, s) => byDay(x.ledger || [], t => s * t.net / x.capital * 100), A = f(a, 1), D = new Map(A); for (const [d, v] of f(b, -1)) D.set(d, (D.get(d) || 0) + v);
    const ret = x => (sum((x.ledger || []).map(t => t.net)) + (x.unreal || 0)) / x.capital * 100, lk = luck([...D.values()]), ra = ret(a), rb = ret(b);
    return {nNew: (a.ledger || []).length, nOld: (b.ledger || []).length, retNew: ra, retOld: rb, diff: ra - rb, p: lk.p};
  }
  return {NEED, luck, realNet, measure, exam, leaks, advice, versus, inputOf};
});
