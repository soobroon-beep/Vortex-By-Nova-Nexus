/* VORTEX · Gravedad Cero (simulador de trading): motor puro, sin DOM. Se prueba aparte (tests/sim-engine.test.js).
   Futuros perpetuos en dólares, modo neto (una posición por activo y cuenta), margen aislado. Cobra comisión, deslizamiento y financiación.
   El precio siempre avanza por TRAMOS (de p0 a p1): lo que se cruza primero en el camino se ejecuta primero. Con velas (app cerrada o repetición)
   se recorre primero el lado que te perjudica: si una vela toca el stop y el objetivo, cuenta el stop.
   Cada movimiento de dinero tiene un id fijo (posición + número de salida…): así dos aparatos que cierran la misma posición no lo suman dos veces
   y se pueden mezclar (merge). saldo = b0 + movimientos. */
(function (root) {
  'use strict';
  const MMR = .005, MAX_HIST = 400, MAX_LED = 700, MAX_DEAD = 160, MAX_ACC = 8, H8 = 288e5, EPS = 1e-9;
  const CFG = {mk: .02, tk: .05, slip: .02, fund: .01, lev: 5, risk: 1};
  const fin = Number.isFinite, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), sig = v => +(+v).toPrecision(12), m2 = v => Math.round(v * 1e6) / 1e6;
  let seq = 0; const uid = () => Date.now().toString(36) + (seq++ % 1296).toString(36).padStart(2, '0') + Math.random().toString(36).slice(2, 5);
  const num = (v, d) => fin(+v) && v !== null && v !== '' ? +v : d, pos = v => (+v > 0 && fin(+v) ? +v : null);

  /* ───────── Cuentas ───────── */
  const cfgOf = c => { c = c || {}; return {mk: clamp(num(c.mk, CFG.mk), 0, 2), tk: clamp(num(c.tk, CFG.tk), 0, 2), slip: clamp(num(c.slip, CFG.slip), 0, 2), fund: clamp(num(c.fund, CFG.fund), -1, 1), lev: clamp(Math.round(num(c.lev, CFG.lev)), 1, 125), risk: clamp(num(c.risk, CFG.risk), .05, 100)}; };
  function newAcct(name, start, cfg, id) { start = start > 0 ? +start : 10000; return {id: id || 'a' + uid(), name: String(name || 'Principal').slice(0, 28), start, gen: 0, t0: Date.now(), cu: 0, b0: start, tt: 0, led: [], pos: [], ord: [], hist: [], dead: [], cfg: cfgOf(cfg)}; }
  const fresh = () => { const a = newAcct('Principal', 10000, null, 'a1'); a.t0 = 0; return {v: 1, cur: 'a1', ct: 0, acc: [a], del: [], ses: []}; }; // ct: cuándo se eligió la cuenta activa (vale la última elección, en todos tus aparatos)
  const okTp = q => (Array.isArray(q) ? q : []).filter(x => x && x.p > 0 && x.f > 0).slice(0, 4).map(x => ({p: +x.p, f: clamp(+x.f, .01, 1)}));
  const okTr = t => t && t.d > 0 ? {d: clamp(+t.d, .05, 50), best: pos(t.best) || 0} : null;
  function sanAcct(a) {
    if (!a || typeof a !== 'object' || !a.id || !(a.start > 0) || !fin(a.b0)) return null;
    const P = p => p && p.id && typeof p.sym === 'string' && Math.abs(p.side) === 1 && p.qty > 0 && p.entry > 0 && p.lev >= 1, O = o => o && o.id && typeof o.sym === 'string' && Math.abs(o.side) === 1 && o.qty > 0 && o.price > 0 && /^(limit|stop|slim)$/.test(o.type);
    return Object.assign({}, a, {name: String(a.name || 'Cuenta').slice(0, 28), gen: +a.gen || 0, cu: +a.cu || 0, tt: +a.tt || 0, cfg: cfgOf(a.cfg), led: (a.led || []).filter(x => Array.isArray(x) && fin(x[3])), pos: (a.pos || []).filter(P).map(p => Object.assign(p, {tp: okTp(p.tp), tr: okTr(p.tr), ex: Array.isArray(p.ex) ? p.ex : []})), ord: (a.ord || []).filter(O).map(o => Object.assign(o, {tp: okTp(o.tp), tr: okTr(o.tr)})), hist: (a.hist || []).filter(h => h && h.id && h.sym && fin(h.net)), dead: (a.dead || []).filter(x => typeof x === 'string')});
  }
  function san(s) { if (!s || typeof s !== 'object') return fresh(); const acc = (s.acc || []).map(sanAcct).filter(Boolean).slice(0, MAX_ACC); if (!acc.length) return fresh(); return {v: 1, cur: acc.some(a => a.id === s.cur) ? s.cur : acc[0].id, ct: +s.ct || 0, acc, del: (s.del || []).filter(x => typeof x === 'string').slice(-40), ses: (s.ses || []).filter(x => x && x.id).slice(0, 40)}; }
  const parse = str => { try { return san(JSON.parse(str || 'null')); } catch { return fresh(); } };

  /* ───────── Dinero ───────── */
  const bal = a => { let b = a.b0; for (const x of a.led) b += x[3]; return b; };
  const margin = p => p.qty * p.entry / p.lev, upnl = (p, px) => (px - p.entry) * p.qty * p.side, liqOf = (side, e, lev) => side > 0 ? e * (1 - 1 / lev + MMR) : e * (1 + 1 / lev - MMR);
  const posOf = (a, sym) => a.pos.find(p => p.sym === sym) || null;
  const oMargin = (a, o) => { if (o.ro) return 0; const p = posOf(a, o.sym), q = p && p.side !== o.side ? Math.max(0, o.qty - p.qty) : o.qty; return q * (o.lim || o.price) / o.lev; };
  const usedPos = a => a.pos.reduce((s, p) => s + margin(p), 0), used = a => usedPos(a) + a.ord.reduce((s, o) => s + oMargin(a, o), 0);
  const avail = a => Math.max(0, bal(a) - used(a)); // margen aislado: lo que gana una posición abierta no se puede usar hasta cerrarla
  function equity(a, priceOf) { let e = bal(a); for (const p of a.pos) { const x = priceOf(p.sym); if (x > 0) e += Math.max(-margin(p), upnl(p, x)); } return e; }
  function led(a, id, t, k, amt, sym) { if (a.led.some(x => x[0] === id)) return false; a.led.push([id, t, k, m2(amt), sym || '']); while (a.led.length > MAX_LED || (a.led.length && a.led[0][1] <= a.tt && a.led[0][0] !== id)) { const x = a.led.shift(); a.b0 = m2(a.b0 + x[3]); a.tt = Math.max(a.tt, x[1]); } return true; } // lo recortado queda sumado en b0; tt = hasta qué hora
  const kill = (a, id) => { if (!a.dead.includes(id)) a.dead.push(id); if (a.dead.length > MAX_DEAD) a.dead.splice(0, a.dead.length - MAX_DEAD); };

  /* Stop que manda: el fijo o el dinámico, el que esté más cerca del precio */
  function stopOf(p) { const T = p.tr && p.tr.best > 0 ? p.tr.best * (1 - p.side * p.tr.d / 100) : null; if (T == null) return p.sl || null; return p.sl ? (p.side > 0 ? Math.max(p.sl, T) : Math.min(p.sl, T)) : T; }
  const riskOf = p => { const s = stopOf(p); return s ? Math.max(0, (p.entry - s) * p.side * p.qty) : null; };

  /* ───────── Ejecuciones ───────── */
  function closeQty(a, p, q, px, fee, t, why, ev) {
    q = Math.min(q, p.qty); const mg = margin(p) * q / p.qty, cost = q * px * fee; let g = (px - p.entry) * q * p.side; if (g - cost < -mg) g = -mg + cost; // margen aislado: nunca se pierde más que el margen de la posición
    const net = g - cost, all = p.qty - q <= p.qty * 1e-7; p.seq = (p.seq || 0) + 1; led(a, p.id + ':c' + p.seq, t, 'x', net, p.sym);
    p.g = (p.g || 0) + g; p.fee = (p.fee || 0) + cost; p.ex.push([t, sig(q), sig(px), m2(net), why]); p.u = t;
    if (all) {
      a.pos = a.pos.filter(x => x !== p); kill(a, p.id); const Q = p.ex.reduce((s, x) => s + x[1], 0), X = p.ex.reduce((s, x) => s + x[1] * x[2], 0) / Q, N = p.g - p.fee - (p.fd || 0), r0 = p.sl0 ? Math.abs(p.entry - p.sl0) * Q : 0;
      const h = {id: p.id, sym: p.sym, side: p.side, q: sig(Q), e: sig(p.entry), x: sig(X), net: m2(N), g: m2(p.g), fee: m2(p.fee), fd: m2(p.fd || 0), lev: p.lev, t0: p.t, t1: t, why, sl: p.sl0 || 0, r: r0 > 0 ? +(N / r0).toFixed(3) : null, rk: p.rk || 0, mfe: +(p.mfe || 0).toFixed(3), mae: +(p.mae || 0).toFixed(3), ex: p.ex.slice(0, 8)}; if (p.tag) h.tag = p.tag;
      if (!a.hist.some(x => x.id === h.id)) a.hist.unshift(h); if (a.hist.length > MAX_HIST) a.hist.length = MAX_HIST;
      ev.push({k: why === 'Liquidación' ? 'liq' : 'close', id: p.id, sym: p.sym, side: p.side, qty: q, price: px, net: N, part: net, why, t, r: h.r, h});
    } else { p.qty = sig(p.qty - q); ev.push({k: 'part', id: p.id, sym: p.sym, side: p.side, qty: q, price: px, net, why, t}); }
    return net;
  }
  /* Abre, suma, reduce o voltea. o: {id, sym, side, qty, lev, tp, sl, tr, be, ro, tag} */
  function fill(a, o, px, fee, t, ev, bar) {
    let p = posOf(a, o.sym), qty = o.qty;
    if (p && p.side !== o.side) { const q = Math.min(qty, p.qty); closeQty(a, p, q, px, fee, t, o.why || 'Orden contraria', ev); qty = qty - q; if (o.ro || qty <= o.qty * 1e-7) return true; p = null; }
    else if (o.ro) { ev.push({k: 'reject', sym: o.sym, side: o.side, t, msg: 'La orden era solo para reducir y ya no hay posición'}); return false; }
    const lev = p ? p.lev : o.lev, unit = px / lev + px * fee, room = Math.max(0, bal(a) - used(a)); if (qty * unit > room + 1e-6) { const q = room / unit; if (q < qty * .97) { ev.push({k: 'reject', sym: o.sym, side: o.side, t, msg: 'No alcanza el margen disponible'}); return false; } qty = q; } // por el deslizamiento puede faltar un poquito: se ajusta la cantidad
    const cost = qty * px * fee; led(a, o.id + ':o', t, 'f', -cost, o.sym);
    if (p) { const q = p.qty + qty; p.entry = sig((p.entry * p.qty + px * qty) / q); p.qty = sig(q); p.q0 = sig((p.q0 || p.qty) + qty); p.fee = (p.fee || 0) + cost; p.liq = liqOf(p.side, p.entry, p.lev); if (o.tp && o.tp.length) p.tp = okTp(o.tp); if (o.sl) p.sl = o.sl; if (o.tr) p.tr = {d: o.tr.d, best: px}; p.n = (p.n || 1) + 1; p.in = (p.in || []).concat([[t, sig(qty), sig(px)]]).slice(-8); p.u = t; ev.push({k: 'add', id: p.id, sym: p.sym, side: p.side, qty, price: px, t}); return true; }
    const eq = bal(a); p = {id: 'p' + o.id, sym: o.sym, side: o.side, qty: sig(qty), q0: sig(qty), entry: sig(px), lev, liq: liqOf(o.side, px, lev), t, u: t, fee: cost, fd: 0, g: 0, seq: 0, ex: [], in: [[t, sig(qty), sig(px)]], tp: okTp(o.tp), sl: o.sl || null, sl0: o.sl || 0, tr: o.tr ? {d: o.tr.d, best: px} : null, be: !!o.be, mfe: 0, mae: 0};
    if (p.sl && (p.sl - px) * p.side >= 0) p.sl = null; p.tp = p.tp.filter(x => (x.p - px) * p.side > 0); // la entrada se deslizó más allá de ese nivel
    p.rk = p.sl && eq > 0 ? +(Math.abs(px - p.sl) * qty / eq * 100).toFixed(2) : 0; if (bar != null) p.bar = bar; if (o.tag) p.tag = o.tag; if (o.nf) p.nf = 1; a.pos.push(p); ev.push({k: 'open', id: p.id, sym: p.sym, side: p.side, qty: p.qty, price: px, lev, t}); return true;
  }

  /* ───────── El precio avanza ─────────
     o: {t, gap: salto (no hubo precio en medio), bar: vela, full: {l, h} vela completa (repetición), noTp: no contar objetivos de lo abierto en esta misma vela, skip(id)} */
  const at = (p0, p1, L, below, gap) => below ? (p0 <= L ? p0 : p1 <= L ? (gap ? p1 : L) : null) : (p0 >= L ? p0 : p1 >= L ? (gap ? p1 : L) : null);
  function seg(a, sym, p0, p1, o, ev) {
    if (!(p0 > 0) || !(p1 > 0)) return; const c = a.cfg, S = c.slip / 100, mk = c.mk / 100, tk = c.tk / 100, t = o.t, sk = o.skip || (() => false), start = p0;
    for (let guard = 0; guard < 60; guard++) {
      let best = null; const cand = (ref, L, rank, run) => { if (ref == null) return; const d = Math.abs(ref - p0), e = Math.abs(L - p0); if (!best || d < best.d - EPS || (Math.abs(d - best.d) <= EPS && (e < best.e - EPS || (Math.abs(e - best.e) <= EPS && rank < best.rank)))) best = {ref, d, e, rank, run}; };
      for (const r of a.ord) { if (r.sym !== sym || sk(r.id)) continue;
        if (r.exp && t >= r.exp) { cand(p0, p0, 0, () => { a.ord = a.ord.filter(x => x !== r); kill(a, r.id); ev.push({k: 'expired', id: r.id, sym, side: r.side, price: r.price, t}); }); continue; }
        if (r.type === 'limit') cand(at(p0, p1, r.price, r.side > 0, o.gap), r.price, 2, ref => { a.ord = a.ord.filter(x => x !== r); kill(a, r.id); if (fill(a, r, ref, mk, t, ev, o.bar)) ev.push({k: 'filled', id: r.id, sym, side: r.side, price: ref, type: r.type, t}); });
        else cand(at(p0, p1, r.price, r.side < 0, o.gap), r.price, 2, ref => { if (r.type === 'slim') { r.type = 'limit'; r.trg = r.price; r.price = r.lim; delete r.lim; r.u = t; ev.push({k: 'trig', id: r.id, sym, side: r.side, price: r.price, t}); return; } a.ord = a.ord.filter(x => x !== r); kill(a, r.id); const px = ref * (1 + r.side * S); if (fill(a, r, px, tk, t, ev, o.bar)) ev.push({k: 'filled', id: r.id, sym, side: r.side, price: px, type: r.type, t}); });
      }
      const p = posOf(a, sym);
      if (p && !sk(p.id)) { const L = p.side > 0, st = stopOf(p), lq = p.liq, old = o.bar == null || p.bar !== o.bar;
        cand(at(p0, p1, lq, L, o.gap), lq, 0, () => closeQty(a, p, p.qty, lq, 0, t, 'Liquidación', ev));
        if (st) cand(at(p0, p1, st, L, o.gap), st, 1, ref => { const tr = p.tr && st !== p.sl; closeQty(a, p, p.qty, ref * (1 - p.side * S), tk, t, tr ? 'Stop dinámico' : p.bd ? 'Stop en la entrada' : 'Stop loss', ev); });
        if (!(o.noTp && !old)) p.tp.forEach((q, i) => cand(o.end && !old ? ((p1 - q.p) * p.side >= 0 ? q.p : null) : at(p0, p1, q.p, !L, o.gap), q.p, 3, ref => { // end: lo abierto en esta misma vela solo cobra el objetivo si el cierre quedó más allá
          if (o.full && old && st && (L ? o.full.l <= st : o.full.h >= st)) { closeQty(a, p, p.qty, st * (1 - p.side * S), tk, t, 'Stop loss', ev); ev[ev.length - 1].same = 1; return; } // la vela completa también toca el stop: no se sabe cuál fue primero, cuenta el stop
          const last = p.tp.length === 1, sum = p.tp.reduce((s, x) => s + x.f, 0) + (p.tq || 0); p.tp.splice(i, 1); p.tq = (p.tq || 0) + q.f; const n = p.tpn = (p.tpn || 0) + 1, id = p.id;
          closeQty(a, p, last && sum > .985 ? p.qty : Math.min(p.qty, p.q0 * q.f), ref, mk, t, last && n === 1 ? 'Take profit' : 'TP' + n, ev); if (p.be && a.pos.some(x => x.id === id) && (!p.sl || (p.entry - p.sl) * p.side > 0)) { p.sl = p.entry; p.bd = 1; p.u = t; ev.push({k: 'be', id, sym, side: p.side, price: p.sl, t}); }
        })); }
      if (!best) break; best.run(best.ref); p0 = best.ref; o = Object.assign({}, o, {gap: false});
    }
    const p = posOf(a, sym); if (p && !sk(p.id)) { const f = v => (v / p.entry - 1) * 100 * p.side, hi = Math.max(f(p.t === t ? p0 : start), f(p1)), lo = Math.min(f(p.t === t ? p0 : start), f(p1)); if (hi > (p.mfe || 0)) p.mfe = hi; if (lo < (p.mae || 0)) p.mae = lo; if (p.tr && (!(p.tr.best > 0) || (p1 - p.tr.best) * p.side > 0)) p.tr.best = p1; }
  }
  /* Financiación: cada 8 h (00, 08 y 16 UTC); con tasa positiva los long pagan y los short cobran. Tasa fija de la cuenta (estimada). */
  function funding(a, sym, px, t, ev, skip) {
    const p = posOf(a, sym), r = a.cfg.fund / 100; if (!p || p.nf || !r || !(px > 0) || (skip && skip(p.id))) return; let k = Math.floor((p.ft || p.t) / H8); const z = Math.floor(t / H8); if (z <= k) return; if (z - k > 1100) k = z - 1100; let sum = 0;
    for (k++; k <= z; k++) { const amt = p.side * p.qty * px * r; if (led(a, p.id + ':f' + k, k * H8, 'd', -amt, sym)) { p.fd = (p.fd || 0) + amt; sum += amt; } } p.ft = t; if (sum) ev.push({k: 'fund', id: p.id, sym, amt: -sum, t});
  }
  function tick(a, sym, prev, px, t, o) { const ev = []; if (!a.pos.some(p => p.sym === sym) && !a.ord.some(r => r.sym === sym)) return ev; seg(a, sym, prev > 0 ? prev : px, px, Object.assign({t}, o), ev); funding(a, sym, px, t, ev); return ev; }
  /* Una vela completa. Primero el extremo que te perjudica. */
  function bar(a, sym, c, prev, o) {
    const ev = []; if (!a.pos.some(p => p.sym === sym) && !a.ord.some(r => r.sym === sym)) return ev; o = Object.assign({t: c.t, bar: c.t}, o); if (prev > 0) seg(a, sym, prev, c.o, Object.assign({}, o, {gap: true}), ev);
    const p = posOf(a, sym), dn = p ? p.side > 0 : c.c >= c.o, way = dn ? [c.o, c.l, c.h, c.c] : [c.o, c.h, c.l, c.c]; for (let i = 0; i < 3; i++) seg(a, sym, way[i], way[i + 1], Object.assign({}, o, {noTp: i < 2, end: i === 2}), ev);
    funding(a, sym, c.c, o.t, ev, o.skip); return ev;
  }

  /* ───────── Acciones ───────── */
  const badTp = (side, ref, tp) => tp.some(x => (x.p - ref) * side <= 0) ? (side > 0 ? 'En un long, el take profit va arriba de la entrada' : 'En un short, el take profit va abajo de la entrada') : '';
  const badSl = (side, ref, sl) => sl && (ref - sl) * side <= 0 ? (side > 0 ? 'En un long, el stop loss va abajo de la entrada' : 'En un short, el stop loss va arriba de la entrada') : '';
  function check(a, o, px) { // {error} o la orden lista
    const side = o.side > 0 ? 1 : -1, type = /^(limit|stop|slim)$/.test(o.type) ? o.type : 'market', cur = posOf(a, o.sym), lev = cur && cur.side === side ? cur.lev : clamp(Math.round(+o.lev || a.cfg.lev), 1, 125), qty = +o.qty; if (!(px > 0)) return {error: 'Todavía no hay precio de este activo'};
    if (!(qty > 0) || !fin(qty)) return {error: 'Escribe cuánto quieres operar'}; const price = type === 'market' ? px : pos(o.price); if (!price) return {error: 'Escribe el precio de la orden'}; const lim = type === 'slim' ? pos(o.lim) : null; if (type === 'slim' && !lim) return {error: 'Escribe el precio límite'};
    if ((type === 'stop' || type === 'slim') && (price - px) * side <= 0) return {error: side > 0 ? 'Una compra stop va arriba del precio actual' : 'Una venta stop va abajo del precio actual'};
    if (o.ro && (!cur || cur.side === side)) return {error: 'Solo reducir necesita una posición contraria abierta'};
    const now = type === 'market' || (type === 'limit' && (price - px) * side >= 0), ref = now ? px : lim || price, tp = okTp(o.tp), sl = pos(o.sl), tr = okTr(o.tr), sum = tp.reduce((s, x) => s + x.f, 0);
    if (!o.ro) { const e = badSl(side, ref, sl) || badTp(side, ref, tp); if (e) return {error: e}; if (sum > 1.001) return {error: 'Los take profit suman más del 100 % de la posición'}; if (sl && (sl - liqOf(side, ref, lev)) * side <= 0) return {error: 'Con ese apalancamiento te liquidan antes de llegar al stop. Baja el apalancamiento o acerca el stop'}; }
    const open = o.ro ? 0 : cur && cur.side !== side ? Math.max(0, qty - cur.qty) : qty, fee = (now ? a.cfg.tk : a.cfg.mk) / 100, need = open * ref * (1 / lev + fee), back = cur && cur.side !== side ? margin(cur) * Math.min(1, qty / cur.qty) + upnl(cur, ref) * Math.min(1, qty / cur.qty) : 0;
    if (need > avail(a) + Math.max(0, back) + .005) return {error: `No alcanza: necesitas ${need.toFixed(2)} y tienes ${avail(a).toFixed(2)} disponibles`}; if (!o.ro && open * ref < 1 && open > 0) return {error: 'La orden mínima es de 1 dólar'};
    return {ok: true, now, ord: {id: o.id || uid(), sym: o.sym, side, type, qty: sig(qty), price, lim, lev, tp: o.ro ? [] : tp, sl: o.ro ? null : sl, tr: o.ro ? null : tr, be: !!o.be && !o.ro, ro: !!o.ro, exp: pos(o.exp), tag: o.tag, nf: !!o.nf}, need, liq: liqOf(side, ref, lev), fee: qty * ref * fee, ref};
  }
  function place(a, o, px, t, bar) {
    const c = check(a, o, px); if (c.error) return c; const ev = [], r = c.ord; r.t = r.u = t; for (const k of ['lim', 'sl', 'tr', 'be', 'ro', 'exp', 'tag', 'nf']) if (!r[k]) delete r[k];
    if (c.now) { const lim = r.type === 'limit'; let e = px * (1 + r.side * a.cfg.slip / 100); if (lim && (e - r.price) * r.side > 0) e = r.price; const ok = fill(a, r, e, a.cfg.tk / 100, t, ev, bar); const bad = ev.find(x => x.k === 'reject'); return ok ? {ok: true, ev} : {error: bad ? bad.msg : 'No se pudo abrir'}; }
    a.ord.push(r); ev.push({k: 'placed', id: r.id, sym: r.sym, side: r.side, qty: r.qty, price: r.price, type: r.type, t}); return {ok: true, ev, ord: r};
  }
  function closePos(a, id, px, frac, t, why) { const p = a.pos.find(x => x.id === id), ev = []; if (!p || !(px > 0)) return ev; const f = frac > 0 && frac < 1 ? frac : 1; closeQty(a, p, f < 1 ? p.qty * f : p.qty, px * (1 - p.side * a.cfg.slip / 100), a.cfg.tk / 100, t, why || 'Cierre manual', ev); return ev; }
  function reverse(a, id, px, t, bar) { const p = a.pos.find(x => x.id === id); if (!p) return {error: 'La posición ya no existe'}; const q = p.qty, lev = p.lev, side = -p.side, sym = p.sym, nf = p.nf, ev = closePos(a, id, px, 1, t, 'Reversa'), e = px * (1 + side * a.cfg.slip / 100), max = avail(a) / (e / lev + e * a.cfg.tk / 100); fill(a, {id: uid(), sym, side, qty: Math.min(q, max), lev, tp: [], nf}, e, a.cfg.tk / 100, t, ev, bar); return {ok: true, ev}; }
  function cancel(a, id) { const n = a.ord.length; a.ord = a.ord.filter(o => o.id !== id); if (a.ord.length < n) { kill(a, id); return true; } return false; }
  /* Cambiar niveles. ch: {sl, tp: [{p,f}], tr: {d} | null, be, price, lim} · en una posición se compara contra el precio actual */
  function edit(a, id, ch, px, t) {
    const p = a.pos.find(x => x.id === id), o = p ? null : a.ord.find(x => x.id === id), x = p || o; if (!x) return {error: 'Ya no existe'}; const side = x.side;
    if (o && ch.price !== undefined) { const v = pos(ch.price); if (!v) return {error: 'Precio inválido'}; if (px > 0 && o.type !== 'limit' && (v - px) * side <= 0) return {error: side > 0 ? 'Una compra stop va arriba del precio actual' : 'Una venta stop va abajo del precio actual'}; if (px > 0 && o.type === 'limit' && (v - px) * side >= 0) return {error: side > 0 ? 'Una compra límite va abajo del precio actual' : 'Una venta límite va arriba del precio actual'};
      const d = v - o.price; if (o.sl) o.sl = sig(o.sl + d); o.tp.forEach(q => { q.p = sig(q.p + d); }); if (o.lim) o.lim = sig(o.lim + d); o.price = sig(v); } // el stop y el objetivo se mueven con la entrada (misma distancia)
    const ref = p ? (px > 0 ? px : p.entry) : o.lim || o.price;
    if (ch.sl !== undefined) { const v = pos(ch.sl); if (v) { const e = (ref - v) * side <= 0 ? (side > 0 ? 'El stop de un long va abajo del precio' : 'El stop de un short va arriba del precio') : ''; if (e) return {error: e}; if ((v - (p ? p.liq : liqOf(side, ref, o.lev))) * side <= 0) return {error: 'Ese stop queda después de tu liquidación'}; } x.sl = v ? sig(v) : null; if (p) { if (v && !p.sl0) { p.sl0 = p.sl; if ((p.entry - v) * side > 0) p.rk = +(Math.abs(p.entry - v) * p.qty / Math.max(1, bal(a)) * 100).toFixed(2); else p.sl0 = 0; } p.bd = v && Math.abs(v - p.entry) < p.entry * 1e-6 ? 1 : 0; } }
    if (ch.tp !== undefined) { const tp = okTp(ch.tp); if (tp.some(q => (q.p - ref) * side <= 0)) return {error: side > 0 ? 'El objetivo de un long va arriba del precio' : 'El objetivo de un short va abajo del precio'}; if (tp.reduce((s, q) => s + q.f, 0) + (x.tq || 0) > 1.001) return {error: 'Los take profit suman más del 100 % de la posición'}; x.tp = tp; }
    if (ch.tr !== undefined) { x.tr = okTr(ch.tr); if (x.tr) x.tr.best = p ? ref : 0; } if (ch.be !== undefined) x.be = !!ch.be; x.u = t || Date.now(); return {ok: true, x};
  }
  function setLev(a, id, lev, px) { const p = a.pos.find(x => x.id === id); if (!p) return {error: 'La posición ya no existe'}; lev = clamp(Math.round(lev), 1, 125); const need = p.qty * p.entry / lev - margin(p); if (need > avail(a)) return {error: 'No alcanza el margen disponible para bajar tanto el apalancamiento'}; const l = liqOf(p.side, p.entry, lev); if (px > 0 && (px - l) * p.side <= 0) return {error: 'Con ese apalancamiento la posición quedaría liquidada'}; if (p.sl && (p.sl - l) * p.side <= 0) return {error: 'Tu stop quedaría después de la liquidación'}; p.lev = lev; p.liq = l; p.u = Date.now(); return {ok: true}; }
  /* Tamaño: usd = valor de la posición · coin = cantidad · pct = % del disponible como margen · risk = % de la cuenta que pierdes en el stop */
  function sizeOf(a, mode, v, e, lev, sl, eq) { v = +v; if (!(v > 0) || !(e > 0)) return 0; const S = a.cfg.slip / 100, tk = a.cfg.tk / 100; if (mode === 'coin') return v; if (mode === 'usd') return v / e; if (mode === 'pct') return avail(a) * Math.min(100, v) / 100 / (e * (1 + S) / lev + e * (1 + S) * tk); if (mode === 'risk') { if (!sl) return 0; const loss = Math.abs(e - sl) + e * S * 2 + (e + sl) * tk; return (eq > 0 ? eq : bal(a)) * v / 100 / loss; } return 0; } // el riesgo ya cuenta comisiones y deslizamiento

  /* ───────── Resultados ───────── */
  function stats(a) {
    const H = a.hist.slice().sort((x, y) => x.t1 - y.t1), n = H.length, o = {n, w: 0, gp: 0, gl: 0, net: 0, best: null, worst: null, dd: 0, ddp: 0, hold: 0, sw: 0, sl: 0, cur: 0, long: {n: 0, w: 0, net: 0}, short: {n: 0, w: 0, net: 0}, sym: {}, days: {}, curve: [[a.t0 || (n ? H[0].t0 : 0), a.start]], fee: 0, fd: 0, rs: [], stop: 0, okRisk: 0, lev: 0};
    let eq = a.start, top = eq, run = 0;
    for (const h of H) { const win = h.net > 0; o.net += h.net; if (win) { o.w++; o.gp += h.net; } else o.gl -= h.net; if (!o.best || h.net > o.best.net) o.best = h; if (!o.worst || h.net < o.worst.net) o.worst = h; o.hold += h.t1 - h.t0; run = win ? Math.max(1, run + 1) : Math.min(-1, run - 1); if (run > o.sw) o.sw = run; if (-run > o.sl) o.sl = -run;
      const d = h.side > 0 ? o.long : o.short; d.n++; d.net += h.net; if (win) d.w++; const s = o.sym[h.sym] || (o.sym[h.sym] = {n: 0, w: 0, net: 0}); s.n++; s.net += h.net; if (win) s.w++; const k = new Date(h.t1), dk = k.getFullYear() + '-' + String(k.getMonth() + 1).padStart(2, '0') + '-' + String(k.getDate()).padStart(2, '0'); o.days[dk] = (o.days[dk] || 0) + h.net;
      eq += h.net; o.curve.push([h.t1, m2(eq)]); if (eq > top) top = eq; if (top - eq > o.dd) o.dd = top - eq; const q = top > 0 ? (top - eq) / top * 100 : 0; if (q > o.ddp) o.ddp = q; o.fee += h.fee; o.fd += h.fd || 0; if (h.r != null) o.rs.push(h.r); if (h.sl) o.stop++; if (h.rk > 0 && h.rk <= 2.05) o.okRisk++; o.lev += h.lev; }
    o.cur = run; o.wr = n ? o.w / n * 100 : null; o.pf = o.gl > 0 ? o.gp / o.gl : o.gp > 0 ? Infinity : null; o.exp = n ? o.net / n : null; o.aw = o.w ? o.gp / o.w : 0; o.al = n - o.w ? o.gl / (n - o.w) : 0; o.hold = n ? o.hold / n : 0; o.r = o.rs.length ? o.rs.reduce((x, y) => x + y, 0) / o.rs.length : null; o.lev = n ? o.lev / n : 0; o.roi = o.net / a.start * 100;
    o.disc = n ? Math.round(o.stop / n * 50 + o.okRisk / n * 35 + clamp(1 - (o.lev - 5) / 20, 0, 1) * 15) : null; // disciplina: con stop (50), riesgo de hasta 2 % (35), apalancamiento prudente (15)
    return o;
  }
  function csv(a, fmt) { const q = v => /[",\n]/.test(String(v)) ? '"' + String(v).replace(/"/g, '""') + '"' : v, d = t => new Date(t).toISOString().slice(0, 19).replace('T', ' '), N = v => (v == null ? '' : v); return '\ufeff' + [['Activo', 'Lado', 'Cantidad', 'Entrada', 'Salida', 'Apalancamiento', 'Abierta (UTC)', 'Cerrada (UTC)', 'Resultado', 'Comisiones', 'Financiación', 'R', 'Riesgo %', 'Motivo', 'Nota']].concat(a.hist.map(h => [fmt ? fmt(h.sym) : h.sym, h.side > 0 ? 'Long' : 'Short', h.q, h.e, h.x, h.lev, d(h.t0), d(h.t1), h.net, h.fee, h.fd || 0, N(h.r), h.rk || '', h.why, h.note || ''])).map(r => r.map(q).join(',')).join('\r\n'); }

  /* La cuenta demo que vivía en «Operar» (trade-engine.js) → una cuenta de aquí. null si no se usó nunca */
  function fromDemo(o) { if (!o || !(o.start > 0) || !fin(o.bal)) return null; const P = Array.isArray(o.pos) ? o.pos : [], Q = Array.isArray(o.ord) ? o.ord : [], Hs = Array.isArray(o.hist) ? o.hist : []; if (!P.length && !Q.length && !Hs.length) return null; const t = Date.now(), a = newAcct('Demo anterior', +o.start, null, 'demo0'), tp = v => (v > 0 ? [{p: +v, f: 1}] : []); a.t0 = Math.min(t, ...Hs.map(h => +h.open || +h.t || t)); a.b0 = +o.bal;
    for (const p of P) if (p && p.sym && p.qty > 0 && p.entry > 0 && p.lev >= 1 && !a.pos.some(x => x.sym === p.sym)) a.pos.push({id: 'pd' + p.id, sym: p.sym, side: p.side > 0 ? 1 : -1, qty: +p.qty, q0: +p.qty, entry: +p.entry, lev: +p.lev, liq: liqOf(p.side, +p.entry, +p.lev), t: +p.t || t, u: t, ft: t, fee: +p.fees || 0, fd: 0, g: 0, seq: 0, ex: [], in: [[+p.t || t, +p.qty, +p.entry]], tp: tp(p.tp), sl: pos(p.sl), sl0: pos(p.sl) || 0, tr: null, be: false, mfe: 0, mae: 0, rk: 0});
    for (const q of Q) if (q && q.sym && q.qty > 0 && q.price > 0) a.ord.push({id: 'od' + q.id, sym: q.sym, side: q.side > 0 ? 1 : -1, type: q.type === 'stop' ? 'stop' : 'limit', qty: +q.qty, price: +q.price, lev: +q.lev || 1, tp: tp(q.tp), sl: pos(q.sl), t: +q.t || t, u: t});
    for (const h of Hs) if (h && h.sym && fin(h.pnl) && h.entry > 0) { const net = h.pnl - (+h.fees || 0); a.hist.push({id: 'hd' + h.id, sym: h.sym, side: h.side > 0 ? 1 : -1, q: +h.qty || 0, e: +h.entry, x: +h.exit || +h.entry, net: m2(net), g: m2(h.pnl), fee: m2(+h.fees || 0), fd: 0, lev: +h.lev || 1, t0: +h.open || +h.t || t, t1: +h.t || t, why: String(h.why || 'Cierre'), sl: 0, r: null, rk: 0, mfe: 0, mae: 0, ex: [[+h.t || t, +h.qty || 0, +h.exit || +h.entry, m2(net), String(h.why || 'Cierre')]]}); }
    return sanAcct(a); }

  /* ───────── Dos aparatos ───────── */
  const uni = (x, y, key, pick) => { const m = new Map(); for (const v of x) m.set(key(v), v); for (const v of y) { const k = key(v), w = m.get(k); m.set(k, w === undefined ? v : pick(w, v)); } return [...m.values()]; };
  const newer = (l, r) => ((+l.u || 0) > (+r.u || 0) ? l : r);
  function mergeAcct(L, R) {
    if (L.gen !== R.gen) return L.gen > R.gen ? L : R; const o = L.cu > R.cu ? L : R, tb = L.tt > R.tt ? L : R, dead = [...new Set([...R.dead, ...L.dead])].slice(-MAX_DEAD), D = new Set(dead), by = (a, b) => (a[1] - b[1]) || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0);
    const hist = uni(L.hist, R.hist, h => h.id, newer).sort((a, b) => b.t1 - a.t1 || (a.id < b.id ? -1 : 1)).slice(0, MAX_HIST); for (const h of hist) D.add(h.id);
    return Object.assign({}, R, {name: o.name, cfg: o.cfg, cu: o.cu, b0: tb.b0, tt: tb.tt, dead, hist, led: uni(L.led, R.led, x => x[0], (l, r) => r).filter(x => x[1] > tb.tt || !tb.tt).sort(by), pos: onePer(uni(L.pos, R.pos, p => p.id, newer).filter(p => !D.has(p.id))), ord: uni(L.ord, R.ord, x => x.id, newer).filter(x => !D.has(x.id)).sort((a, b) => a.t - b.t)});
  }
  const onePer = ps => { const m = new Map(); for (const p of ps.sort((a, b) => a.t - b.t || (a.id < b.id ? -1 : 1))) if (!m.has(p.sym)) m.set(p.sym, p); return [...m.values()]; }; // dos posiciones del mismo activo abiertas a la vez en dos aparatos: queda la primera
  function merge(L, R) { L = san(L); R = san(R); const del = [...new Set([...R.del, ...L.del])].slice(-40), acc = []; for (const r of R.acc) { const l = L.acc.find(x => x.id === r.id); acc.push(l ? mergeAcct(l, r) : r); } for (const l of L.acc) if (!R.acc.some(x => x.id === l.id)) acc.push(l); const A = acc.filter(a => !del.includes(a.id)); if (!A.length) A.push(acc[0]); const N = L.ct > R.ct ? L : R; return {v: 1, cur: A.some(a => a.id === N.cur) ? N.cur : A[0].id, ct: N.ct, acc: A.slice(0, MAX_ACC), del, ses: uni(L.ses, R.ses, x => x.id, (l, r) => r).sort((a, b) => b.t - a.t).slice(0, 40)}; }
  const mergeStr = (l, r) => str(merge(parse(l), parse(r)));
  /* Qué cambió desde lo último que este aparato te enseñó: cuentas nuevas aquí, reinicios y operaciones cerradas en otro lado */
  const seenOf = S => { const o = {}; for (const a of S.acc) o[a.id] = {g: a.gen, s: a.t0 > 0 ? 1 : 0, h: a.hist.slice(0, 80).map(h => h.id)}; return o; };
  function news(S, seen) { const out = []; for (const a of S.acc) { if (!(a.t0 > 0)) continue; const w = seen[a.id]; if (!w || !w.s) { out.push({k: 'new', a}); continue; } if (w.g !== a.gen) { out.push({k: 'reset', a}); continue; } const K = new Set(w.h), hs = a.hist.slice(0, 60).filter(h => !K.has(h.id)); if (hs.length) out.push({k: 'done', a, hs, net: m2(hs.reduce((s, h) => s + h.net, 0))}); } return out; }
  function str(S, max = 210000) { let s = JSON.stringify(S); while (s.length > max) { const a = S.acc.slice().sort((x, y) => y.hist.length - x.hist.length)[0]; if (a.hist.length < 20) break; a.hist.length = Math.floor(a.hist.length * .85); s = JSON.stringify(S); } return s; }

  const api = {MMR, CFG, H8, MAX_ACC, uid, newAcct, fresh, san, parse, cfgOf, bal, equity, avail, used, usedPos, margin, upnl, liqOf, stopOf, riskOf, posOf, tick, bar, seg, funding, check, place, closePos, reverse, cancel, edit, setLev, sizeOf, stats, csv, fromDemo, merge, mergeStr, str, seenOf, news};
  if (typeof module === 'object' && module.exports) module.exports = api; root.CCTSimEngine = api;
})(typeof self !== 'undefined' ? self : this);
