#!/usr/bin/env node
/* NOVA BOT LAB · reentrenamiento programado (GitHub Actions, sin depender de tu navegador).
   Para cada bot con «ciclo automático» activado: descarga velas cerradas, re-evalúa la versión principal con datos recientes (monitoreo)
   y corre el optimizador walk-forward (ajusta solo con entrenamiento y valida en tramos que no vio).
   · Con la «mejora automática» (encendida por defecto) la versión que gana fuera de muestra pasa a ser la principal y queda A PRUEBA
     en la simulación en vivo. El vigilante (botlab-guard.js) la compara contra la anterior: si rinde peor, regresa sola a la que sí
     funcionaba y anota qué cambio falló para probar otra variante de ese mismo filtro; si rinde igual o mejor, la confirma.
   · Nunca envía órdenes reales: todo es simulación (paper trading).
   · Sin la variable FIREBASE_SERVICE_ACCOUNT no hace nada (sale sin error). Nunca imprime secretos ni datos de usuarios. */
'use strict';
const {planOf} = require('./usage.js'), LV = require('./bots-live.js');
const CPT = require('../botlab-compact.js'), G = require('../botlab-guard.js'), BR = require('../botlab-brain.js'), NT = require('../botlab-notify.js'), B = require('../botlab-engine.js'), O = require('../botlab-optimizer.js'), P = require('../botlab-paper.js'), RK = require('../botlab-risk.js'), U = require('../botlab-universe.js'), X = require('../botlab-exam.js');
try { require('../nova-nexus.js'); } catch {}
let Pine = null; try { Pine = require('../pine.js'); } catch {}
/* Indicadores incluidos en la app (catálogo: Nova Nexus, Señales iA 2.7…): los bots los usan como 'cat:<id>' y no viven en data/scripts */
function catalogScripts() { try { const vm = require('vm'), fs = require('fs'), ctx = {}; vm.runInNewContext(fs.readFileSync(require('path').join(__dirname, '..', 'catalog.js'), 'utf8'), ctx); return (ctx.CCTCatalog || []).map(c => ({id: 'cat:' + c.id, name: c.name, code: c.code, builtin: true})); } catch { return []; } }
const BASES = ['https://data-api.binance.vision/api/v3', 'https://api.binance.com/api/v3']; // los runners de GitHub no siempre llegan a api.binance.com

async function history(sym, itv, count, max) { // velas CERRADAS, paginadas hacia atrás
  const want = Math.min(max || 8000, Math.max(200, count | 0)), out = []; let end = Date.now();
  while (out.length < want) {
    let raw = null; for (const base of BASES) { try { const r = await fetch(`${base}/klines?symbol=${encodeURIComponent(sym)}&interval=${itv}&limit=1000&endTime=${end}`); if (r.ok) { raw = await r.json(); break; } } catch {} }
    if (!raw) { // Binance no responde: velas guardadas por VORTEX o el mismo par de otro exchange (Bybit, OKX, BingX, MEXC…)
      if (out.length) break; try { const M = require('../markets.js'); return (await M.klinesAny(sym, itv, Math.min(1000, want))).slice(-want); } catch { throw new Error('No se pudieron descargar velas de ' + sym); } }
    if (!raw.length) break;
    out.unshift(...raw.map(d => ({t: d[0], o: +d[1], h: +d[2], l: +d[3], c: +d[4], v: +d[5], ct: d[6]}))); end = raw[0][0] - 1; if (raw.length < 1000) break;
  }
  return out.filter(c => c.ct < Date.now()).slice(-want).map(({ct, ...c}) => c);
}
const userOps = sp => { const o = []; for (const g of [sp.entry, sp.exit]) for (const s of ['long', 'short']) for (const c of g[s] || []) for (const x of [c.a, c.b]) if (x && x.k === 'user') o.push(x); return o; };
function userSeries(spec, candles, scripts) { // ejecuta tus indicadores Pine sobre las velas (mismo motor que la app)
  const uo = userOps(spec), user = {}; if (!uo.length) return user; if (!Pine) throw new Error('Motor Pine no disponible en el servidor');
  for (const sid of [...new Set(uo.map(x => x.sid))]) {
    const sc = scripts.find(x => x.id === sid); if (!sc || !sc.code) throw new Error('El indicador «' + (uo.find(x => x.sid === sid).sname || sid) + '» ya no existe en tu cuenta');
    const res = Pine.run(sc.code, candles, {interval: spec.interval, symbol: spec.symbol, name: sc.name, timeLimitMs: 90000, alertCap: 30000, logLabels: true}); if (!res.ok) throw new Error('Tu indicador falló en el servidor: ' + ((res.error && res.error.msg) || ''));
    const src = O.extractSources(res, candles.length);
    for (const x of uo.filter(y => y.sid === sid)) { const f = O.pickSource(src, x, candles.length); if (!f) throw new Error('El indicador «' + (x.sname || sid) + '» ya no tiene la línea «' + (x.sl || x.src) + '»'); user[sid + '|' + x.src] = f.series; }
  }
  return user;
}
/* ───────── Análisis del bot: dónde opera mejor y dónde no (va a Neural Brain cada noche) ─────────
   Prueba la versión principal en cada moneda (las suyas o las 8 principales) y en 15m, 1h y 4h, y junta qué horario, tendencia,
   volatilidad y lado le funcionan. Es información para aprender, no cambia el bot por sí sola. */
