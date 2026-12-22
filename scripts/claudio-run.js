#!/usr/bin/env node
/* CLAUDIO · ejecución 24/7 en GitHub Actions (no depende de que tengas VORTEX abierto).
   MODE=tick    → cada hora: descarga velas 1 h cerradas y el libro de órdenes de Binance, pide a Jev UNA decisión por vela para todos los candidatos y avanza la sesión.
   MODE=nightly → cada noche: Brier, oportunidades perdidas y recalibración (solo probabilidades; los límites de riesgo no se tocan).
   · Lee users/<uid>/data/claudio (lo escribe la app: encendido, interruptor de emergencia, capital) y escribe users/<uid>/data/claudio_server.
   · Simulación con capital virtual: NO envía órdenes a ningún exchange ni usa claves de exchange.
   · Sin FIREBASE_SERVICE_ACCOUNT no hace nada. JEV_API_KEY (opcional) activa Jev real; sin ella usa el evaluador local con el mismo esquema. Nunca imprime secretos. */
'use strict';
const unz = v => typeof v === 'string' && v.startsWith('gz1:') ? require('zlib').gunzipSync(Buffer.from(v.slice(4), 'base64')).toString('utf8') : v;
const K = require('../claudio-core.js'), R = require('../claudio-candidates.js');
const BASES = ['https://data-api.binance.vision/api/v3', 'https://api.binance.com/api/v3'];
const MAX_DOC = 900000;

