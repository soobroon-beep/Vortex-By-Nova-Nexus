// VORTEX · Radar Atlas: al cerrar cada vela de 1h y 4h corre Atlas en las monedas con más volumen y en las que sigue la gente que pidió avisos.
// Guarda en «pro» (solo lo leen cuentas Infinity): atlas_radar (el plan de cada moneda), atlas_log (marcador en vivo) y atlas_sig (señales para los bots Atlas).
// Lo lanza el Motor (scripts/motor.js) cada 10 min; si no cerró una vela nueva, termina enseguida. La primera vez crea los bots Atlas en la cuenta del creador (solo simulación).
'use strict';
const A = require('../atlas-core.js'), LB = require('./atlas-lib.js'), TF = ['4h', '1h'], KEEP = 5000, TRAIL = 5;
const due = (D, now) => TF.filter(tf => { const s = A.lastSlot(tf, now); return ((D && D.slot && D.slot[tf]) || 0) < s && now - (s + A.MS[tf]) >= 6e4; });
/* Una ronda. S = {D: radar, L: marcador, G: señales} (se cambian) · getK(sym, tf) → velas cerradas */
async function round(S, code, syms, getK, now, log = () => {}) {
  const D = S.D || (S.D = {rows: [], at: {}, slot: {}}), L = S.L || (S.L = {from: now, log: [], old: {}}), G = S.G || (S.G = {}), tfs = due(D, now), out = {tfs, news: {}, bad: 0}; if (!tfs.length) return out;
  const prev = D.rows, ot = new Map(prev.filter(r => r.tf === '4h').map(r => [r.s, r])), new4 = new Map();
  for (const tf of tfs) { // 4h primero: 1h necesita saber qué dice 4h
    const slot = A.lastSlot(tf, now), M = A.MS[tf], rows = [], sig = {}, old = G[tf] || {}, has = new Set(L.log.filter(x => x.tf === tf && !x.x).map(x => x.s)), list = [...new Set([...syms, ...has])];
    for (const s of list) { try {
      const cs = await getK(s, tf); if (cs.length < 260) continue; if (cs[cs.length - 1].t !== slot) { out.bad++; continue; } // la vela aún no llega: se intenta en la siguiente
      const d = await LB.compute(code, s, tf, cs, getK), fourNow = new4.get(s) || (ot.get(s) && ot.get(s).t === A.lastSlot('4h', now) ? ot.get(s) : null);
      if (tf === '4h') new4.set(s, {pU: d.pU, pR: d.pR, pD: d.pD, reg: d.reg, up: d.up, dn: d.dn, cs});
      const o1 = tf === '4h' ? prev.find(r => r.s === s && r.tf === '1h') : fourNow; let code1;
      if (tf === '1h' && fourNow && fourNow.cs) { let j = -1; const f = fourNow; code1 = LB.codes(d, cs, tf, t => { while (j + 1 < f.cs.length && f.cs[j + 1].t + A.MS['4h'] <= t) j++; return j < 0 || f.up[j] == null ? null : {pU: f.up[j], pD: f.dn[j], pR: 1 - f.up[j] - f.dn[j]}; }); }
      else code1 = LB.codes(d, cs, tf, tf === '1h' && fourNow ? t => t > A.lastSlot('4h', now) + A.MS['4h'] ? fourNow : null : null);
      { const p = old.s && old.s[s]; if (p) { const m = LB.decode(p.t0, M, p.b); code1 = [...code1].map((c, i) => { const q = m.get(cs[i].t); return q ? LB.enc(q.a, q.u ? 1 : 0, q.d ? 1 : 0) : c; }).join(''); } } // lo ya dicho no se cambia
      const h = LB.history(d, cs, tf, code1); sig[s] = {t0: cs[0].t, b: code1, n: h.length, w: h.filter(x => x.r > 0).length, z: +h.reduce((a, x) => a + x.r, 0).toFixed(3)};
      rows.push(Object.assign(A.row(s, tf, d, o1 || null, slot, A.territory(cs), cs), {e: d.est}));
      for (const x of L.log) if (x.s === s && x.tf === tf && !x.x) A.follow(x, d, cs, TRAIL); A.openTrade(L.log, s, tf, d, cs, tf === '1h' ? fourNow : null, now);
    } catch (e) { out.bad++; log(`${s} ${tf}: ${String(e.message || e).slice(0, 100)}`); } }
    if (rows.length < Math.min(5, list.length)) { log(`Atlas ${tf}: casi no hubo velas, se intenta en un rato`); continue; }
    out.news[tf] = A.news(prev, rows, tf); D.rows = D.rows.filter(r => r.tf !== tf).concat(rows); D.at[tf] = now; D.slot[tf] = slot; G[tf] = {slot, s: sig}; log(`Atlas ${tf}: ${rows.length} monedas, ${rows.filter(r => r.k === 'entrar').length} para entrar, ${out.news[tf].length} novedades, ${out.bad} sin dato`);
  }
  const done = L.log.filter(x => x.x); if (done.length > KEEP) { const cut = new Set(done.slice(0, done.length - KEEP + 500)); out.archive = [...cut]; L.log = L.log.filter(x => !cut.has(x)); }
  return out;
}
/* Plan A+ de cada moneda al cerrar cada vela de 1h, con las mismas reglas y velas que la tarjeta (los 3 estilos). Las zonas solo cambian cada 4h: se guardan en Z.
   Si faltan más de 1 de cada 5 monedas, la vela queda pendiente y se completa en la siguiente vuelta. */