const AN_IVS = ['15m', '1h', '4h'], pct1 = x => (x >= 0 ? '+' : '') + (Math.round(x * 10) / 10) + ' %', base = s => String(s).replace(/USDT$/, '');
async function analyzeBot(bot, spec, scripts, getCandles, now) {
  const syms = learnSyms(spec), ivs = [...new Set([spec.interval, ...AN_IVS])].slice(0, 4), rows = [], agg = {hour: {}, trend: {}, vol: {}, side: {}};
  for (const iv of ivs) for (const sym of syms) {
    try {
      const C = await getCandles(sym, iv, 2000); if (C.length < 400) continue;
      const sp = JSON.parse(JSON.stringify(spec)); sp.symbol = sym; sp.interval = iv; delete sp.basket; delete sp.intervals;
      const u = userSeries(sp, C, scripts), r = B.backtest(C, sp, {nova: globalThis.NovaNexus, user: Object.keys(u).length ? u : undefined}), m = r.metrics;
      rows.push({sym, iv, n: m.n, ret: m.retPct, win: m.winRate, dd: m.maxDDPct, pf: m.pfInf ? 99 : m.profitFactor, oos: (r.segments.val.retPct || 0) + (r.segments.test.retPct || 0)});
      if (iv === spec.interval) for (const k of Object.keys(agg)) for (const [kk, v] of Object.entries((r.breakdown || {})[k] || {})) { const a = agg[k][kk] || (agg[k][kk] = {n: 0, net: 0, wins: 0}); a.n += v.n; a.net += v.net; a.wins += v.wins; }
    } catch {}
  }
  if (!rows.length) return null;
  const ok = rows.filter(r => r.n >= 5), score = r => r.oos + r.ret * .5 - r.dd * .3, sorted = ok.slice().sort((a, b) => score(b) - score(a));
  const byIv = ivs.map(iv => { const x = rows.filter(r => r.iv === iv); return {iv, n: x.reduce((a, r) => a + r.n, 0), ret: x.length ? x.reduce((a, r) => a + r.ret, 0) / x.length : 0, pos: x.filter(r => r.ret > 0).length, of: x.length}; });
  const bySym = syms.map(sym => { const x = rows.filter(r => r.sym === sym && r.iv === spec.interval)[0]; return x ? {sym, ret: x.ret, n: x.n, win: x.win} : null; }).filter(Boolean).sort((a, b) => b.ret - a.ret);
  const nice = {hour: k => `${k}:00–${(+k + 4) % 24}:00 UTC`, trend: k => ({up: 'tendencia alcista', down: 'tendencia bajista', flat: 'mercado lateral'}[k] || k), vol: k => ({low: 'volatilidad baja', mid: 'volatilidad media', high: 'volatilidad alta'}[k] || k), side: k => ({long: 'compras (long)', short: 'ventas (short)'}[k] || k)};
  const best = [], worst = []; for (const k of Object.keys(agg)) { const e = Object.entries(agg[k]).filter(([, v]) => v.n >= 5); if (e.length < 2) continue; e.sort((a, b) => b[1].net - a[1].net); best.push(`${nice[k](e[0][0])} (${e[0][1].n} op., ${Math.round(e[0][1].wins / e[0][1].n * 100)} % aciertos)`); const w = e[e.length - 1]; if (w[1].net < 0) worst.push(`${nice[k](w[0])} (${w[1].n} op., pierde)`); }
  const fmt = r => `${base(r.sym)} ${r.iv}: ${pct1(r.ret)} · ${r.n} op. · ${r.win == null ? '—' : Math.round(r.win) + ' %'} aciertos · caída ${Math.round(r.dd * 10) / 10} %`;
  const lines = [`Análisis de «${bot.name}» (v${bot.mainV}) · ${new Date(now).toISOString().slice(0, 10)} · probado en ${syms.length} monedas y ${ivs.length} temporalidades (~2000 velas cada una).`,
    sorted[0] ? `Mejor combinación: ${fmt(sorted[0])}.` : 'Ninguna combinación tuvo operaciones suficientes.',
    sorted.length > 1 ? `Le va bien en: ${sorted.slice(0, 4).filter(r => r.ret > 0).map(fmt).join(' | ') || '—'}.` : '',
    `Le va mal en: ${sorted.slice().reverse().filter(r => r.ret < 0).slice(0, 4).map(fmt).join(' | ') || 'ninguna pierde claramente'}.`,
    `Por temporalidad: ${byIv.map(x => `${x.iv} ${pct1(x.ret)} en promedio (${x.pos}/${x.of} monedas ganan, ${x.n} op.)`).join(' · ')}.`,
    bySym.length ? `Por moneda en ${spec.interval}: ${bySym.map(x => `${base(x.sym)} ${pct1(x.ret)}`).join(', ')}.` : '',
    best.length ? `Opera mejor con: ${best.join('; ')}.` : '', worst.length ? `Evitar: ${worst.join('; ')}.` : '',
    `Su configuración actual: ${Array.isArray(spec.basket) && spec.basket.length ? spec.basket.map(base).join(', ') : base(spec.symbol)} en ${spec.interval}.`].filter(Boolean);
  return {at: now, v: bot.mainV, text: lines.join('\n'), best: sorted.slice(0, 5), worst: sorted.slice(-5).reverse(), byIv, bySym};
}
/* Enfocar la cesta: elige las monedas que ganaron ANTES del tramo reservado (sin mirar al futuro) y comprueba en ese tramo final que el bot
   enfocado gana más que con todas. Así el bot se va moviendo hacia la combinación que le funciona, dentro de lo que tú le pediste. */