async function get(path, fx) {
  fx = fx || fetch; let last = null;
  for (const b of BASES) { try { const r = await fx(b + path); if (r.ok) return await r.json(); last = 'HTTP ' + r.status; if (r.status === 400) break; } catch (e) { last = e.message; } }
  throw new Error(last || 'sin respuesta');
}
function makeFeed(fx, now, tf) { // tf: temporalidad del agente (Claudio/Felipe 1h · Claudia 5m)
  tf = tf || '1h';
  const cache = new Map();
  return {
    candles: async (sym, n) => { const k = sym + n; if (!cache.has(k)) { const raw = await get(`/klines?symbol=${encodeURIComponent(sym)}&interval=${tf}&limit=${Math.min(1000, Math.max(100, n | 0))}`, fx); cache.set(k, raw.filter(d => d[6] < (now || Date.now())).map(d => ({t: d[0], o: +d[1], h: +d[2], l: +d[3], c: +d[4], v: +d[5]}))); } return cache.get(k); },
    book: async sym => { const d = await get(`/depth?symbol=${encodeURIComponent(sym)}&limit=20`, fx); return {t: now || Date.now(), bids: d.bids.map(x => [+x[0], +x[1]]), asks: d.asks.map(x => [+x[0], +x[1]])}; }
  };
}
function compact(s) { // mantiene el documento bajo el tope de Firestore (1 MiB) sin tocar el libro de operaciones
  let str = JSON.stringify(s); while (str.length > MAX_DOC && s.preds.length > 300) { s.preds.splice(0, Math.ceil(s.preds.length / 4)); str = JSON.stringify(s); }
  return str;
}
function summary(s, KK) { const st = (KK || K).stats(s); return {equity: st.equity, retPct: st.retPct, ddPct: st.ddPct, open: st.open, trades: st.n, lastT: s.lastT, by: s.lastBy, kill: !!s.kill, halted: !!s.halted, calibV: s.calib.v, minConf: s.adapt ? s.adapt.minConf : null, muted: s.adapt ? Object.keys(s.adapt.muted || {}) : []}; }
/* Por qué no entra: el motivo más común de la última decisión de cada moneda (para leerlo en el registro del Motor) */
function waitWhy(s) { const d = Object.entries(s.decisions || {}); if (!d.length) return 'sin decisiones todavía'; const c = {}; for (const [, x] of d) { const k = String(x.action === 'hold' ? x.why || 'espera' : x.action).replace(/\d+(\.\d+)? %/g, 'N %').replace(/[\d.]+ < /, 'N < '); c[k] = (c[k] || 0) + 1; } return Object.entries(c).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, v]) => `${v}× ${k}`).join(' · '); }
/* Una sesión: cfg = documento «claudio» de la app; prev = sesión anterior (o null). Devuelve la sesión avanzada. */
async function runOne(cfg, prev, mode, deps) {
  const now = deps.now || Date.now(), s = K.prepare(cfg, prev, now, R.symbols());
  if (mode === 'nightly') K.nightly(s, now);
  else await K.step(s, deps.feed, deps.evaluate, now);
  return s;
}
async function main() {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT, MODE = process.env.MODE === 'nightly' ? 'nightly' : 'tick';
  if (!raw) { console.log('FIREBASE_SERVICE_ACCOUNT no está configurado: no hay nada que hacer. (Ver INSTALL.md → Claudio)'); return; }
  let admin; try { admin = require('firebase-admin'); } catch { console.log('Falta firebase-admin (npm i --no-save firebase-admin)'); process.exit(1); }
  admin.initializeApp({credential: admin.credential.cert(JSON.parse(raw))}); const db = admin.firestore(), now = Date.now();
  const feeds = {}, feedOf = tf => feeds[tf] || (feeds[tf] = makeFeed(null, now, tf)), evaluate = K.jevEvaluator({apiKey: process.env.JEV_API_KEY || '', model: process.env.JEV_MODEL || 'jev-latest'});
  let n = 0;
  /* Agentes autónomos: Claudio y Felipe (mismo núcleo, otra estrategia y otros números). Cada uno tiene su configuración en tu documento «botlab»
     (botlab.claudio / botlab.felipe) y su sesión en data/<agente>_server. Felipe arranca encendido solo si Claudio está encendido y nunca se configuró. */
  // Claudia 5 minutos: gemela de Claudio en velas de 5 min, con su propia sesión (data/claudia_server). Agregarla no toca a Claudio ni a Felipe.
  const AGENTS = [{key: 'claudio', K, syms: R.symbols()}, {key: 'felipe', K: K.felipe, syms: K.FELIPE.symbols}, {key: 'claudia', K: K.claudia, syms: R.symbols()}];
  // Claudio, Felipe y Claudia son solo del creador de VORTEX (plans/{uid}.by = 'creador'): en ninguna otra cuenta corren ni avisan.
  // Se busca directo esa cuenta (1 lectura) en vez de revisar el plan de cada usuario (con muchos usuarios gastaba la cuota diaria de Firestore).
  let owners = []; try { owners = (await db.collection('plans').where('by', '==', 'creador').get()).docs.map(d => db.collection('users').doc(d.id)); } catch (e) { console.log('No se pudo buscar la cuenta del creador: ' + e.message); }
  for (const u of owners) {
    let items = null; try { const bd = await u.collection('data').doc('botlab').get(); if (bd.exists) items = JSON.parse(unz(bd.data().items) || '{}') || {}; } catch {}
    let claudioOn = false;
    for (const A of AGENTS) {
      const app = items ? items[A.key] || null : null;
      let legacy = null; if (A.key === 'claudio') { try { const cd = await u.collection('data').doc('claudio').get(); if (cd.exists) legacy = cd.data(); } catch {} }
      let cfg = app && app.cfg && (!legacy || (app.cfg.at || 0) >= (legacy.at || 0)) ? app.cfg : (legacy || null);
      if (A.key === 'claudio') claudioOn = !!(cfg && cfg.enabled);
      if ((A.key === 'felipe' || A.key === 'claudia') && !cfg && claudioOn) cfg = {enabled: true, capital: 10000, at: 0, auto: true};
      /* La app puede haber guardado tu cuenta sin la configuración de un agente (no es lo mismo que apagarlo: eso guarda enabled:false).
         Si ya venía operando aquí, sigue con el mismo capital: ningún bot se apaga solo. */
      let had = null; if (!cfg || (!cfg.enabled && !cfg.at)) { // sin fecha = valor de fábrica, no una decisión tuya
        try { const h = await u.collection('data').doc(A.key + '_server').get(); had = h.exists ? JSON.parse(h.data().s || 'null') : null; } catch {} if (had) { cfg = {enabled: true, capital: had.capital || 10000, at: 0, auto: true}; if (A.key === 'claudio') claudioOn = true; } }
      if (!cfg || !cfg.enabled) continue;
      const sd = await u.collection('data').doc(A.key + '_server').get(); let prev = null; if (sd.exists) { try { prev = JSON.parse(sd.data().s || 'null'); } catch {} }
      prev = A.K.newer(prev, app && app.s);
      try {
        const now2 = now, s = A.K.prepare(cfg, prev, now2, A.syms);
        if (MODE === 'nightly') A.K.nightly(s, now2); else await A.K.step(s, feedOf(A.K.TF), evaluate, now2);
        await u.collection('data').doc(A.key + '_server').set({s: compact(s), summary: summary(s, A.K), updatedAt: admin.firestore.FieldValue.serverTimestamp()}); n++;
        const sm = summary(s, A.K); console.log(`${A.K.NAME}: ${MODE} · patrimonio ${sm.equity.toFixed(2)} · ${sm.trades} operaciones · ${sm.open} abiertas · evaluador ${sm.by || '—'}${sm.kill ? ' · KILL' : ''}${sm.halted ? ' · DETENIDO' : ''}${sm.minConf ? ' · umbral ' + Math.round(sm.minConf * 100) + ' %' : ''}`);
        console.log(`  ${A.K.NAME} esperando/decidiendo: ${waitWhy(s)}`);
      } catch (e) { console.log(`Error en ${A.K.NAME}: ` + e.message); }
    }
  }
  console.log(`Agentes ${MODE}: ${n} sesión(es) actualizada(s).`);
}
if (require.main === module) main().catch(e => { console.error(e.message); process.exit(1); });
module.exports = {makeFeed, runOne, compact, summary, waitWhy};
