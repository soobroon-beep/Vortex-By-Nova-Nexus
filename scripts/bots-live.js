/* NOVA BOT LAB · ejecución en el servidor (la llama botlab-retrain.js en cada vuelta del Motor). Reglas en ../botlab-live.js.
   Lleva a sombra, demo o dinero real los bots que TÚ encendiste (b.live). Demo y real pasan por el Worker «vortex-trader», que tiene las llaves y sus propios topes.
   El registro público solo dice cuántos pasos se dieron: nunca monedas, montos ni resultados. */
'use strict';
const V = require('../botlab-live.js'), B = require('../botlab-engine.js'), P = require('../botlab-paper.js'), X = require('../botlab-exam.js'), K = require('./trader-key.js'), U0 = require('../botlab-universe.js');
const TRADER = process.env.TRADER_URL || 'https://vortex-trader.soobroon.workers.dev', API = 'https://open-api.bingx.com/openApi/swap/v2/quote/', wait = ms => new Promise(r => setTimeout(r, ms));
const getJ = async u => { for (let i = 0; i < 3; i++) { try { const r = await fetch(u, {signal: AbortSignal.timeout(12000)}), j = await r.json(); if (+j.code === 0) return j.data; } catch {} await wait(1200 * (i + 1)); } return null; };
let ctP = null, lastD = 0; const market = {
  contracts: () => ctP || (ctP = getJ(API + 'contracts').then(L => { if (!L) { ctP = null; return null; } return new Map(L.map(V.contract).map(c => [c.sym, c])); })),
  async depth(sym) { const w = lastD + 1100 - Date.now(); if (w > 0) await wait(w); lastD = Date.now(); const d = await getJ(`${API}depth?symbol=${V.bx(sym)}&limit=100`); return d && Array.isArray(d.asks) && d.asks.length && d.bids.length ? {asks: d.asks.map(x => [+x[0], +x[1]]).sort((a, b) => a[0] - b[0]), bids: d.bids.map(x => [+x[0], +x[1]]).sort((a, b) => b[0] - a[0])} : null; }
};
async function sendTrader(uid, bot, acts) { const key = K.traderKey(process.env.FIREBASE_SERVICE_ACCOUNT); if (!key) return null; const body = JSON.stringify({uid, bot, acts}), ts = Date.now(); try { const r = await fetch(TRADER + '/exec', {method: 'POST', headers: {'content-type': 'application/json', 'x-vx-ts': String(ts), 'x-vx-sig': K.sign(key, ts, body)}, body, signal: AbortSignal.timeout(90000)}); const j = await r.json(); return j && j.ok ? j : null; } catch { return null; } }