const planDue = (D, now) => { const s = A.lastSlot('1h', now); return ((D && D.plan && D.plan.slot) || 0) < s && now - (s + A.MS['1h']) >= 6e4; };
async function plans(D, Z, code, codeP, syms, getK, now, log = () => {}) {
  const slot = A.lastSlot('1h', now), s4 = A.lastSlot('4h', now), old = (D.plan && D.plan.s) || {}, out = {}; let bad = 0; if (Z.slot !== s4) { Z.slot = s4; Z.s = {}; }
  for (const s of syms) { try {
    if (old[s] && old[s].t === slot) { out[s] = old[s]; continue; } const h1 = await getK(s, '1h'); if (h1.length < 260) continue; if (h1[h1.length - 1].t !== slot) { bad++; continue; }
    if (!Z.s[s]) { const cs = await getK(s, '4h'); if (cs.length < 260) continue; if (cs[cs.length - 1].t !== s4) { bad++; continue; } Z.s[s] = await LB.zones(codeP, s, cs, await LB.compute(code, s, '4h', cs, getK), getK); }
    const y = {}; for (const e of Object.keys(A.STY)) y[e] = A.slim(A.master(Z.s[s], h1, e), h1[h1.length - 1].c); if (y.Equilibrado) out[s] = {t: slot, y};
  } catch (e) { bad++; log(`plan ${s}: ${String(e.message || e).slice(0, 100)}`); } }
  const n = Object.keys(out).length; if (!n) return false; for (const s in old) if (!out[s] && old[s].t >= slot - A.MS['1h']) out[s] = old[s]; D.plan = {slot: bad > n / 4 ? 0 : slot, at: now, s: out};
  log(`Plan A+: ${n} monedas, ${Object.values(out).filter(x => x.y.Equilibrado && x.y.Equilibrado.open).length} con operación abierta, ${bad} sin dato`); return true;
}
/* Lo recién confirmado en Atlas, para que Nexus Pixel lo juzgue: entradas A+ de esta vela y señales de tendencia nuevas donde no hay A+ abierta */
function pixelCands(D, now) {
  const slot = A.lastSlot('1h', now), out = [], P = (D.plan && D.plan.s) || {}, op = s => P[s] && P[s].y.Equilibrado && P[s].y.Equilibrado.open; for (const s in P) { const o = P[s].t === slot && op(s); if (o && o.t === slot && !o.h) out.push({s, tf: '4h', side: o.d > 0 ? 'buy' : 'sell', sc: 5, src: 'Atlas A+', e: o.e, sl: o.sl, tp: o.tp2}); }
  for (const r of D.rows || []) if (r.k === 'entrar' && r.v < 1 && r.stp != null && r.t === A.lastSlot(r.tf, now) && now - (r.t + A.MS[r.tf]) < 40 * 6e4 && !op(r.s)) out.push({s: r.s, tf: r.tf, side: r.d > 0 ? 'buy' : 'sell', sc: r.a > 0 ? 5 : 4, src: 'Atlas', e: r.c, sl: r.stp, tp: r.c + 2 * (r.c - r.stp)}); return out; }
