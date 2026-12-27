// Estudio diario de los bots del Screener (Nova 15 minutos, 1 hora y 4 horas): cada uno repasa miles de velas de cada moneda en SU temporalidad y guarda
// qué stop y take profit le quedan mejor y cómo le ha ido (data/botlab_learn_<id>). Lo aplica scripts/botlab-retrain.js en su siguiente vuelta. FORCE=1: sin esperar al día siguiente.
'use strict';
const B = require('../botlab-engine.js'), U = require('../botlab-universe.js'), {history} = require('./botlab-retrain.js'), {topSymbols} = require('./discord-screener.js'), zlib = require('zlib'); require('../nova-nexus.js');
const unz = v => typeof v === 'string' && v.startsWith('gz1:') ? zlib.gunzipSync(Buffer.from(v.slice(4), 'base64')).toString('utf8') : v;
(async () => {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT; if (!raw) return console.log('Sin FIREBASE_SERVICE_ACCOUNT');
  const admin = require('firebase-admin'); admin.initializeApp({credential: admin.credential.cert(JSON.parse(raw))}); const db = admin.firestore(); let top = null, done = 0, bad = 0;
  let docs; try { docs = (await db.collectionGroup('data').where('act', '==', true).get()).docs.filter(d => d.id === 'botlab' && d.ref.parent.parent); } catch { docs = []; for (const x of await db.collection('users').listDocuments()) { const d = await x.collection('data').doc('botlab').get(); if (d.exists) docs.push(d); } } // sin el índice «act»: se revisan todas
  for (const u of docs) {
    let S; try { S = JSON.parse(unz(u.data().items)); } catch { continue; }
    for (const b of (S.bots || []).filter(b => b && b.uni && b.uniOn !== false && b.status !== 'archived' && b.status !== 'paused')) {
      try { const ref = u.ref.parent.doc('botlab_learn_' + b.id), old = await ref.get(), now = Date.now(); if (process.env.FORCE !== '1' && old.exists && now - old.data().at < 23 * 36e5) continue;
        const spec = B.normalizeSpec(b.versions.find(v => v.v === b.mainV).spec); if (spec.learn === 'atlas') continue; // Atlas aprende por su lado (scripts/atlas-learn.js)
        top = top || (await topSymbols(50)).map(t => t.symbol); const sd = await u.ref.parent.doc('botlab_server_' + b.id).get(), D = sd.exists ? JSON.parse(unz(sd.data().items)) : {s: []};
        const L = await U.learn(spec, top.slice(0, spec.universe).concat(D.s.map(s => s.sym)), (s, i, n) => history(s, i, n, 17000), globalThis.NovaNexus, now); if (!L || Object.keys(L.by).length < 10) { console.log(`· ${spec.interval}: pocas velas, se queda lo anterior`); continue; }
        await ref.set({items: JSON.stringify(L), at: now}); done++; const v = Object.values(L.by); console.log(`· estudio ${spec.interval}: ${v.length} monedas · ${v.filter(x => x.h >= 0).length} con buen historial · en ${Math.round((Date.now() - now) / 1000)} s`);
      } catch (e) { bad++; console.log('· estudio: ' + String(e.message || e).slice(0, 160)); }
    } }
  console.log(`Estudios hechos: ${done}${bad ? ` · con falla: ${bad}` : ''}`); if (bad) process.exitCode = 1; // antes salía «ok» aunque ningún bot hubiera podido estudiar
})().catch(e => { console.log('Error:', String(e.message || e).slice(0, 200)); process.exit(1); });