function focusBasket(spec, series, ropts) {
  if (!(Array.isArray(spec.basket) && spec.basket.length >= 4)) return null;
  const cap = spec.risk.capital, H0 = .85, inB = series.filter(x => spec.basket.includes(x.sym)); if (inB.length < 4) return null;
  const pre = inB.map(x => ({sym: x.sym, net: B.tradeStats(O.runS([x], spec, 0, H0, 0, ropts, cap / inB.length), cap).net})).sort((a, b) => b.net - a.net);
  let keep = pre.filter(x => x.net > 0).map(x => x.sym); if (keep.length < 3) keep = pre.slice(0, 3).map(x => x.sym); if (keep.length === inB.length) return null;
  const cand = JSON.parse(JSON.stringify(spec)); cand.basket = keep; if (!keep.includes(cand.symbol)) cand.symbol = keep[0];
  const hb = B.tradeStats(O.runS(inB, spec, .55, 1, H0, ropts, cap), cap), hc = B.tradeStats(O.runS(inB.filter(x => keep.includes(x.sym)), cand, .55, 1, H0, ropts, cap), cap);
  const ok = hc.n >= 5 && hc.net > 0 && hc.net > hb.net + cap * .01 && hc.maxDDPct <= hb.maxDDPct * 1.25 + 1;
  return {ok, candidate: B.normalizeSpec(cand), keep, dropped: inB.map(x => x.sym).filter(s => !keep.includes(s)), hold: {cand: hc, base: hb}};
}
async function retrainBot(bot, scripts, getCandles, now, brainCtx) {
  const v = bot.versions.find(x => x.v === bot.mainV); if (!v) return {at: now, status: 'error', reason: 'Sin versión principal'};
  const spec = B.normalizeSpec(v.spec), cyc = cycOf(bot), bars = Math.min(8000, Math.max(1500, cyc.bars || 4000));
  try {
    const candles = await getCandles(spec.symbol, spec.interval, bars); if (candles.length < 300) throw new Error('Pocas velas disponibles (' + candles.length + ')');
    const user = userSeries(spec, candles, scripts), ropts = {nova: globalThis.NovaNexus, user: Object.keys(user).length ? user : null};
    const res = B.backtest(candles, spec, {nova: ropts.nova, user: ropts.user || undefined}), m = res.metrics;
    // aprende con TODAS las monedas que opera el bot (su cesta), no solo con la principal: así junta suficientes operaciones para comprobar una mejora
    const syms = learnSyms(spec), series = [{sym: spec.symbol, C: candles, user: ropts.user}];
    for (const sym of syms.slice(1)) { try { const C = await getCandles(sym, spec.interval, bars); if (C.length >= 1200) { const u = userSeries(Object.assign({}, spec, {symbol: sym}), C, scripts); series.push({sym, C, user: Object.keys(u).length ? u : null}); } } catch {} }
    const opt = await O.optimize(candles, spec, {avoid: bot.avoid || null, seed: O.hash(bot.id + new Date(now).toISOString().slice(0, 10)), budget: cyc.budget || 60, ropts, series});
    let focus = null; if (opt.decision !== 'propuesta') { try { focus = focusBasket(spec, series, ropts); } catch {} }
    if (focus && focus.ok) { opt.decision = 'propuesta'; opt.candidate = focus.candidate; opt.changes = [{path: 'monedas', from: spec.basket.map(base).join(', '), to: focus.keep.map(base).join(', ')}]; opt.oos = {folds: 1, winsVsBase: 1, cand: {n: focus.hold.cand.n, net: focus.hold.cand.net}, base: {n: focus.hold.base.n, net: focus.hold.base.net}}; opt.reasons = [`Se enfoca en ${focus.keep.map(base).join(', ')}: ${focus.dropped.map(base).join(', ')} le restaban.`]; opt.focus = true; }
    let br = null; // bot conectado a un cerebro de Neural Brain: además prueba las ideas del cerebro y elige la mejor que gane fuera de muestra
    if (brainCtx) { try { br = await BR.improve({candles, spec, ropts: {nova: ropts.nova, user: ropts.user || undefined}, base: res, opt, link: brainCtx.link, memory: brainCtx.memory, now}); brainCtx.out = br; } catch (e) { brainCtx.out = {brain: {at: now, error: String(e.message || e).slice(0, 200)}, memory: brainCtx.memory || []}; } }
    if (br && br.candidate && opt.decision !== 'propuesta' || br && br.candidate && br.brain.best && br.brain.best.from !== 'optimizador') { opt.decision = 'propuesta'; opt.candidate = br.candidate; opt.changes = []; opt.oos = null; opt.holdout = null; opt.folds = []; opt.reasons = (opt.reasons || []).concat([br.note]); }
    return {at: now, note: br && br.candidate ? br.note : opt.focus ? opt.reasons[0] : undefined, brain: br ? br.brain : undefined, v: bot.mainV, status: 'ok', symbol: spec.symbol, interval: spec.interval, bars: candles.length, from: candles[0].t, to: candles[candles.length - 1].t,
      monitor: {n: m.n, net: m.net, retPct: m.retPct, maxDDPct: m.maxDDPct, winRate: m.winRate, val: res.segments.val.retPct, test: res.segments.test.retPct, buyHold: res.buyHold.retPct, verdict: res.verdict.level},
      decision: opt.decision, coins: opt.coins || 1, reasons: opt.reasons, changes: opt.changes, folds: opt.folds, oos: opt.oos, holdout: opt.holdout, candidate: opt.candidate, dims: opt.dims};
  } catch (e) { return {at: now, v: bot.mainV, status: 'error', reason: String(e.message || e).slice(0, 300)}; }
}
const PUSH_URL = process.env.PUSH_URL || 'https://vortex-push.soobroon.workers.dev';
async function botPush(uid, msgs) { // avisos de los bots a tus celulares (Worker «vortex-push», con la llave derivada de FIREBASE_SERVICE_ACCOUNT)
  const key = require('./bot-push-key.js').botPushKey(process.env.FIREBASE_SERVICE_ACCOUNT); if (!key) return;
  try { const r = await fetch(PUSH_URL + '/bot-push', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({key, uid, msgs: msgs.slice(-6)})}); const j = await r.json().catch(() => ({})); console.log(`avisos al celular: ${j.sent || 0} enviados a ${j.devices || 0} dispositivo(s)${j.error ? ' · ' + j.error : ''}`); } catch (e) { console.log('avisos al celular: ' + String(e.message || e).slice(0, 120)); }
}
async function postDiscord(url, embeds) { try { const r = await fetch(url + '?wait=false', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({username: 'VORTEX', embeds: embeds.slice(0, 10), allowed_mentions: {parse: []}})}); return r.ok; } catch { return false; } }
/* Precios de compra y venta de los futuros de BingX (todos en una consulta, una vez por vuelta). Sin respuesta: no se mide nada. */
let quoteP = null;
const quotes = () => quoteP || (quoteP = (async () => {
  try { const r = await fetch('https://open-api.bingx.com/openApi/swap/v2/quote/ticker', {signal: AbortSignal.timeout(12000)}), j = await r.json(), m = new Map();
    for (const t of (j && j.data) || []) { const l = +t.lastPrice, a = +t.askPrice || l, b = +t.bidPrice || l; if (a > 0 && b > 0 && a >= b && a / b < 1.05) m.set(String(t.symbol).replace('-', ''), {a, b}); }
    return s => m.get(s) || null; } catch { return () => null; } })());