/* Los dos bots Atlas (simulación). Se crean una sola vez: si los borras, no vuelven */
function addBots(S, now) {
  const B = require('../botlab-engine.js'), made = []; S.bots = S.bots || [];
  for (const [k, color, icon] of [['atlas1h', '#35d39a', 'satelite'], ['atlas4h', '#efb549', 'astronauta']]) { if (S.bots.some(b => b.preset === k)) continue; const spec = B.normalizeSpec(B.PRESETS[k]()), v = B.validateSpec(spec); if (!v.ok) throw new Error(v.errors[0]);
    const b = {id: now.toString(36) + k, look: {color, icon}, uni: true, uniOn: true, preset: k, name: spec.name, desc: 'Sigue el plan de tu indicador Atlas en las 50 monedas del Screener.', status: 'draft', method: 'nova', createdAt: now, updatedAt: now, lastRunAt: null, mainV: 1, cycle: {enabled: false, everyHours: 12, bars: 4000, auto: true}, versions: [{v: 1, spec, at: now, note: 'Versión inicial: el plan de Atlas tal cual', origin: 'usuario', state: 'principal'}], runs: [], chat: [], sweeps: {}, paper: [],
      journal: [{t: now, kind: 'creación', text: `Bot creado: entra al cierre de la vela donde Atlas dice entrar${k === 'atlas1h' ? ' (si 4h no va al revés)' : ''}. Su stop sigue al precio y también sale si la IA ve la tendencia contraria.`}]}; S.bots.push(b); made.push(b); }
  return made;
}
async function ensureBots(admin, db) {
  const st = db.doc('server/atlas'), s = await st.get(); if (s.exists && s.data().bots) return; const uid = await require('./owner.js').ownerUid(admin, db); if (!uid) return; const ref = db.collection('users').doc(uid).collection('data').doc('botlab'), CPT = require('../botlab-compact.js'); let made = [];
  await db.runTransaction(async t => { const d = await t.get(ref); if (!d.exists) return; const T = LB.unz(d.data().items); made = addBots(T, Date.now()); if (!made.length) return; const str = CPT.pack(T); t.set(ref, {items: str.length > 850000 ? LB.gz(JSON.parse(str)) : str, act: true, updatedAt: admin.firestore.FieldValue.serverTimestamp()}); });
  await st.set({bots: true, at: Date.now()}, {merge: true}); console.log(`Bots Atlas creados: ${made.length}`);
}
async function main() {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT; if (!raw) return console.log('Sin FIREBASE_SERVICE_ACCOUNT'); const admin = require('firebase-admin'); admin.initializeApp({credential: admin.credential.cert(JSON.parse(raw))}); const db = admin.firestore(), pro = db.collection('pro'), now = Date.now();
  try { await ensureBots(admin, db); } catch (e) { console.log('bots Atlas: ' + String(e.message || e).slice(0, 160)); }
  const rd = await pro.doc('atlas_radar').get(), S = {D: rd.exists ? LB.unz(rd.data().items) : null}; if (!due(S.D, now).length && !planDue(S.D, now)) return console.log('Atlas: nada nuevo');
  const cd = await pro.doc('nova-atlas').get(), code = cd.exists && cd.data().code; if (!code) return console.log('Atlas: falta el código del indicador');
  const [l, g] = await Promise.all([pro.doc('atlas_log').get(), pro.doc('atlas_sig').get()]); S.L = l.exists ? LB.unz(l.data().items) : null; S.G = g.exists ? LB.unz(g.data().items) : null; // si no se puede leer, falla y no se pisa
  const MK = require('../markets.js'), DS = require('./discord-screener.js'), {botPushKey} = require('./bot-push-key.js'), key = botPushKey(raw), URL0 = process.env.PUSH_URL || 'https://vortex-push.soobroon.workers.dev'; try { MK.setStore(require('./candle-store.js').reader(db)); } catch {}
  const post = async b => { const r = await fetch(URL0 + '/ext/atlas', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify(Object.assign({key}, b)), signal: AbortSignal.timeout(25000)}); if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); };
  let want = []; try { want = (await post({want: 1})).syms || []; } catch (e) { console.log('avisos: ' + e.message); }
  const top = (await DS.topSymbols(50)).map(t => t.symbol), syms = [...new Set([...DS.MAJORS, ...top, ...want.filter(s => /^[A-Z0-9]{2,16}(USDT|USDC|BTC|ETH)$/.test(s))])].slice(0, 110), kc = new Map(), getK = (s, i) => { const k = s + '|' + i; if (!kc.has(k)) kc.set(k, DS.candles(s, i)); return kc.get(k); };
  if (due(S.D, now).length) await radar(); const nuevo = planDue(S.D, now); if (nuevo) await plan(); if (nuevo && !planDue(S.D, now)) try { await pixel(); } catch (e) { console.log('Nexus Pixel: ' + String(e.message || e).slice(0, 120)); }
  async function pixel() { // solo en la cuenta del creador: es la única que tiene Atlas en el Screener
    const c = pixelCands(S.D, now); if (!c.length || Date.now() - (A.lastSlot('1h', now) + A.MS['1h']) > 40 * 6e4) return; const uid = await require('./owner.js').ownerUid(admin, db), RQ = require('./radar-mine.js'), W = RQ.wire(db, key, URL0); if (!uid || !(await W.on(uid))) return;
    const x = await RQ.round({users: new Map([[uid, c]]), getK, st: await W.state(), ask: W.ask, load: W.load, store: W.store, send: W.send, now}); console.log(`Nexus Pixel en Atlas: ${x.cands} candidatas, ${x.found} oportunidades, ${x.sent} avisos`); }
  async function radar() {
  const r = await round(S, code, syms, getK, now, m => console.log(m)); if (!Object.keys(r.news).length) return;
  if (r.archive) await pro.doc('atlas_log_' + now).set({items: LB.gz({log: r.archive}), at: now});
  await pro.doc('atlas_sig').set({items: LB.gz(S.G), at: now}); await pro.doc('atlas_log').set({items: LB.gz(S.L), at: now}); await pro.doc('atlas_radar').set({items: LB.gz(S.D), at: now}); // el radar al final: si algo falla antes, se repite la ronda
  for (const tf in r.news) { if (!r.news[tf].length || Date.now() - (S.D.slot[tf] + A.MS[tf]) > (tf === '1h' ? 40 : 90) * 6e4) continue; try { const x = await post({tf, slot: S.D.slot[tf], news: r.news[tf]}); console.log(`avisos ${tf}: ${x.sent || 0} dispositivos`); } catch (e) { console.log('avisos: ' + e.message); } }
  }
  async function plan() { // aparte: si falla, el radar y los avisos ya quedaron guardados
    const p = await pro.doc('nova-plan').get(), codeP = p.exists && p.data().code; if (!codeP) return console.log('Plan A+: falta la fórmula'); const fs = require('fs'), F = require('path').join(require('os').tmpdir(), 'vx-atlas-z.json'), v = LB.tag(code + codeP); let Z = {}; try { Z = JSON.parse(fs.readFileSync(F, 'utf8')); } catch {} if (Z.v !== v) Z = {v};
    const t = Date.now(), D = S.D || (S.D = {rows: [], at: {}, slot: {}}); if (!(await plans(D, Z, code, codeP, syms, getK, now, m => console.log(m)))) return; await pro.doc('atlas_radar').set({items: LB.gz(D), at: now}); try { fs.writeFileSync(F, JSON.stringify(Z), {mode: 0o600}); } catch {} console.log(`Plan A+ guardado en ${Math.round((Date.now() - t) / 1000)} s`);
  }
}
if (require.main === module) main().then(() => process.exit(0)).catch(e => { console.log('Error:', String(e.message || e).slice(0, 200)); process.exit(1); });
module.exports = {round, due, addBots, plans, planDue, pixelCands};
