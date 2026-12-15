// Estado de tus bots de Nova Bot Lab (solo lectura): si están encendidos, si el servidor los avanza y si se reentrenan.
// Se corre a mano (.github/workflows/bots-status.yml). No imprime cuentas, correos ni montos: solo nombres de bots, estados, fechas y conteos.
'use strict';
const unz = v => typeof v === 'string' && v.startsWith('gz1:') ? require('zlib').gunzipSync(Buffer.from(v.slice(4), 'base64')).toString('utf8') : v;
const ago = t => t ? ((Date.now() - t) / 36e5).toFixed(1) + ' h' : '—';
(async () => {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT; if (!raw) { console.log('Sin FIREBASE_SERVICE_ACCOUNT'); return; }
  const admin = require('firebase-admin'); admin.initializeApp({credential: admin.credential.cert(JSON.parse(raw))}); const db = admin.firestore();
  try { const pro = await db.collection('pro').get(); console.log('Scripts PRO en el servidor: ' + pro.docs.map(d => d.id + (d.data().code ? '' : ' (vacío)')).join(', ')); } catch (e) { console.log('Scripts PRO: ' + e.message); }
  try { // salud del servidor: latido del Motor, Screener y velas propias de VORTEX
    const mo = (await db.doc('server/motor').get()).data() || {}; console.log(`Motor: último latido hace ${mo.beat ? Math.round((Date.now() - mo.beat) / 6e4) + ' min' : '—'} · franjas del Screener ${JSON.stringify(mo.scr || {})}`);
    for (const id of ['BTCUSDT_15m', 'BTCUSDT_1h', 'ETHUSDT_4h', 'SOLUSDT_1h']) { const c = (await db.doc('candles/' + id).get()).data(); console.log(`Velas de VORTEX ${id}: ${c ? `${c.n} velas · fuente ${c.src} · guardadas hace ${Math.round((Date.now() - c.at) / 6e4)} min` : 'aún no hay'}`); }
  } catch (e) { console.log('Salud del servidor: ' + e.message); }
  const users = await db.collection('users').listDocuments(); let n = 0;
  for (const u of users) {
    { let pl = {}; try { pl = (await db.collection('plans').doc(u.id).get()).data() || {}; } catch {} if (pl.by !== 'creador') continue; } // los registros de GitHub son públicos: solo la cuenta del creador, nunca bots de otras personas
    const bd = await u.collection('data').doc('botlab').get(); if (!bd.exists) continue; let S; try { S = JSON.parse(unz(bd.data().items) || '{}'); } catch (e) { console.log('botlab ilegible:', e.message); continue; }
    const sd = await u.collection('data').doc('botlab_server').get(), srv = sd.exists ? sd.data() : {};
    { const sc = await u.collection('data').doc('scripts').get(); let it = sc.exists ? sc.data().items || '' : '', gz = typeof it === 'string' && it.startsWith('gz1:'); try { if (gz) it = require('zlib').gunzipSync(Buffer.from(it.slice(4), 'base64')).toString('utf8'); const v = JSON.parse(it || '[]'), l = Array.isArray(v) ? v : v.items || []; console.log(`Mis indicadores: ${l.length} scripts${gz ? ' (guardados comprimidos)' : ''} · ${l.map(x => x.id + ' «' + x.name + '»').join(', ')}`); } catch (e) { console.log('Mis indicadores: ilegibles · ' + e.message); } }
    const upd = bd.data().updatedAt && bd.data().updatedAt.toMillis ? bd.data().updatedAt.toMillis() : 0, kb = Math.round(JSON.stringify(bd.data()).length / 1024);
    console.log(`\n=== Cuenta ${++n}: ${(S.bots || []).length} bots · documento ${kb} KB · guardado por la app hace ${ago(upd)} · servidor: ${Object.keys(srv.results || {}).length} reentrenos, ${Object.keys(srv.paper || {}).length} con paper`);
    { // en qué se va el espacio (solo tamaños y conteos)
      const K = x => Math.round(JSON.stringify(x === undefined ? null : x).length / 1024), q = {}; console.log(`  Espacio: bots ${K(S.bots)} KB · Claudio ${K(S.claudio)} · Felipe ${K(S.felipe)} · Claudia ${K(S.claudia)} · borrados ${Object.keys(S.deleted || {}).length} · resto ${K(Object.assign({}, S, {bots: 0, claudio: 0, felipe: 0, claudia: 0, deleted: 0}))} · servidor ${K(srv)} KB (paper ${K(srv.paper)}, resultados ${K(srv.results)}, memoria ${K(srv.brainMem)})`);
      for (const ag of ['claudio', 'felipe', 'claudia']) { const cf = (await u.collection('data').doc(ag).get()).data() || {}, as = (await u.collection('data').doc(ag + '_server').get()).data() || {}, l = S[ag] || {}; console.log(`  ${ag}: cuenta ${cf.enabled} · en botlab ${l.cfg ? l.cfg.enabled : '—'} · cambio hace ${ago(cf.at)} · resumen ${JSON.stringify(Object.assign({}, as.summary || {}, {equity: undefined}))} · servidor hace ${ago(as.updatedAt && as.updatedAt.toMillis ? as.updatedAt.toMillis() : 0)}`); }
      for (const b of S.bots || []) { const st = {}; for (const x of b.paper || []) st[x.status] = (st[x.status] || 0) + 1; console.log(`  · ${b.name} [${b.status}] ${K(b)} KB = simulaciones ${K(b.paper)} (${JSON.stringify(st)}, libros ${K((b.paper || []).map(x => x.ledger))}, curvas ${K((b.paper || []).map(x => x.curve))}, reglas ${K((b.paper || []).map(x => x.spec))}, notas ${K((b.paper || []).map(x => [x.notes, x.gaps]))}) + pruebas ${K(b.runs)} + versiones ${K(b.versions)} (${(b.versions || []).length}) + servidor ${K(b.server)} + diario ${K(b.journal)} + chat ${K(b.chat)} · cambió hace ${ago(b.updatedAt)} · avisada v${b.upSeen || '—'} · detenidas ${(b.paper || []).filter(x => x.status === 'running' && x.halted).length}`);
        for (const h of (b.journal || []).filter(h => /apag|paus|archiv|reactiv|reanud|encend|deten|iniciada|reinici/i.test((h.kind || '') + ' ' + (h.text || ''))).slice(-6)) console.log(`      (hace ${ago(h.t)}) ${String(h.text || '').slice(0, 170)}`); }
      continue;
    }
    for (const b of S.bots || []) {
      const c = b.cycle || {}, r = (srv.results || {})[b.id], sp = (srv.paper || {})[b.id] || [];
      { const mv = (b.versions || []).find(v => v.v === b.mainV), sids = new Set(); const sp0 = mv && mv.spec; if (sp0) for (const g of [sp0.entry, sp0.exit]) for (const sd of ['long', 'short']) for (const cc of (g && g[sd]) || []) for (const x of [cc.a, cc.b]) if (x && x.k === 'user') sids.add(x.sid + ' «' + (x.sname || '') + '»'); if (sids.size) console.log('    usa tus indicadores: ' + [...sids].join(', ')); }
      console.log(`- ${b.name} [${b.status}]${b.preset ? ' preset ' + b.preset : ''} · v${b.mainV} · ciclo de mejora: ${c.enabled ? 'SÍ cada ' + (c.everyHours || 24) + ' h' : 'no'}${c.auto ? ' (aplica solo)' : ''}`);
      if (r) console.log(`    último reentreno del servidor: hace ${ago(r.at)} · ${r.status} · decisión ${r.decision || '—'}${r.reason ? ' · ' + String(r.reason).slice(0, 120) : ''}${r.monitor ? ` · ${r.monitor.n} ops de prueba, veredicto ${r.monitor.verdict}` : ''}${r.applied ? ` · aplicada sola como v${r.applied.v}` : ''}`);
      if (r && (r.reasons || []).length) console.log('      por qué: ' + r.reasons.slice(0, 3).map(x => String(x).slice(0, 140)).join(' | '));
      if (r && r.brain) console.log(`      cerebro: ideas probadas ${(r.brain.tried || []).length}${r.brain.error ? ' · error ' + String(r.brain.error).slice(0, 100) : ''}`);
      for (const s of b.paper || []) { const ss = sp.find(x => x.id === s.id); console.log(`    paper ${s.spec && s.spec.symbol} ${s.spec && s.spec.interval} [${s.status}] · última vela (app) hace ${ago(s.last && s.last.t)} · (servidor) hace ${ago(ss && ss.last && ss.last.t)} · ${(s.ledger || []).length} cierres (app) / ${ss ? (ss.ledger || []).length : '—'} (servidor)${s.err ? ' · error: ' + String(s.err).slice(0, 100) : ''}${ss && ss.err ? ' · error servidor: ' + String(ss.err).slice(0, 100) : ''}`); }
      const hist = (b.journal || []).filter(h => /reentren|mejora|propuesta|aplic|versi/i.test((h.kind || '') + ' ' + (h.text || ''))).slice(-4);
      for (const h of hist) console.log(`    diario (hace ${ago(h.t)}): ${String(h.text || '').slice(0, 150)}`);
    }
  }
})().catch(e => { console.log('Error:', e.message); process.exit(1); });
