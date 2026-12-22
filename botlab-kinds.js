/* NOVA BOT LAB · bots DCA y Grid (puro, sin DOM; pruebas en tests/botlab-kinds.test.js).
   Un solo simulador que avanza vela por vela con un estado que se puede guardar: el backtest y la simulación en vivo usan EXACTAMENTE el mismo código.
   Reglas de honestidad:
   · Dentro de la vela se supone el recorrido apertura → extremo más cercano → extremo contrario → cierre. Una orden límite solo se llena si el precio la ATRAVIESA (tocarla no basta).
   · Las órdenes límite pagan comisión de maker y las de mercado (primera compra, stop) la normal más deslizamiento. Se cobra financiación cada 8 h.
   · Lo que sigue abierto cuenta con su pérdida del momento: un DCA o un Grid casi nunca «pierde» en sus cierres, la pérdida se esconde en lo que no ha cerrado.
   · Con apalancamiento, si la pérdida se come el capital se registra la LIQUIDACIÓN. */
(function (root, factory) { if (typeof module === 'object' && module.exports) module.exports = factory(); else root.CCTBotKinds = factory(); })(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const FUND_MS = 288e5, MMR = .005, DAY = 864e5, num = v => typeof v === 'number' && Number.isFinite(v), r2 = x => Math.round(x * 100) / 100;
  const DEF = {
    dca: {side: 'long', basePct: 5, soPct: 5, soMax: 5, stepPct: 1.5, stepK: 1.2, volK: 1.4, tpPct: 1.5, slPct: 0, lev: 1, start: 'siempre', rsiN: 14, rsiV: 35, cool: 1},
    grid: {dir: 'long', rangePct: 10, n: 20, mode: 'geo', stopPct: 5, lev: 1, renew: true}
  };
  const LIM = {dca: {basePct: [.5, 100], soPct: [.5, 100], soMax: [0, 20], stepPct: [.2, 20], stepK: [.8, 3], volK: [.5, 3], tpPct: [.2, 50], slPct: [0, 90], lev: [1, 10], rsiN: [2, 100], rsiV: [1, 99], cool: [0, 500]}, grid: {rangePct: [1, 60], n: [2, 150], stopPct: [0, 50], lev: [1, 10]}};
  const cfg = sp => Object.assign({}, DEF[sp.kind], sp[sp.kind] || {});
  /* Escalera del DCA: distancia (%) de cada compra extra y cuánto capital usa; total = % del capital si se llenan todas */
  function ladder(d) { const L = []; let dev = 0, step = d.stepPct, vol = d.soPct, tot = d.basePct; for (let i = 0; i < d.soMax; i++) { dev += step; L.push({dev, vol}); tot += vol; step *= d.stepK; vol *= d.volK; } return {L, total: tot, maxDev: dev}; }
  function validate(sp) {
    const er = [], c = cfg(sp), names = {basePct: 'Primera compra', soPct: 'Compra extra', soMax: 'Número de compras extra', stepPct: 'Distancia', stepK: 'Aumento de distancia', volK: 'Aumento de tamaño', tpPct: 'Ganancia objetivo', slPct: 'Stop loss', lev: 'Apalancamiento', rsiN: 'Periodo del RSI', rsiV: 'Nivel del RSI', cool: 'Espera', rangePct: 'Rango', n: 'Número de líneas', stopPct: 'Stop fuera del rango'};
    for (const [k, [a, b]] of Object.entries(LIM[sp.kind] || {})) if (!num(c[k]) || c[k] < a || c[k] > b) er.push(`${names[k]}: debe estar entre ${a} y ${b}`);
    if (er.length) return er;
    if (sp.kind === 'dca') { const l = ladder(c); if (!['long', 'short'].includes(c.side)) er.push('Dirección inválida'); if (c.soMax % 1) er.push('Número de compras extra: debe ser entero');
      if (l.total > 100 * c.lev + 1e-6) er.push(`Las compras suman ${Math.round(l.total)} % del capital y con ${c.lev}x solo alcanza para ${100 * c.lev} %. Baja el número o el tamaño de las compras.`); if (l.maxDev >= 95) er.push(`La última compra quedaría a ${Math.round(l.maxDev)} % de distancia: baja la distancia o el número de compras.`); }
    if (sp.kind === 'grid') { if (!['long', 'short', 'neutral'].includes(c.dir)) er.push('Dirección inválida'); if (c.n % 1) er.push('Número de líneas: debe ser entero');
      const gap = 2 * c.rangePct / c.n; if (gap < 4 * ((sp.costs || {}).makerPct || .02) + .05) er.push(`Las líneas quedarían a ${r2(gap)} % entre sí: la comisión se comería la ganancia. Usa menos líneas o un rango más ancho.`); }
    return er;
  }
  const sideTxt = s => s === 'short' ? 'ventas (corto)' : 'compras';
  function describe(sp) {
    const c = cfg(sp), L = [];
    if (sp.kind === 'dca') { const l = ladder(c);
      L.push(`**Qué hace (DCA):** ${c.side === 'short' ? 'vende en corto' : 'compra'} con ${c.basePct} % del capital ${c.start === 'rsi' ? `cuando el RSI ${c.rsiN} está ${c.side === 'short' ? 'arriba de ' + (100 - c.rsiV) : 'abajo de ' + c.rsiV}` : 'en cuanto queda libre'}. Si el precio va en contra, ${c.side === 'short' ? 'vende' : 'compra'} hasta ${c.soMax} veces más y mejora su precio promedio.`);
      if (l.L.length) L.push(`**Compras extra a:** ${l.L.map(x => `−${r2(x.dev)} % (${r2(x.vol)} %)`).join(', ')}. En total usa hasta ${r2(l.total)} % del capital.`.replace(/−/g, c.side === 'short' ? '+' : '−'));
      L.push(`**Cierra todo** al ganar ${c.tpPct} % sobre su precio promedio${c.slPct ? ` o al perder ${c.slPct} % desde la primera compra` : ''}.`);
      L.push(c.slPct ? `**Riesgo:** ${c.lev}x.` : `**Cuidado: no tiene stop loss.** Si el precio cae más de ${r2(l.maxDev)} % y no regresa, la posición se queda abierta perdiendo${c.lev > 1 ? ` y con ${c.lev}x puede liquidarse` : ''}.`);
    } else {
      L.push(`**Qué hace (Grid):** pone ${c.n} líneas en un rango de ±${c.rangePct} % alrededor del precio al encenderse y gana en cada ida y vuelta entre dos líneas. Modo ${c.dir === 'neutral' ? 'neutral (compra abajo, vende en corto arriba)' : c.dir === 'short' ? 'corto' : 'largo'}, ${c.lev}x.`);
      L.push(c.stopPct ? `**Stop:** cierra todo si el precio se sale ${c.stopPct} % del rango.${c.renew ? ' Luego arma otra rejilla alrededor del precio nuevo.' : ' Después se queda apagado.'}` : `**Cuidado: no tiene stop.** Si el precio se sale del rango se queda con la posición abierta perdiendo.`);
      L.push('**Funciona mejor** en mercado lateral. En una tendencia fuerte en su contra pierde.');
    }
    return L;
  }
  const costs = sp => { const c = sp.costs || {}; return {fee: (c.feePct || 0) / 100, slip: (c.slipPct || 0) / 100, maker: (num(c.makerPct) ? c.makerPct : Math.min(.02, c.feePct || 0)) / 100, fund: (num(c.fundPct) ? c.fundPct : .01) / 100}; };
  const fundN = (a, b) => Math.max(0, Math.floor(b / FUND_MS) - Math.floor(a / FUND_MS));

  /* st = estado completo y serializable. cash = capital + lo realizado − comisiones pagadas */
  const init = (sp, capital, t) => ({k: sp.kind, cash: capital, cap: capital, t, pos: null, cool: 0, grid: null, dead: '', n: 0});
  const pnl = (p, px) => (px - p.avg) * p.qty * (p.side === 'long' ? 1 : -1);
  function held(st) { // posición total: {q neta, notional a px, pnl a px}
    if (st.pos) { const p = st.pos; return {list: [{side: p.side, avg: p.avg, qty: p.qty}]}; }
    if (st.grid) return {list: st.grid.c.filter(x => x.h).map(x => ({side: x.d > 0 ? 'long' : 'short', avg: x.h, qty: x.q}))}; return {list: []};
  }
  const openPnl = (st, px) => held(st).list.reduce((a, p) => a + pnl(p, px), 0);
  const equity = (st, px) => st.cash + openPnl(st, px);
  /* Precio al que la cuenta se queda sin margen de mantenimiento yendo de a hacia b (null = no llega) */
  function liqAt(st, a, b) {
    const L = held(st).list; if (!L.length) return null; let q = 0, base = 0, gross = 0; for (const p of L) { const d = p.side === 'long' ? 1 : -1; q += d * p.qty; base += d * p.qty * p.avg; gross += p.qty; }
    const f = x => st.cash + q * x - base - MMR * gross * x; if (f(b) > 0) return null; if (f(a) <= 0) return a; const x = (base - st.cash) / (q - MMR * gross); return Number.isFinite(x) ? Math.min(Math.max(x, Math.min(a, b)), Math.max(a, b)) : b;
  }

  function step(st, c, iv, sp, go, gate) { // avanza UNA vela cerrada. go: ¿la señal de inicio estaba activa al cerrar la vela anterior? → operaciones cerradas
    const o = cfg(sp), K = costs(sp), out = [], t1 = c.t + iv; if (st.dead) { st.t = c.t; return out; }
    const lowFirst = (c.o - c.l) <= (c.h - c.o), path = lowFirst ? [c.o, c.l, c.h, c.c] : [c.o, c.h, c.l, c.c];
    const pay = x => { st.cash -= x; return x; };
    const fundAll = () => { const k = fundN(st.t, c.t); if (!k) return; if (st.pos) { const f = pay(st.pos.avg * st.pos.qty * K.fund * k); st.pos.fee += f; st.pos.fund += f; } if (st.grid) for (const x of st.grid.c) if (x.h) { const f = pay(x.h * x.q * K.fund * k); x.f += f; x.fu = (x.fu || 0) + f; } };
    fundAll();
    const liquidate = px => { for (const p of held(st).list) out.push({side: p.side, entryT: st.pos ? st.pos.t : st.grid.t, exitT: c.t, entry: p.avg, exit: px, qty: p.qty, net: pnl(p, px) - (st.pos ? st.pos.fee : 0), fees: st.pos ? st.pos.fee : 0, why: 'LIQUIDACIÓN: se acabó el margen'}); st.cash += openPnl(st, px); st.cash = Math.max(0, st.cash); st.pos = null; st.grid = null; st.dead = 'Se liquidó: perdió todo su margen'; };

    if (sp.kind === 'dca') {
      const d = o.side === 'long' ? 1 : -1, lad = ladder(o).L;
      const refresh = p => { p.tp = p.avg * (1 + d * o.tpPct / 100); p.sl = o.slPct ? p.base * (1 - d * o.slPct / 100) : null; };
      const close = (px, why, fee) => { const p = st.pos, f = pay(px * p.qty * fee), g = pnl(p, px); st.cash += g; out.push({side: p.side, entryT: p.t, exitT: c.t, entry: p.avg, exit: px, qty: p.qty, net: g - p.fee - f, fees: p.fee + f, fund: p.fund, why, fills: p.n, bars: p.b, tp: p.tp, sl: p.sl}); st.pos = null; st.cool = o.cool; };
      if (st.pos) st.pos.b++; else if (st.cool > 0) st.cool--; else if (go) { const veto = gate && gate(c.t, o.side); if (!veto && st.cash > 0) { const px = c.o * (1 + d * K.slip), eq0 = st.cash, qty = eq0 * o.basePct / 100 / px, f = pay(px * qty * K.fee); st.pos = {side: o.side, t: c.t, base: px, avg: px, qty, eq0, n: 1, fee: f, fund: 0, b: 0}; refresh(st.pos); } }
      for (let i = 0; i < 3 && st.pos; i++) { let a = path[i]; const b = path[i + 1], dir = Math.sign(b - a); if (!dir) continue;
        if (dir === d) { const p = st.pos; if ((b - p.tp) * d > 0) close((a - p.tp) * d > 0 ? a : p.tp, `Objetivo +${o.tpPct} %`, K.maker); }
        else while (st.pos) { const p = st.pos, nx = lad[p.n - 1], so = nx ? p.base * (1 - d * nx.dev / 100) : null, hit = x => x != null && (b - x) * d < 0;
          const lq = liqAt(st, a, b), near = [so != null && hit(so) ? ['so', so] : null, p.sl != null && hit(p.sl) ? ['sl', p.sl] : null, lq != null ? ['liq', lq] : null].filter(Boolean).sort((x, y) => (y[1] - x[1]) * d); if (!near.length) break; const [k, lv] = near[0], px = (a - lv) * d < 0 ? a : lv;
          if (k === 'liq') { liquidate(px); return out; } if (k === 'sl') { close(px * (1 - d * K.slip), 'Stop loss', K.fee); break; }
          const q = p.eq0 * nx.vol / 100 / px; p.fee += pay(px * q * K.maker); p.avg = (p.avg * p.qty + px * q) / (p.qty + q); p.qty += q; p.n++; refresh(p); a = px; }
      }
    } else {
      const build = px => { const R = o.rangePct / 100, lo = px * (1 - R), hi = px * (1 + R), n = o.n, lv = Array.from({length: n + 1}, (_, i) => o.mode === 'geo' ? lo * Math.pow(hi / lo, i / n) : lo + (hi - lo) * i / n), usd = st.cash * o.lev * .97 / n;
        st.grid = {t: c.t, px, lo, hi, trips: 0, c: lv.slice(0, n).map((a, k) => { const b = lv[k + 1], D = o.dir === 'long' ? 1 : o.dir === 'short' ? -1 : a < px ? 1 : -1; return {a, b, d: D, q: usd / px, h: 0, f: 0, t: 0}; })};
        for (const x of st.grid.c) if (x.d > 0 ? x.a >= px : x.b <= px) { x.h = px * (1 + x.d * K.slip); x.f = pay(x.h * x.q * K.fee); x.t = c.t; } };
      const closeAll = (px, why) => { for (const s of ['long', 'short']) { const L = st.grid.c.filter(x => x.h && (x.d > 0) === (s === 'long')); if (!L.length) continue; const q = L.reduce((a, x) => a + x.q, 0), avg = L.reduce((a, x) => a + x.h * x.q, 0) / q, f0 = L.reduce((a, x) => a + x.f, 0), f = pay(px * q * K.fee), g = (px - avg) * q * (s === 'long' ? 1 : -1); st.cash += g; out.push({side: s, entryT: Math.min(...L.map(x => x.t)), exitT: c.t, entry: avg, exit: px, qty: q, net: g - f0 - f, fees: f0 + f, fund: L.reduce((a, x) => a + (x.fu || 0), 0), why, fills: L.length}); } st.grid = null; };
      if (!st.grid) { if (st.cool > 0) { st.cool--; st.t = c.t; return out; } if (gate && gate(c.t, o.dir === 'short' ? 'short' : 'long')) { st.t = c.t; return out; } build(c.o); }
      for (let i = 0; i < 3 && st.grid; i++) { const a = path[i], b = path[i + 1], up = b > a; if (a === b) continue; const G = st.grid, s = up ? G.hi * (1 + o.stopPct / 100) : G.lo * (1 - o.stopPct / 100), stop = o.stopPct && (up ? b >= s : b <= s) ? s : null, lim = stop == null ? b : stop, lq = liqAt(st, a, lim);
        /* cruces en orden: cada línea se atraviesa una vez por tramo */
        const ev = []; for (const x of G.c) { const L = up ? x.b : x.a, crossed = up ? L >= a && lim > L : L <= a && lim < L; if (!crossed) continue; if (x.d > 0 ? (up ? x.h : !x.h) : (up ? !x.h : x.h)) ev.push([L, x]); }
        ev.sort((x, y) => up ? x[0] - y[0] : y[0] - x[0]);
        for (const [L, x] of ev) { if (lq != null && (up ? L >= lq : L <= lq)) break;
          if (!x.h) { x.h = L; x.f = pay(L * x.q * K.maker); x.t = c.t; x.fu = 0; }
          else { const f = pay(L * x.q * K.maker), g = (L - x.h) * x.q * x.d; st.cash += g; G.trips++; out.push({side: x.d > 0 ? 'long' : 'short', entryT: x.t, exitT: c.t, entry: x.h, exit: L, qty: x.q, net: g - x.f - f, fees: x.f + f, fund: x.fu || 0, why: 'Vuelta de la rejilla', trip: 1}); x.h = 0; x.f = 0; } }
        const lq2 = liqAt(st, a, lim); if (lq2 != null) { liquidate(lq2); return out; }
        if (stop != null) { closeAll(stop * (1 + (up ? 1 : -1) * K.slip), 'Stop: el precio se salió del rango'); if (o.renew) st.cool = Math.max(1, Math.round(DAY / iv)); else st.dead = 'Apagado: el precio se salió del rango'; }
      }
      if (st.grid && st.grid.trips && !o.stopPct && o.renew && !st.grid.c.some(x => x.h) && (c.c > st.grid.hi || c.c < st.grid.lo)) st.grid = null; // ya vendió todo y el precio se fue: rejilla nueva
    }
    st.t = c.t; st.n += out.length; void t1; return out;
  }
  /* Señal de inicio de cada vela (DCA con RSI): solo usa velas ya cerradas */
  function signals(C, sp, rsi) { const o = cfg(sp); if (sp.kind !== 'dca' || o.start !== 'rsi') return () => true; const r = rsi(C.map(x => x.c), o.rsiN); return i => i > 0 && num(r[i - 1]) && (o.side === 'long' ? r[i - 1] < o.rsiV : r[i - 1] > 100 - o.rsiV); }
  function openOf(st, px) { // resumen de lo que está abierto (forma que entiende la simulación en vivo)
    const L = held(st).list; if (!L.length) return null; const q = L.reduce((a, p) => a + p.qty, 0), avg = L.reduce((a, p) => a + p.avg * p.qty, 0) / q, net = L.reduce((a, p) => a + (p.side === 'long' ? 1 : -1) * p.qty, 0), side = net >= 0 ? 'long' : 'short', fee = st.pos ? st.pos.fee : st.grid.c.reduce((a, x) => a + (x.h ? x.f : 0), 0);
    return {side, entryT: st.pos ? st.pos.t : st.grid.t, entry: avg, qty: q, sl: st.pos ? st.pos.sl : null, tp: st.pos ? st.pos.tp : null, unreal: openPnl(st, px), fee, fills: st.pos ? st.pos.n : L.length, lo: st.grid ? st.grid.lo : undefined, hi: st.grid ? st.grid.hi : undefined, reasonIn: st.pos ? 'DCA' : 'Grid'};
  }
  return {DEF, LIM, cfg, ladder, validate, describe, init, step, signals, equity, openPnl, openOf, sideTxt};
});
