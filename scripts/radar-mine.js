// VORTEX · Nexus Pixel busca grandes oportunidades también en Atlas y en los screeners que creó cada quien, con la app cerrada.
// Las del Screener de Nova Nexus las sigue buscando el servidor de avisos (worker/radar-server.mjs) y son para todos los que lo encendieron.
// Aquí van las PRIVADAS: solo le llegan a la cuenta dueña del screener (o al creador, las de Atlas). Mismos filtros, misma exigencia y misma IA (radar.js).
// El registro de GitHub es público: nunca se imprimen cuentas, monedas ni reglas.
'use strict';
const RD = require('../radar.js'), KEEP = 60, PER_USER = 5, base = s => s.replace(/(USDT|USDC)$/, '');
const id = c => [c.s, c.tf, c.side].join('|'), okS = (v, e, d) => v > 0 && (e - v) * d > 0;
async function btcTrend(getK) { try { const c = (await getK('BTCUSDT', '4h')).map(k => k.c), a = RD.ema(c, 50), b = RD.ema(c, 200), i = c.length - 1; return a[i] > b[i] ? true : a[i] < b[i] ? false : null; } catch { return null; } }
/* cand: {s, tf, side: 'buy'|'sell', sc: puntaje 2–5, src: de dónde salió, e/sl/tp: solo si la señal ya trae su plan (Atlas)}.
   Una misma señal se juzga una sola vez aunque la tengan varias personas (memo). Devuelve la oportunidad o null */
async function judge(c, {getK, st, ask, btcUp, now, memo}) {
  const k = id(c) + (c.sl ? '|' + c.sl : ''); if (memo.has(k)) return memo.get(k); const p = (async () => {
    const cs = await getK(c.s, c.tf); if (!cs || cs.length < 130) return null; let htf = null; try { htf = await getK(c.s, RD.HTF[c.tf]); } catch {}
    const sig = {side: c.side, score: c.sc, ago: 0, src: /^Atlas/.test(c.src) ? c.src : 'de un screener propio'}, ev = RD.evaluate(cs, sig, htf, btcUp), d = c.side === 'buy' ? 1 : -1; if (c.sl && c.tp) Object.assign(ev, {entry: c.e, stop: c.sl, target: c.tp});
    const score = RD.scoreOf(ev.f, st.w); if (score < st.min) return null;
    const P = RD.buildPrompt({symbol: c.s, tf: c.tf, sig, side: c.side, ev, score, chg: cs.length > 24 ? (cs[cs.length - 1].c / cs[cs.length - 1 - (c.tf === '4h' ? 6 : 24)].c - 1) * 100 : 0, btcUp, closes: cs.slice(-24).map(x => x.c)}, st), ai = await ask(P); if (!ai || !(ai.v === 'fuerte' || ai.v === 'buena') || !(ai.conf >= 70)) return null;
    const fix = c.sl && c.tp, stop = !fix && okS(ai.stop, ev.entry, d) ? ai.stop : ev.stop, target = !fix && okS(ai.target, ev.entry, -d) ? ai.target : ev.target;
    return {id: 'm' + now.toString(36) + c.s.toLowerCase().slice(0, 6), symbol: c.s, tf: c.tf, side: c.side, src: c.src, t: cs[cs.length - 1].t, at: now, entry: ev.entry, stop, target, score, ai: ai.conf, v: ai.v, why: ai.why}; })().catch(() => null);
  memo.set(k, p); return p; }
const fmt = v => (+v).toLocaleString('en-US', {maximumFractionDigits: Math.abs(v) >= 1000 ? 1 : Math.abs(v) >= 1 ? 3 : 6});
const msgOf = o => ({title: `${o.v === 'fuerte' ? 'Gran oportunidad' : 'Buena oportunidad'} · ${base(o.symbol)} ${o.side === 'buy' ? 'LONG' : 'SHORT'} ${o.tf}`, body: `${o.src} · entrada ~${fmt(o.entry)} · stop ${fmt(o.stop)} · objetivo ${fmt(o.target)} · confianza IA ${o.ai}%. ${o.why}`.slice(0, 300), tag: 'radar-' + o.id});
/* Una ronda: users = Map(uid → candidatas). load/store(uid) guardan sus oportunidades; send(uid, mensajes) avisa */
async function round({users, getK, st, ask, load, store, send, now}) {
  const out = {users: 0, cands: 0, found: 0, sent: 0}, memo = new Map(), btcUp = users.size ? await btcTrend(getK) : null;
  for (const [uid, all] of users) { const log = (await load(uid)) || []; let ch = false; out.users++;
    for (const o of log.filter(o => !o.res).slice(0, 12)) try { const r = RD.resolve(o, await getK(o.symbol, o.tf)); if (r) { o.res = r.r; o.resAt = r.at; o.resPx = r.px; ch = true; } } catch {}
    const seen = new Set(), l = all.filter(c => !seen.has(id(c)) && seen.add(id(c)) && !RD.markFor(log.concat(st.log || []), c.s, c.tf, c.side, now)).sort((a, b) => b.sc - a.sc), ops = [];
    for (const c of l) { if (ops.length >= PER_USER) break; out.cands++; const o = await judge(c, {getK, st, ask, btcUp, now, memo}); if (o) ops.push(Object.assign({}, o, {src: c.src})); }
    if (ops.length || ch) await store(uid, ops.concat(log).slice(0, KEEP)); if (ops.length) { out.found += ops.length; try { const r = await send(uid, ops.map(msgOf)); out.sent += (r && r.sent) || 0; } catch {} } }
  return out; }
/* Conexión con la base y con el servidor de avisos */
function wire(db, key, url) {
  const post = async (p, b) => { const r = await fetch(url + p, {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify(Object.assign({key}, b)), signal: AbortSignal.timeout(60000)}); if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }, doc = uid => db.collection('users').doc(uid).collection('data').doc('radar_srv');
  return {on: async uid => { try { const d = await db.collection('users').doc(uid).collection('data').doc('radar').get(); return d.exists && JSON.parse(d.data().s || '{}').on === true; } catch { return false; } },
    state: async () => { const s = await post('/ext/radar', {want: 1}); return {min: +s.min || 70, w: Object.assign({}, RD.DEF.w, s.w), log: s.log || []}; }, ask: async P => (await post('/ext/radar', {sys: P.sys, user: P.user})).ai || null,
    load: async uid => { const d = await doc(uid).get(); try { return d.exists ? JSON.parse(d.data().log || '[]') : []; } catch { return []; } }, store: (uid, log) => doc(uid).set({log: JSON.stringify(log), at: Date.now()}), send: (uid, msgs) => post('/bot-push', {uid, kind: 'radar', msgs}) }; }
module.exports = {round, judge, msgOf, wire};