/* La versión nueva y la anterior, corridas en las MISMAS velas desde que empezó la prueba (null si no se puede) */
async function pairOf(bot, scripts, getCandles, now) {
  const cur = bot.versions.find(x => x.v === bot.mainV), pr = cur && cur.probation, old = pr && bot.versions.find(x => x.v === pr.prevV); if (!old || now - pr.since < 864e5) return null;
  const run = async spec0 => { const spec = B.normalizeSpec(spec0), syms = Array.isArray(spec.basket) && spec.basket.length ? spec.basket : [spec.symbol], ivs = (Array.isArray(spec.intervals) && spec.intervals.length ? spec.intervals : [spec.interval]).filter(i => B.IV_MS[i]), out = {ledger: [], capital: spec.risk.capital, unreal: 0}, k = syms.length * ivs.length;
    for (const iv of ivs) for (const sym of syms) { const sp = JSON.parse(JSON.stringify(spec)); sp.symbol = sym; sp.interval = iv; delete sp.basket; delete sp.intervals; const s = P.newSession({id: 'par', v: 0, spec: sp, capital: spec.risk.capital / k, startT: pr.since}), ro = {nova: globalThis.NovaNexus, user: null};
      await P.step(s, async (a, i, c) => { const C = await getCandles(a, i, c), us = userSeries(sp, C, scripts); ro.user = Object.keys(us).length ? us : null; return C; }, ro, now); if (s.gaps.length) throw new Error('faltan velas'); out.ledger.push(...s.ledger); out.unreal += s.open ? s.open.unreal || 0 : 0; }
    return out; };
  try { return X.versus(await run(cur.spec), await run(old.spec)); } catch (e) { console.log('  comparación de versiones: ' + String(e.message || e).slice(0, 120)); return null; }
}
/* Recomendación de cada bot: avisa cuando cambia a «eliminar», «cambiar» o «pasó el examen» y, si algo sigue pendiente, una vez por semana. Solo recomienda. */
async function adviseAll(u, bots, S, now, pushOut) {
  const ref = u.collection('data').doc('botlab_advice'), d = await ref.get(), old = d.exists ? d.data() : {}, day = Math.floor((now - 6 * 36e5) / 864e5); if (old.day === day) return; // una revisión al día
  const items = {}, say = [], week = now - (old.sentAt || 0) > 7 * 864e5;
  for (const b of bots) { if (b.status === 'archived' || b.status === 'paused') continue; const v = (b.versions || []).find(x => x.v === b.mainV); if (!v) continue; const spec = B.normalizeSpec(v.spec), iv = B.IV_MS[spec.interval]; let inp = null;
    if (b.uni) { if (b.uniOn === false) continue; const sd = await u.collection('data').doc('botlab_server_' + b.id).get(); if (!sd.exists) continue; const D = JSON.parse(unpackStr(sd.data().items)); inp = X.inputOf(spec, U.hydrate(D, spec), now, iv, P.verify, D.curve); }
    else inp = X.inputOf(spec, (b.paper || []).filter(s => s.status === 'running' && s.v === b.mainV), now, iv, P.verify);
    if (!inp) continue; const a = X.advice(inp), k0 = ((old.items || {})[b.id] || {}).k; items[b.id] = {k: a.k, pass: a.exam.pass, n: a.exam.m.n}; if (/^(eliminar|cambiar|listo)$/.test(a.k) && (a.k !== k0 || week)) say.push({b, a}); }
  await ref.set({day, at: now, items, sentAt: say.length ? now : old.sentAt || 0}); if (!say.length) return;
  const text = say.slice(0, 6).map(({b, a}) => `${b.name}: ${a.title.charAt(0).toLowerCase() + a.title.slice(1)}. ${a.tips[0] || ''}`.trim());
  pushOut.push({title: 'VORTEX · Revisión de tus bots', body: text.join(' ').slice(0, 300), tag: 'bots-revision'});
  if (!S.dcOff && S.notify && S.notify.url && S.notify.bots !== false && /^https:\/\/(?:(?:ptb|canary)\.)?discord(?:app)?\.com\/api\/webhooks\//.test(S.notify.url)) await postDiscord(S.notify.url, [{title: 'Revisión de tus bots', description: say.slice(0, 6).map(({b, a}) => `**${b.name}** · ${a.title}\n${a.why}${a.tips.length ? '\n' + a.tips.join('\n') : ''}`).join('\n\n').slice(0, 3500), color: 0x548fff, footer: {text: 'Nova Bot Lab · simulación (sin dinero real). Tú decides: nada se elimina solo.'}, timestamp: new Date(now).toISOString()}]);
}
async function paperBot(bot, scripts, getCandles, now, gateF, notify, pushOut) { // avanza las sesiones de paper trading activas (mismo motor que la app; no envía órdenes)
  const out = []; for (const sess of bot.paper || []) {
    if (sess.status !== 'running') continue; const iv = B.IV_MS[sess.spec.interval]; if (sess.last && now < sess.last.t + 2 * iv) continue; const ropts = {nova: globalThis.NovaNexus, user: null, gate: gateF ? gateF(sess) : null};
    const n0 = sess.ledger.length, o0 = sess.open && sess.open.entryT;
    try { await P.step(sess, async (sym, itv, count) => { const C = await getCandles(sym, itv, count); const u = userSeries(sess.spec, C, scripts); ropts.user = Object.keys(u).length ? u : null; return C; }, ropts, now); P.stamp(sess, n0, o0, await quotes(), now); sess.err = null; sess.checkedAt = now; sess.by = 'servidor'; }
    catch (e) { sess.err = String(e.message || e).slice(0, 200); sess.checkedAt = now; sess.by = 'servidor'; }
    const evs = NT.pending(sess); if (evs.length && pushOut) for (const e of evs.slice(-6)) pushOut.push(NT.push(bot, sess, e)); // también a tu celular (servidor de avisos)
    const HK = /^https:\/\/(?:(?:ptb|canary)\.)?discord(?:app)?\.com\/api\/webhooks\//, own = notify !== false && bot.dcDest === 'own' && HK.test(bot.dcHook || '') ? bot.dcHook : null; // canal propio del bot (no si apagaste Discord)
    const dUrl = own || (notify && notify.url && notify.bots !== false && HK.test(notify.url) ? notify.url : null);
    if (evs.length && dUrl && bot.notify !== false) await postDiscord(dUrl, evs.slice(-6).map(e => NT.embed(bot, sess, e)));
    const L = sess.ledger; for (let i = 0; i < L.length - 300; i++) { delete L[i].reasonIn; delete L[i].ctx; delete L[i].sl; delete L[i].tp; } out.push(sess);
  } return out;
}
/* Todos tus bots (también los que crees después) se reentrenan solos cada ~12 h con mejora automática.
   Solo se salta un bot si TÚ apagaste su reentrenamiento a mano en la app o si está archivado. */
const cycOf = bot => Object.assign({enabled: true, everyHours: 12, bars: 4000, auto: true}, bot.cycle || {});
/* Monedas con las que aprende un bot: su cesta; si opera una sola, aprende con las 8 principales (no cambia en qué opera, solo junta más muestra). */
const learnSyms = spec => Array.isArray(spec.basket) && spec.basket.length ? [...new Set([spec.symbol, ...spec.basket])].slice(0, 8) : [...new Set([spec.symbol, ...B.NOVA8])].slice(0, 8);
/* Mejora automática en el servidor: si la candidata ganó fuera de muestra y el bot tiene la mejora automática, pasa a ser la principal
   SIN esperar a que abras la app (antes solo se aplicaba al abrir Nova Bot Lab). La simulación en vivo sigue con la versión nueva.
   La anterior queda en Versiones («anterior») para regresar con un clic. Devuelve el número de la versión nueva o 0. */
const specKey = sp => String(O.hash(JSON.stringify(B.normalizeSpec(sp))));
function promote(bot, r, now, manual) {
  if (!r || r.decision !== 'propuesta' || !r.candidate || (!manual && cycOf(bot).auto === false) || bot.status === 'archived') return 0;
  const sp = B.normalizeSpec(r.candidate); if (!B.validateSpec(sp).ok) return 0;
  const vs = bot.versions || (bot.versions = []), cur = vs.find(x => x.v === bot.mainV);
  if (!manual && cur && cur.probation) { r.decision = 'sin_mejora'; (r.reasons = r.reasons || []).push(`La v${cur.v} sigue a prueba en vivo: esta idea espera a que se confirme o se descarte (un cambio a la vez).`); r.held = true; return 0; }
  if (!manual && (bot.failedSpecs || []).includes(specKey(sp))) { r.decision = 'sin_mejora'; (r.reasons = r.reasons || []).push('Esta misma versión ya falló en vivo: se descarta para no repetirla.'); return 0; }
  const nv = Math.max(0, ...vs.map(x => x.v || 0)) + 1, prev = bot.mainV, chg = (r.changes || []).map(c => `${c.path} ${c.from}→${c.to}`).join('; ');
  vs.forEach(x => { if (x.v === prev) x.state = 'anterior'; });
  vs.push(Object.assign({v: nv, spec: sp, at: now, note: String(r.note || ('Reentrenamiento: ' + chg)).slice(0, 200), origin: 'servidor' + (r.note ? ' (cerebro)' : ' (reentrenamiento)'), state: 'principal', auto: true},
    manual ? {} : {probation: {since: now, prevV: prev, changes: (r.changes || []).map(c => ({path: c.path, from: c.from, to: c.to})), expectDD: r.holdout && r.holdout.cand ? r.holdout.cand.maxDDPct : null}}));
  bot.mainV = nv; const j = bot.journal || (bot.journal = []);
  const why = r.oos ? ` Fuera de muestra la nueva ganó ${Math.round(r.oos.cand.net)} contra ${Math.round(r.oos.base.net)} de la anterior (${r.oos.cand.n} operaciones${r.coins > 1 ? ` en ${r.coins} monedas` : ''}).` : '';
  j.push({t: now, kind: 'versión', text: manual ? `v${nv}: ${r.note} (antes v${prev}; en Versiones puedes regresar).` : `Mejora automática (servidor): la v${nv} pasó a ser la principal en lugar de la v${prev}.${why} Queda A PRUEBA: solo se confirma si le gana a la v${prev} en las mismas velas; si no, regresa sola.`});
  restartPaper(bot, sp, nv, prev, now, manual);
  if (j.length > 300) j.splice(0, j.length - 300); bot.updatedAt = now; return nv;
}
/* La simulación en vivo continúa con la versión nueva, en las mismas monedas y temporalidades */
function restartPaper(bot, sp, nv, prev, now, manual) {
  const j = bot.journal || (bot.journal = []), run = (bot.paper || []).filter(x => x.status === 'running');
  if (run.length) { // la simulación en vivo continúa con la versión nueva, en las mismas monedas y temporalidades
    const cap = run.reduce((a, x) => a + (+x.capital || 0), 0) || sp.risk.capital, grp = now.toString(36) + 'g';
    for (const x of run) { if (x.open) P.closeOpen(x, now, 'Cambio de versión'); x.status = 'stopped'; x.pausedAt = now; } // la operación abierta queda en el historial (antes desaparecía)
    const oldB = JSON.stringify(((bot.versions.find(x => x.v === prev) || {}).spec || {}).basket || []), newB = JSON.stringify(sp.basket || []);
    const targets = (manual || oldB !== newB) && Array.isArray(sp.basket) && sp.basket.length ? [...new Set(run.map(x => x.spec.interval))].flatMap(iv => sp.basket.map(sym => ({spec: {symbol: sym, interval: iv}}))) : run;
    for (const x of targets) { const s2 = JSON.parse(JSON.stringify(sp)); s2.symbol = x.spec.symbol; s2.interval = x.spec.interval; delete s2.basket; delete s2.intervals; const ns = P.newSession({id: now.toString(36) + Math.random().toString(36).slice(2, 6), v: nv, spec: s2, capital: cap / targets.length, startT: now}); ns.grp = grp; bot.paper.push(ns); }
    j.push({t: now, kind: 'paper', text: `La simulación en vivo se reinició con la v${nv}.`});
  }
}
/* Vigilante: la versión a prueba rindió peor en vivo → vuelve la anterior y se anota lo que falló (no se repite; se prueba otra variante) */
function rollback(bot, ev, now) {
  const vs = bot.versions || [], cur = vs.find(x => x.v === bot.mainV), pr = cur && cur.probation, pv = pr && vs.find(x => x.v === pr.prevV);
  if (!cur || !pr) return 0; if (!pv) { delete cur.probation; return 0; }
  bot.failedSpecs = [...new Set([...(bot.failedSpecs || []), specKey(cur.spec)])].slice(-30);
  const avoid = ev.unproven ? [] : G.avoidFrom(pr.changes); bot.avoid = G.mergeAvoid(bot.avoid, avoid);
  cur.state = 'descartada'; cur.failed = {at: now, why: ev.why}; delete cur.probation; pv.state = 'principal'; const from = cur.v; bot.mainV = pv.v;
  const j = bot.journal || (bot.journal = []);
  j.push({t: now, kind: 'versión', text: `Regreso automático: la v${from} ${ev.why}. Volvió la v${pv.v}.${avoid.length ? ' No se repetirá: ' + avoid.map(a => `${a.path} = ${a.value}`).join(', ') + '; el optimizador probará otras variantes de ese mismo parámetro.' : ' Esa versión no se repetirá.'}`});
  restartPaper(bot, B.normalizeSpec(pv.spec), pv.v, from, now, false);
  if (j.length > 300) j.splice(0, j.length - 300); bot.updatedAt = now; return pv.v;
}
function confirmV(bot, ev, now) {
  const cur = (bot.versions || []).find(x => x.v === bot.mainV); if (!cur || !cur.probation) return 0;
  delete cur.probation; cur.confirmedAt = now; const j = bot.journal || (bot.journal = []);
  j.push({t: now, kind: 'versión', text: `Mejora confirmada en vivo: la v${cur.v} ${ev.why}. Se queda como principal.`}); bot.updatedAt = now; return cur.v;
}
/* Una sola vez: el bot de Señales iA 2.7 opera también en las 8 monedas principales (lo pediste para que aprenda y opere con más muestra). */
function widen(bot, now) {
  if (bot.widened || bot.status === 'archived' || !/se[nñ]al/i.test(bot.name || '') || !/2\W?7/.test(bot.name || '')) return false;
  const v = (bot.versions || []).find(x => x.v === bot.mainV); if (!v || (Array.isArray(v.spec.basket) && v.spec.basket.length)) { bot.widened = now; return false; }
  const sp = B.normalizeSpec(Object.assign(JSON.parse(JSON.stringify(v.spec)), {basket: [...new Set([v.spec.symbol, ...B.NOVA8])].slice(0, 8)})); if (!B.validateSpec(sp).ok) { bot.widened = now; return false; }
  promote(bot, {decision: 'propuesta', candidate: sp, note: 'Ahora opera y aprende en 8 monedas (BTC, ETH, SOL, BNB, XRP, DOGE, AVAX, LINK).'}, now, true);
  bot.widened = now; return true;
}
const due = (bot, prev, now, force) => { const c = cycOf(bot); if (!c.enabled || bot.status === 'archived' || bot.status === 'paused') return false; if (force) return true; const every = Math.max(6, Math.min(12, c.everyHours || 12)) * 36e5; return !prev || now - (prev.at || 0) >= every - 30 * 6e4; };

/* La app comprime tus scripts cuando son grandes («gz1:» + base64 gzip): sin esto el servidor no los encontraba («ya no existe en tu cuenta») */
const gz = s => s.length > 850000 ? 'gz1:' + require('zlib').gzipSync(Buffer.from(s, 'utf8')).toString('base64') : s; // solo si aun adelgazado no cabe
function unpackStr(v) { return typeof v === 'string' && v.startsWith('gz1:') ? require('zlib').gunzipSync(Buffer.from(v.slice(4), 'base64')).toString('utf8') : v; }
/* Si el servidor ya había avanzado una sesión más que la copia de la app (la app estuvo cerrada), se sigue desde la del servidor:
   así no se repiten operaciones ni avisos. Solo si es el MISMO libro (cadena de hashes), igual que hace la app al juntar. */
function adoptServer(b, srvPaper) {
  for (const lo of b.paper || []) {
    if (lo.status !== 'running') continue; const sv = (srvPaper || []).find(x => x.id === lo.id); if (!sv || !Array.isArray(sv.ledger) || !Array.isArray(lo.ledger)) continue;
    const n = Math.min(lo.ledger.length, sv.ledger.length); let same = true; for (let i = 0; i < n; i++) if (lo.ledger[i].h !== sv.ledger[i].h) { same = false; break; } if (!same) continue;
    if (sv.ledger.length > lo.ledger.length || (sv.last && (!lo.last || sv.last.t > lo.last.t)) || (sv.nN != null && lo.nN == null)) for (const k of ['ledger', 'cash', 'peak', 'anchorT', 'curve', 'open', 'last', 'gaps', 'notes', 'halted', 'err', 'checkedAt', 'nN', 'oN', 'by', 'kst', 'kday']) if (k in sv) lo[k] = sv[k];
  }
}
/* Bots que siguen al Screener completo (50 monedas): corren solo en el servidor y guardan su libro en su propio documento
   (data/botlab_server_<id>), porque 50 simulaciones por bot no caben en el documento de tus bots. */
/* Señales de Atlas que dejó scripts/atlas-run.js, y cómo le ha ido a cada moneda con ellas (lo poco se acerca al promedio de todas, para no confundir suerte con historial) */
let atlSig = null;
async function atlasSig(db) { if (!atlSig) { const d = await db.collection('pro').doc('atlas_sig').get(); atlSig = d.exists ? require('./atlas-lib.js').unz(d.data().items) : {}; } return atlSig; }
function atlasLearn(G, now) { const e = Object.entries(G.s), n = e.reduce((a, [, x]) => a + x.n, 0), avg = n ? e.reduce((a, [, x]) => a + x.z, 0) / n : 0, r3 = x => Math.round(x * 1000) / 1000, by = {}; for (const [s, x] of e) by[s] = {n: x.n, win: x.n ? Math.round(x.w / x.n * 100) : null, a: x.n ? r3(x.z / x.n) : 0, h: r3((x.z + 30 * avg) / (x.n + 30))}; return {at: Math.floor(now / 864e5) * 864e5, by, pool: {n: 0, a: r3(avg), h: r3(avg)}, base: r3(avg)}; }
async function runUni(u, db, b, S, getCandles, now) {
  const v = (b.versions || []).find(x => x.v === b.mainV); if (!v) return 0; const spec = B.normalizeSpec(v.spec), iv = B.IV_MS[spec.interval], ref = u.collection('data').doc('botlab_server_' + b.id), d0 = await ref.get();
  let D = null; if (d0.exists) D = JSON.parse(unpackStr(d0.data().items)); /* si no se puede leer, falla y no se pisa */
  const on = b.uniOn !== false && b.status !== 'paused', slot = Math.floor(now / iv); let L = null; try { const l = await u.collection('data').doc('botlab_learn_' + b.id).get(); if (l.exists) L = JSON.parse(l.data().items); } catch {} // lo que aprendió (scripts/bots-learn.js)
  let atl = null; if (spec.learn === 'atlas') { const G = (await atlasSig(db))[spec.interval]; if (!G || G.slot < (slot - 1) * iv) return 0; /* el servidor aún no revisa esa vela */ L = atlasLearn(G, now); const mem = new Map(); atl = {G, nova: {atlas: s => { if (!mem.has(s)) { const x = G.s[s]; mem.set(s, x ? require('./atlas-lib.js').decode(x.t0, iv, x.b) : null); } return mem.get(s); }}}; }
  if (D && D.slot === slot && D.on === on && D.v === b.mainV && !D.retry && !(L && D.lat !== L.at)) return 0; // aún no cierra una vela nueva
  let top = on ? (await require('./discord-screener.js').topSymbols(spec.universe)).map(t => t.symbol) : [];
  if (on && D && top.length < spec.universe * .6) { const l = D.s.filter(s => !s.out).map(s => s.sym); if (l.length > top.length) top = l; } // Binance no dio la lista: se sigue con la anterior
  if (atl) top = top.filter(s => atl.G.s[s]);
  const r = await U.round(D, b, spec, top, on, getCandles, {learn: L, nova: atl ? atl.nova : globalThis.NovaNexus, gate: ss => RK.gateFor(S.risk, ss, now), quote: await quotes()}, now);
  await ref.set({items: 'gz1:' + require('zlib').gzipSync(Buffer.from(JSON.stringify(r.doc), 'utf8')).toString('base64'), at: now});
  console.log(`· bot del Screener ${spec.interval}: ${r.stepped} monedas revisadas, ${r.opened.length} entradas, ${r.closed.length} cierres${r.failed ? `, ${r.failed} sin velas` : ''}`);
  if (r.opened.length + r.closed.length) { // UN solo aviso por vuelta con todo junto (serían decenas al día)
    const m = U.message(b, spec, r); await botPush(u.id, [{title: m.title, body: m.body, tag: `bot-${b.id}-${slot}`}]);
    const HK = /^https:\/\/(?:(?:ptb|canary)\.)?discord(?:app)?\.com\/api\/webhooks\//, own = b.dcDest === 'own' && HK.test(b.dcHook || '') ? b.dcHook : null, url = S.dcOff || b.notify === false ? null : own || (S.notify && S.notify.url && S.notify.bots !== false && HK.test(S.notify.url) ? S.notify.url : null);
    if (url) await postDiscord(url, [m.embed]);
  }
  return r.stepped;
}
async function main() {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT; if (!raw) { console.log('FIREBASE_SERVICE_ACCOUNT no está configurado: no hay nada que hacer. (Ver INSTALL.md → Reentrenamiento programado)'); return; }
  const MODE = process.env.MODE || 'all'; // retrain | paper | all
  let admin; try { admin = require('firebase-admin'); } catch { console.log('Falta firebase-admin (npm i --no-save firebase-admin)'); process.exit(1); }
  admin.initializeApp({credential: admin.credential.cert(JSON.parse(raw))}); const db = admin.firestore(), now = Date.now(); try { require('../markets.js').setStore(require('./candle-store.js').reader(db)); } catch {}
  const force = process.env.FORCE === '1', cache = new Map();
  const getCandles = async (s, i, n) => { const k = s + '|' + i + '|' + n; if (!cache.has(k)) cache.set(k, await history(s, i, n)); return cache.get(k); };
  /* Solo las cuentas con bots (campo «act» del documento botlab, con su índice): con muchos usuarios ya no se lee la cuenta de cada persona cada 15 min.
     Una vez al día (o si el índice aún no existe) se revisan todas y se marca «act» en los documentos que todavía no lo tienen. */
  const actOf = S => !!((Array.isArray(S.bots) && S.bots.some(b => b && b.status !== 'archived')) || (S.claudio && S.claudio.cfg && S.claudio.cfg.enabled));
  let users = null; const fullScan = process.env.FULL_SCAN === '1' || new Date(now).getUTCHours() === 9;
  if (!fullScan) { try { users = (await db.collectionGroup('data').where('act', '==', true).get()).docs.filter(d => d.id === 'botlab' && d.ref.parent.parent).map(d => d.ref.parent.parent); console.log(`Cuentas con bots: ${users.length}`); } catch (e) { console.log('Índice «act» aún no disponible: se revisan todas las cuentas'); users = null; } }
  if (!users) { users = await db.collection('users').listDocuments(); for (const u of users) { try { const d = await u.collection('data').doc('botlab').get(); if (d.exists && typeof d.data().act !== 'boolean') { let S0 = {}; try { S0 = JSON.parse(unpackStr(d.data().items) || '{}'); } catch {} await d.ref.update({act: actOf(S0)}); } } catch {} } }
  let owner; let nb = 0, nr = 0, np = 0, nps = 0, nbr = 0, rG = 0, cG = 0, nmir = 0;
  for (const u of users) {
    /* Nova Bot Lab es del plan Infinity: sin el plan (p. ej. terminó la prueba de 7 días) los bots de esa cuenta esperan, sin borrarse ni pausarse, y siguen solos si vuelve.
       Si no se puede leer el plan, siguen corriendo: nunca se detiene un bot por un error de lectura. */
    { let plan = ''; try { const pd = await db.collection('plans').doc(u.id).get(); plan = planOf(pd.exists ? pd.data() : null); } catch {} if (plan === 'free' || plan === 'plus') { console.log('· cuenta sin Infinity: sus bots esperan'); continue; } }
    const bd = await u.collection('data').doc('botlab').get(); if (!bd.exists) continue; let S; try { S = JSON.parse(unpackStr(bd.data().items) || '{}'); } catch { continue; }
    let links = {}; try { const bb = await u.collection('data').doc('brain_bots').get(); links = (bb.exists && bb.data().bots) || {}; } catch {} const linked = b => links[b.id] && links[b.id].auto !== false;
    const upd0 = new Map((S.bots || []).filter(b => b && b.id).map(b => [b.id, b.updatedAt || 0])); // cómo estaba cada bot al leerlo (para no pisar lo que hagas en la app mientras corre el servidor)
    const all = S.bots || [], cyc = MODE !== 'paper' ? all.filter(b => b && b.id && b.status !== 'archived' && cycOf(b).enabled) : [], pap = MODE !== 'retrain' ? all.filter(b => b && (b.paper || []).some(x => x.status === 'running')) : []; const uni = MODE !== 'retrain' ? all.filter(b => b && b.uni && b.status !== 'archived') : [];
    for (const b of uni) { try { nps += await runUni(u, db, b, S, getCandles, now); } catch (e) { console.log('· bot del Screener: ' + String(e.message || e).slice(0, 160)); } }
    const execAll = async (scriptsOf, push) => { if (MODE === 'retrain') return; try { if (owner === undefined) owner = await require('./owner.js').ownerUid(admin, db); await LV.round({u, uid: u.id, owner: u.id === owner, all, scriptsOf, userSeries, getCandles, now: Date.now(), pushOut: push, unpack: unpackStr, gz: x => 'gz1:' + require('zlib').gzipSync(Buffer.from(x, 'utf8')).toString('base64')}); } catch (e) { console.log('· ejecución: ' + String(e.message || e).slice(0, 100)); } };
    if (!cyc.length && !pap.length) { if (uni.length) { const pe = []; await execAll(async () => catalogScripts(), pe); if (pe.length) await botPush(u.id, pe); }
      if (uni.length) { const po = []; try { await adviseAll(u, all, S, now, po); } catch (e) { console.log('· revisión de bots: ' + String(e.message || e).slice(0, 120)); } if (po.length) await botPush(u.id, po); } continue; }
    const sd = await u.collection('data').doc('botlab_server').get(), prev = sd.exists ? sd.data() : {}, results = Object.assign({}, prev.results || {}), paper = Object.assign({}, prev.paper || {}), brainMem = Object.assign({}, prev.brainMem || {}); let scripts = null, changed = false, botsChanged = false;
    const loadScripts = async () => { if (scripts !== null) return; try { const s = await u.collection('data').doc('scripts').get(); scripts = s.exists ? JSON.parse(unpackStr(s.data().items || '[]')) : []; if (!Array.isArray(scripts)) scripts = scripts.items || []; } catch { scripts = []; } scripts = scripts.concat(catalogScripts().filter(c => c.code && !scripts.some(x => x.id === c.id))); try { const pro = await db.collection('pro').get(); for (const d of pro.docs) if (!scripts.some(x => x.id === 'cat:' + d.id)) scripts.push({id: 'cat:' + d.id, name: d.id, code: d.data().code, builtin: true}); } catch {} }; // los Nova Nexus PRO ya no están en el repo: se leen de Firestore
    for (const b of all) if (b && b.id && widen(b, now)) { botsChanged = true; console.log('· el bot de Señales 2.7 ahora opera en 8 monedas'); }
    const improved = [], guarded = [], told = Object.assign({}, prev.told || {}); let savedOk = new Set(); // told: mejoras que ya te avisé (cada una, una sola vez)
    for (const b of cyc) { // vigilante: juzga en vivo la versión que está a prueba (regresa o confirma)
      adoptServer(b, (prev.paper || {})[b.id]); const mv = (b.versions || []).find(x => x.v === b.mainV); let pair = null; if (mv && mv.probation) { await loadScripts(); pair = await pairOf(b, scripts, getCandles, now); } const ev = G.evaluate(b, now, null, pair);
      if (ev.action === 'rollback') { const v = rollback(b, ev, now); if (v) { botsChanged = true; guarded.push({b, ev, v, kind: 'rollback'}); console.log(`· vigilante: un bot regresó a su versión anterior (${ev.live.n} operaciones en vivo)`); } }
      else if (ev.action === 'confirm') { if (confirmV(b, ev, now)) { botsChanged = true; guarded.push({b, ev, v: b.mainV, kind: 'confirm'}); console.log(`· vigilante: mejora confirmada en vivo (${ev.live.n} operaciones)`); } }
    }
    for (const b of cyc) { nb++; if (!due(b, results[b.id], now, force, linked(b))) continue; await loadScripts(); const bc = linked(b) ? {link: links[b.id], memory: brainMem[b.id] || []} : null; const r = await retrainBot(b, scripts, getCandles, now, bc); if (bc && bc.out) { brainMem[b.id] = JSON.parse(JSON.stringify(bc.out.memory || [])); nbr++; } const nv = promote(b, r, now); if (nv) { r.applied = {v: nv, at: now}; botsChanged = true; improved.push({b, nv, r}); }
      if (r.status === 'ok') { const pa = (results[b.id] || {}).analysis; if (force || !pa || now - (pa.at || 0) > 20 * 36e5 || pa.v !== b.mainV) { try { const mv = b.versions.find(x => x.v === b.mainV); r.analysis = await analyzeBot(b, B.normalizeSpec(mv.spec), scripts, getCandles, now); if (r.analysis) console.log(`  análisis: ${r.analysis.best[0] ? 'mejor ' + r.analysis.best[0].sym + ' ' + r.analysis.best[0].iv : 'sin datos'}`); } catch (e) { console.log('  análisis: ' + String(e.message || e).slice(0, 100)); } } else r.analysis = pa; } results[b.id] = JSON.parse(JSON.stringify(r)); changed = true; nr++; console.log(`· bot ${nr}${bc ? ' (con cerebro)' : ''}: ${r.status}${r.status === 'error' ? ' · ' + String(r.reason || '').slice(0, 120) : ' · ' + r.decision + (r.brain ? ` · ideas probadas: ${(r.brain.tried || []).length}` : '')}`); if (r.decision === 'propuesta') np++; }
    if (botsChanged) { // la versión nueva también queda en tus bots (tu cuenta) aunque no abras la app
      // se vuelve a leer tu documento justo antes de guardar y solo se reemplazan los bots que cambió el servidor (no se pisa lo que hiciste en la app mientras tanto)
      let fresh = S; try { const fd = await u.collection('data').doc('botlab').get(); const F = fd.exists ? JSON.parse(unpackStr(fd.data().items) || '{}') : null; if (F && Array.isArray(F.bots)) { const mine = new Map((S.bots || []).filter(b => b && b.updatedAt === now).map(b => [b.id, b])); F.bots = F.bots.map(b => { const m = mine.get(b.id); if (!m) return b; if ((b.updatedAt || 0) !== (upd0.get(b.id) || 0)) { mine.delete(b.id); console.log('· un bot se cambió en la app mientras corría el servidor: se respeta lo tuyo (la mejora se aplica al abrir la app)'); return b; } return m; }); fresh = F; savedOk = new Set(mine.keys()); } } catch {}
      const str = gz(CPT.pack(fresh)); let ok = false; // siempre cabe: se quita solo lo repetido (botlab-compact.js)
      try { await u.collection('data').doc('botlab').set({items: str, act: actOf(fresh), updatedAt: admin.firestore.FieldValue.serverTimestamp()}); ok = true; console.log('· mejora aplicada sola en tus bots'); } catch (e) { console.log('· no se pudo guardar la mejora en tus bots (la app la aplica al abrir): ' + String(e.message || e).slice(0, 100)); }
      if (!ok) savedOk = new Set();
      for (const {b} of improved) if (!savedOk.has(b.id) && results[b.id]) delete results[b.id].applied; // no quedó guardada: no se anuncia como aplicada (la app la aplica al abrir)
    } else if (String(bd.data().items).length > 700000) { // se está llenando: se adelgaza sin cambiar nada de tus bots (si no lo tocaste mientras tanto)
      const n0 = String(bd.data().items).length; try { const S0 = JSON.parse(unpackStr(bd.data().items)); const str = CPT.pack(S0, 650000); if (str.length < n0 * .9) { await bd.ref.update({items: str}, {lastUpdateTime: bd.updateTime}); console.log(`· documento de bots adelgazado: ${Math.round(n0 / 1024)} → ${Math.round(str.length / 1024)} KB`); } } catch (e) { console.log('· adelgazar: ' + String(e.message || e).slice(0, 80)); }
    }
    const gateF = RK.gateFor(S.risk, all.flatMap(x => x.status === 'archived' ? [] : x.paper || []), now);
    const pushOut = [];
    // aviso de cada mejora: a tu celular y a Discord (también sale en la app al abrir Nova Bot Lab)
    for (const {b, nv, r} of improved) {
      const tk = b.id + ':' + specKey(b.versions.find(x => x.v === nv).spec); if (!savedOk.has(b.id) || told[tk]) continue; told[tk] = now; changed = true;
      const how = r.oos ? `ganó ${Math.round(r.oos.cand.net)} contra ${Math.round(r.oos.base.net)} de la anterior en pruebas que no vio (${r.oos.cand.n} operaciones${r.coins > 1 ? `, ${r.coins} monedas` : ''})` : 'ganó en pruebas que no vio';
      const what = (r.changes || []).slice(0, 3).map(c => `${c.path.replace(/^risk\./, '').replace(/\.v$/, '')} ${c.from}→${c.to}`).join(', ');
      pushOut.push({title: `🧪 ${b.name} prueba una versión nueva (v${nv})`, body: `En su historial ${how}.${what ? ' Cambió: ' + what + '.' : ''} Falta que lo demuestre en vivo: te aviso si de verdad mejora.`, tag: 'bot-up-' + b.id});
      const HK = /^https:\/\/(?:(?:ptb|canary)\.)?discord(?:app)?\.com\/api\/webhooks\//, own = !S.dcOff && b.dcDest === 'own' && HK.test(b.dcHook || '') ? b.dcHook : null, dUrl = S.dcOff ? null : own || (S.notify && S.notify.url && S.notify.bots !== false && HK.test(S.notify.url) ? S.notify.url : null);
      if (dUrl) await postDiscord(dUrl, [{title: `🧪 ${b.name} prueba una versión nueva · v${nv}`, description: `En su historial ${how}.${what ? '\n**Cambió:** ' + what : ''}\nFalta que lo demuestre en vivo: si no le gana a la anterior en las mismas velas, regresa sola.`, color: 0x548fff, timestamp: new Date(now).toISOString()}]);
    }
    for (const {b, ev, v, kind} of guarded) {
      const tk = b.id + ':' + kind + v; if (!savedOk.has(b.id) || told[tk]) continue; told[tk] = now; changed = true;
      const t = kind === 'rollback' ? `↩️ ${b.name} regresó a la v${v}` : `✅ ${b.name} mejoró de verdad (v${v})`, body = kind === 'rollback' ? `La versión nueva ${ev.why}. Volvió la anterior y probará otra variante.` : `La versión nueva ${ev.why}. Se queda.`;
      pushOut.push({title: t, body, tag: 'bot-guard-' + b.id});
      const HK = /^https:\/\/(?:(?:ptb|canary)\.)?discord(?:app)?\.com\/api\/webhooks\//, own = !S.dcOff && b.dcDest === 'own' && HK.test(b.dcHook || '') ? b.dcHook : null, dUrl = S.dcOff ? null : own || (S.notify && S.notify.url && S.notify.bots !== false && HK.test(S.notify.url) ? S.notify.url : null);
      if (dUrl) await postDiscord(dUrl, [{title: t, description: body, color: kind === 'rollback' ? 0xf2a33a : 0x20bf9f, timestamp: new Date(now).toISOString()}]);
    }
    if (guarded.length) { rG += guarded.filter(x => x.kind === 'rollback').length; cG += guarded.filter(x => x.kind === 'confirm').length; }
    for (const b of pap) { await loadScripts(); adoptServer(b, (prev.paper || {})[b.id]); const ss = await paperBot(b, scripts, getCandles, now, gateF, S.dcOff ? false : S.notify, pushOut); if (ss.length) { paper[b.id] = (b.paper || []).filter(x => x.status === 'running').map(x => x); changed = true; nps += ss.length; }
      else { const run = (b.paper || []).filter(x => x.status === 'running'), have = new Set((paper[b.id] || []).map(x => x.id)); if (run.some(x => !have.has(x.id))) { paper[b.id] = run.map(x => x); changed = true; nmir++; } } } // la app lo avanzó primero (estaba abierta): el servidor guarda su copia igual, para seguirlo en cuanto la cierres
    await execAll(async () => { await loadScripts(); return scripts; }, pushOut);
    if (MODE !== 'retrain') { try { await adviseAll(u, all, S, now, pushOut); } catch (e) { console.log('· revisión de bots: ' + String(e.message || e).slice(0, 120)); } }
    if (pushOut.length) await botPush(u.id, pushOut);
    if (changed) { for (const id of Object.keys(results)) if (!all.some(b => b.id === id)) delete results[id]; for (const id of Object.keys(paper)) if (!all.some(b => b.id === id)) delete paper[id]; for (const id of Object.keys(brainMem)) if (!all.some(b => b.id === id)) delete brainMem[id]; const clean = o => JSON.parse(JSON.stringify(o || {})); // Firestore no acepta «undefined» (p. ej. ctx de una posición abierta): antes el guardado fallaba y los bots no avanzaban
      await u.collection('data').doc('botlab_server').set({results: clean(results), paper: clean(Object.fromEntries(Object.entries(paper).map(([id, l]) => [id, (l || []).map(x => CPT.session(x))]))), brainMem: clean(brainMem), told: Object.fromEntries(Object.entries(told).sort((x, y) => y[1] - x[1]).slice(0, 200)), updatedAt: admin.firestore.FieldValue.serverTimestamp()}); }
  }
  console.log(`Modo ${MODE} · ciclos: ${nb} · reentrenados: ${nr} · con cerebro: ${nbr} · con propuesta: ${np} · sesiones paper avanzadas: ${nps} · bots que llevaba la app y ahora también sigue el servidor: ${nmir} · regresos: ${rG} · confirmadas: ${cG}`);
}
if (require.main === module) main().catch(e => { console.error('Error:', String(e.message || e).slice(0, 200)); process.exit(1); });
module.exports = {atlasLearn, retrainBot, paperBot, due, history, userSeries, promote, rollback, confirmV, pairOf, adviseAll};
