// VORTEX · Avisos de los screeners que creó cada usuario, con la app cerrada.
// Lo lanza el Motor (scripts/motor.js) cada hora: al cerrar la vela de 1h (y la de 4h cuando toca) corre cada screener con avisos encendidos
// en las 50 criptos con más volumen y avisa solo de las señales que NACIERON en esa vela. Misma cuenta que el panel (scr-core.js), con velas cerradas.
// El registro de GitHub es público: aquí nunca se imprimen cuentas, nombres, reglas ni monedas de nadie.
'use strict';
const C = require('../scr-core.js'), MS = {'1h': 36e5, '4h': 144e5}, LATE = {'1h': 35, '4h': 90}, TOP = 50, BUDGET = 20 * 6e4;
const dueTfs = (slots, now) => ['1h', '4h'].filter(tf => { const s = Math.floor(now / MS[tf]); return s > (+(slots || {})[tf] || 0) && (now - s * MS[tf]) / 6e4 <= LATE[tf]; });
const wants = (d, tf) => d.av.on && (tf === '1h' ? d.av.h1 : d.av.h4), allowed = (d, plan) => plan === 'dev' || plan === 'infinity' || (plan === 'plus' && C.needs(d) === 'plus');
const base = s => s.replace(/USDT$/, '');
/* Texto del aviso: una sola notificación por screener y temporalidad */
function msgOf(d, tf, hits) { const p = (side, t) => { const l = hits.filter(h => h.side === side).map(h => base(h.s)); return l.length ? `${t}: ${l.slice(0, 8).join(', ')}${l.length > 8 ? ` y ${l.length - 8} más` : ''}` : ''; }; return {title: `${d.name} · ${tf}`, body: [p('buy', 'Long'), p('sell', 'Short')].filter(Boolean).join('\n'), tag: `scr-${d.id}-${tf}`}; }
/* Una ronda. users: [{uid, plan, items}] · getK(sym, tf) → velas cerradas · run(uid, sid, ajustes, sym, tf, velas) · send(uid, msgs)
   Las reglas iguales de varias personas se calculan una sola vez; las que usan un indicador, una vez por cuenta. */