/* Una vuelta de UN bot. st: su estado guardado · lanes de sesiones: [{sym, ses, k}] · M: mercado · send: ejecutor (o null) */
async function runBot(b, spec, st, sess, cfg, M, send, now, say) {
  const real = cfg.mode !== 'shadow', F = st.F, cts = await M.contracts(); let steps = 0; const used = () => Object.values(st.lanes).reduce((a, l) => a + (l.pos ? l.pos.qty * l.pos.in : 0), 0);
  const act = async a => { const r = await send([a]); return r ? r.res[0] : {ok: false, err: 'el ejecutor no respondió', retry: true}; };
  for (const {sym, ses, k} of sess) {
    const L = st.lanes[sym] || (st.lanes[sym] = {pos: null, skip: null});
    for (const s of V.plan(L, ses, cfg.at, now)) {
      if (s.t === 'skip') { L.skip = s.entryT; if (!s.quiet) { F.push({id: b.id + sym + s.entryT, sym, mode: cfg.mode, t: now, err: `llegó ${s.late} min tarde: no se persigue el precio`}); steps++; } continue; }
      if (s.t === 'sl') { if (real) { const r = await act({id: `${b.id}:${sym}:${L.pos.entryT}:s${s.sl}`, t: 'sl', sym, sl: V.roundTo(s.sl, (cts && cts.get(sym) || {pp: 6}).pp)}); if (!r.ok && !r.gone) continue; } L.pos.simSl = s.sl; steps++; continue; }
      if (s.t === 'close') {
        const p = L.pos, d = p.side === 'long' ? 1 : -1, f = F.find(x => x.id === p.id) || p; let out = null, net = null, by = 'bot';
        if (real) { p.tr = (p.tr || 0) + 1; const r = await act({id: `${b.id}:${sym}:${p.entryT}:c${p.tr}`, t: 'close', sym}); if (!r.ok) { if (p.tr === 3 && say) say(`${b.name}: no pude cerrar ${V.base(sym)}`, `Ciérrala en BingX. ${r.err}`); continue; } out = r.px; net = r.net; by = r.by || by; }
        else { const bk = await M.depth(sym); const side = bk && (d > 0 ? bk.bids : bk.asks), w = side ? V.walk(side, p.qty) : {px: null}; if (!w.px && !V.isTrigger(s.why)) { p.tr = (p.tr || 0) + 1; if (p.tr < 3) continue; } // sin libro: se intenta en la siguiente vuelta
          if (V.isTrigger(s.why) && s.simExit) { const imp = w.px ? Math.max(0, (side[0][0] - w.px) * d / side[0][0]) : 0; out = (p.simSl != null && /^Take/.test(s.why)) ? s.simExit * (1 - d * imp) : p.simSl * (1 - d * imp); } else out = w.px || s.simExit; const fee = (cts && cts.get(sym) || {taker: .0005}).taker; net = out ? (out - p.in) * p.qty * d - (out + p.in) * p.qty * fee : null; }
        Object.assign(f, {done: true, out, net, by, tOut: now, simOut: s.simExit, simNet: s.simNet != null && p.simQty ? s.simNet * p.qty / p.simQty : null, why: s.why}); L.pos = null; steps++;
        if (real && say) say(`${cfg.mode === 'real' ? 'Dinero real' : 'Demo'} · ${b.name}`, `Cerró ${V.base(sym)}${net != null ? `: ${net >= 0 ? '+' : '−'}$${Math.abs(net).toFixed(2)}` : ''}.`); continue;
      }
      const w = s.w, d = w.side === 'long' ? 1 : -1, bk = await M.depth(sym); L.skip = w.entryT; steps++; const bad = err => F.push({id: b.id + sym + w.entryT, sym, side: w.side, mode: cfg.mode, t: now, simIn: w.entry, err}); if (!bk) { bad('BingX no dio su libro de precios'); continue; } if (!cts) { bad('BingX no dio sus reglas'); continue; }
      const ref = d > 0 ? bk.asks[0][0] : bk.bids[0][0], z = V.size(w, ref, k, cfg, cts.get(sym), used()); if (z.err) { bad(z.err); continue; } if (w.tp && (w.tp - ref) * d <= 0) { bad('el precio ya pasó el objetivo'); continue; }
      let px = null, qty = z.qty; if (real) { const r = await act({id: `${b.id}:${sym}:${w.entryT}:o`, t: 'open', sym, side: w.side, qty: z.qty, px: ref, sl: z.sl, tp: z.tp}); if (!r.ok) { bad(r.err); if (r.off) { st.off = true; return steps; } continue; } px = r.px; qty = r.qty; } else { const x = V.walk(d > 0 ? bk.asks : bk.bids, z.qty); if (!x.full) { bad('no hay suficiente dinero en el libro para ese tamaño'); continue; } px = x.px; }
      const f = {id: b.id + sym + w.entryT, sym, side: w.side, mode: cfg.mode, t: now, lag: Math.round((now - w.entryT) / 6e3) / 10, qty, simIn: w.entry, in: px, sl: z.sl, tp: z.tp}; F.push(f); L.pos = Object.assign({}, f, {entryT: w.entryT, simQty: w.qty, simSl: w.sl});
      if (real && say) say(`${cfg.mode === 'real' ? 'Dinero real' : 'Demo'} · ${b.name}`, `${d > 0 ? 'Compró' : 'Vendió en corto'} ${V.base(sym)} a ${px}. Stop en ${z.sl}.`);
    }
  }
  return steps;
}
/* Todos los bots de una cuenta. o: {u, uid, owner, all, scriptsOf(), userSeries, getCandles, now, pushOut, unpack, gz} */
async function round(o) {
  const L = o.all.filter(b => b && b.live && V.MODES[b.live.mode] && b.live.on !== false && b.status !== 'archived'), ref = o.u.collection('data').doc('botlab_live'), d0 = await ref.get(); if (!L.length && !d0.exists) return 0;
  const D = d0.exists ? JSON.parse(o.unpack(d0.data().items)) : {bots: {}}; let n = 0, ch = false; for (const id of Object.keys(D.bots)) if (!o.all.some(b => b.id === id)) { delete D.bots[id]; ch = true; }
  for (const b of L) { try {
    const v = (b.versions || []).find(x => x.v === b.mainV); if (!v) continue; const spec = B.normalizeSpec(v.spec), cfg = Object.assign({}, b.live); if (cfg.mode !== 'shadow' && !o.owner) continue; if (V.validate(cfg).length || !V.canRun(spec).ok) continue;
    let st = D.bots[b.id]; if (!st || st.at !== cfg.at || st.v !== b.mainV) { const old = st; st = D.bots[b.id] = {at: cfg.at, mode: cfg.mode, v: b.mainV, lanes: {}, F: (old && old.F) || [], ses: {}}; if (old) for (const [s, l] of Object.entries(old.lanes)) if (l.pos && old.mode === cfg.mode && old.at === cfg.at) st.lanes[s] = l; else if (l.pos) { const f = st.F.find(x => x.id === l.pos.id); if (f) Object.assign(f, {done: true, out: null, net: null, tOut: o.now, why: 'Se cambió de modo'}); } ch = true; } if (st.off) continue;
    let sess = [], uniD = null; if (b.uni) { const sd = await o.u.collection('data').doc('botlab_server_' + b.id).get(); if (!sd.exists) continue; const U = uniD = JSON.parse(o.unpack(sd.data().items)); sess = U.s.filter(s => s.open || (st.lanes[s.sym] || {}).pos).map(s => ({sym: s.sym, ses: s, k: cfg.capital / U.capital})); }
    else { const syms = Array.isArray(spec.basket) && spec.basket.length ? spec.basket : [spec.symbol], iv = B.IV_MS[spec.interval], scripts = await o.scriptsOf(); for (const sym of syms) { let s = st.ses[sym]; if (!s) { const sp = JSON.parse(JSON.stringify(spec)); sp.symbol = sym; sp.live = true; delete sp.basket; delete sp.intervals; sp.risk.riskPct = Math.min(sp.risk.riskPct, V.MAX_RISK * syms.length); sp.risk.maxLeverage = Math.min(sp.risk.maxLeverage, cfg.lev); s = st.ses[sym] = P.newSession({id: b.id + sym, v: b.mainV, spec: sp, capital: cfg.capital / syms.length, startT: Math.floor(o.now / iv) * iv}); }
        if (!s.last || o.now >= s.last.t + 2 * iv) { const ro = {nova: globalThis.NovaNexus, user: null}; await P.step(s, async (a, i, c) => { const C = await o.getCandles(a, i, c), us = o.userSeries(s.spec, C, scripts); ro.user = Object.keys(us).length ? us : null; return C; }, ro, o.now); s.curve = s.curve.slice(-2); s.ledger = s.ledger.slice(-40); } sess.push({sym, ses: s, k: 1}); } }
    if (cfg.mode === 'real') { const run = (b.paper || []).filter(s => s.status === 'running' && s.v === b.mainV), inp = b.uni ? X.inputOf(spec, U0.hydrate(uniD, spec), o.now, B.IV_MS[spec.interval], P.verify, uniD.curve) : X.inputOf(spec, run, o.now, B.IV_MS[spec.interval], P.verify), ex = inp && X.exam(inp); if (!(ex && ex.ready) && !(cfg.passed && ex && !ex.bad)) sess = sess.filter(x => (st.lanes[x.sym] || {}).pos); } // dejó de pasar el examen: ya no abre, solo cuida lo abierto
    const say = (title, body) => o.pushOut && o.pushOut.push({title, body, tag: 'live-' + b.id + title.length + body.length}); n += await runBot(b, spec, st, sess, cfg, o.market || market, cfg.mode === 'shadow' ? null : acts => (o.send || sendTrader)(o.uid, b.id, acts), o.now, say); st.t = o.now; st.F = st.F.slice(-300); st.open = Object.values(st.lanes).filter(l => l.pos).length; ch = true;
  } catch (e) { console.log('· ejecución: ' + String(e.message || e).slice(0, 100)); } }
  if (ch) await ref.set({items: o.gz(JSON.stringify(D)), at: o.now}); if (n) console.log(`· ejecución: ${L.length} bots, ${n} pasos`); return n;
}
module.exports = {round, runBot, market};