async function round({users, tfs, syms, now, getK, run, send, nova, log = () => {}, onCands}) {
  const out = {screeners: 0, sent: 0, failed: 0, cut: 0}, end = Date.now() + BUDGET, memo = new Map(), jobs = [];
  for (const u of users) for (const x of C.merge(u.items, []).filter(x => !x.del).slice(0, C.MAX)) if (allowed(x, u.plan)) jobs.push({u, d: x, sids: C.sidsOf(x)});
  jobs.sort((a, b) => a.sids.length - b.sids.length); // primero lo rápido (solo reglas)
  const msgs = new Map();
  for (const tf of tfs) { const last = Math.floor(now / MS[tf]) * MS[tf] - MS[tf];
    for (const j of jobs) { if (!wants(j.d, tf) && !j.u.pix) continue; if (Date.now() > end) { out.cut++; continue; } out.screeners++;
      const k = [tf, j.sids.length ? j.u.uid : '', JSON.stringify([j.d.long, j.d.short, j.d.inputs])].join('|');
      if (!memo.has(k)) memo.set(k, await (async () => { const hits = []; let bad = 0; for (const s of syms) { if (Date.now() > end) { out.cut++; break; } let cs; try { cs = await getK(s, tf); } catch { continue; } if (!cs || cs.length < 60 || cs[cs.length - 1].t !== last) continue; // sin la vela recién cerrada no se inventa nada
          try { const user = await C.userSeries(j.d, cs.length, (sid, inp) => run(j.u.uid, sid, inp, s, tf, cs)), g = C.signal(cs, j.d, {nova, user}); bad = 0; if (g && g.ago === 0) hits.push({s, side: g.side}); } catch { if (++bad >= 4) { out.failed++; break; } } } return hits; })());
      const hits = await memo.get(k); if (hits.length && j.u.pix && onCands) onCands(j.u.uid, hits.map(h => ({s: h.s, tf, side: h.side, sc: 3.5, src: j.d.name}))); if (hits.length && wants(j.d, tf)) (msgs.get(j.u.uid) || msgs.set(j.u.uid, []).get(j.u.uid)).push(msgOf(j.d, tf, hits)); } }
  for (const [uid, l] of msgs) for (let i = 0; i < l.length; i += 6) { try { const r = await send(uid, l.slice(i, i + 6)); out.sent += (r && r.sent) || 0; } catch { out.failed++; } }
  return out;
}
async function main() {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT; if (!raw) return console.log('Sin FIREBASE_SERVICE_ACCOUNT'); const admin = require('firebase-admin'); admin.initializeApp({credential: admin.credential.cert(JSON.parse(raw))}); const db = admin.firestore(), now = Date.now();
  const st = db.doc('server/scr_mine'), sn = await st.get(), slots = (sn.exists && sn.data().slots) || {}, tfs = dueTfs(slots, now); if (!tfs.length) return console.log('Screeners propios: nada nuevo');
  let docs; try { docs = (await db.collectionGroup('data').where('act', '==', true).get()).docs.filter(d => d.id === 'screeners' && d.ref.parent.parent); } catch { docs = []; for (const u of await db.collection('users').listDocuments()) { const d = await u.collection('data').doc('screeners').get(); if (d.exists && d.data().act) docs.push(d); } }
  const mark = () => st.set({slots: Object.assign(slots, Object.fromEntries(tfs.map(tf => [tf, Math.floor(now / MS[tf])]))), at: now}); if (!docs.length) { await mark(); return console.log('Screeners propios: nadie tiene avisos encendidos'); }
  const {botPushKey} = require('./bot-push-key.js'), key = botPushKey(raw), URL0 = process.env.PUSH_URL || 'https://vortex-push.soobroon.workers.dev', RQ = require('./radar-mine.js'), RM = RQ.wire(db, key, URL0), cands = new Map();
  const {planOf} = require('./usage.js'), users = []; for (const d of docs) { const uid = d.ref.parent.parent.id; let plan = 'free', items = []; try { const p = await db.collection('plans').doc(uid).get(); plan = planOf(p.exists ? p.data() : null); items = JSON.parse(d.data().items || '[]'); } catch {} if (plan !== 'free') users.push({uid, plan, items, pix: (plan === 'dev' || plan === 'infinity') && await RM.on(uid)}); }
  const MK = require('../markets.js'), DS = require('./discord-screener.js'), IA = require('./ind-alerts.js'); try { MK.setStore(require('./candle-store.js').reader(db)); } catch {}
  require('../nova-nexus.js'); const getScript = IA.makeScripts(db), kc = new Map(), getK = (s, tf) => { const k = s + '|' + tf; if (!kc.has(k)) kc.set(k, DS.candles(s, tf)); return kc.get(k); };
  await mark(); // antes de avisar: si algo falla a medias, no se repite el mismo aviso
  const r = await round({users, tfs, syms: (await DS.topSymbols(TOP)).map(t => t.symbol), now, getK, nova: globalThis.NovaNexus, log: console.log, onCands: (uid, l) => cands.set(uid, (cands.get(uid) || []).concat(l)),
    run: async (uid, sid, inputs, sym, tf, cs) => { const sc = await getScript(uid, sid); if (!sc) throw new Error('sin indicador'); return IA.pineRun(sc.code, cs, {inputs, interval: tf, symbol: sym, name: sc.name, timeLimitMs: 15000, logLabels: true}, getK); },
    send: async (uid, msgs) => { const x = await fetch(URL0 + '/bot-push', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({key, uid, kind: 'scr', msgs}), signal: AbortSignal.timeout(25000)}); if (!x.ok) throw new Error('HTTP ' + x.status); return x.json(); }});
  console.log(`Screeners propios ${tfs.join(' y ')}: ${r.screeners} revisados, ${r.sent} avisos entregados, ${r.failed} con falla${r.cut ? `, ${r.cut} sin tiempo` : ''}`);
  if (cands.size) try { const x = await RQ.round({users: cands, getK, st: await RM.state(), ask: RM.ask, load: RM.load, store: RM.store, send: RM.send, now}); console.log(`Nexus Pixel en screeners propios: ${x.cands} candidatas, ${x.found} oportunidades, ${x.sent} avisos`); } catch (e) { console.log('Nexus Pixel: ' + String(e.message || e).slice(0, 120)); }
}
if (require.main === module) main().then(() => process.exit(0)).catch(e => { console.log('Error:', String(e.message || e).slice(0, 200)); process.exit(1); });
module.exports = {round, dueTfs, msgOf, allowed};
