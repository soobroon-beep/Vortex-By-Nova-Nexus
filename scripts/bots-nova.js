// Crea en la cuenta del creador los bots Nova 15 minutos, Nova 1 hora y Nova 4 horas (encendidos, solo simulación) y borra los bots que él eligió quitar.
// Se corre a mano (.github/workflows/bots-nova.yml). APPLY=1 guarda; sin APPLY solo muestra. Se puede repetir: no duplica. Guarda antes una copia en data/botlab_respaldo.
'use strict';
const B = require('../botlab-engine.js'), CPT = require('../botlab-compact.js'), zlib = require('zlib'), {ownerUid} = require('./owner.js');
const unz = v => typeof v === 'string' && v.startsWith('gz1:') ? zlib.gunzipSync(Buffer.from(v.slice(4), 'base64')).toString('utf8') : v, gz = s => 'gz1:' + zlib.gzipSync(Buffer.from(s, 'utf8')).toString('base64');
const DROP = [b => b.preset === 'safe1h', b => /^Rebote BB en rango 4h$/.test(b.name || ''), b => !b.preset && /Se[ñn]ales iA 2\.7/.test(b.name || '')];
const NEW = [['nova15m', '#22d3ee', 'cometa'], ['nova1h', '#7c5cff', 'vortice'], ['nova4h', '#f0b90b', 'planeta']];
function change(S, now) { // puro: se prueba en tests/bots-nova.test.js
  const gone = [], made = []; S.deleted = S.deleted || {}; S.bots = S.bots || [];
  for (const f of DROP) { const l = S.bots.filter(f); if (l.length !== 1) continue; const b = l[0]; S.deleted[b.id] = Math.max(now, (b.updatedAt || 0) + 1); S.bots = S.bots.filter(x => x !== b); gone.push(b); }
  for (const [k, color, icon] of NEW) { if (S.bots.some(b => b.preset === k)) continue; const spec = B.normalizeSpec(B.PRESETS[k]()), v = B.validateSpec(spec); if (!v.ok) throw new Error(v.errors[0]);
    const b = {id: now.toString(36) + k, look: {color, icon}, uni: true, uniOn: true, preset: k, name: spec.name, desc: 'Copia las señales LONG y SHORT de tu indicador Nova Nexus en las 50 monedas del Screener.', status: 'draft', method: 'nova', createdAt: now, updatedAt: now, lastRunAt: null, mainV: 1,
      cycle: {enabled: false, everyHours: 12, bars: 4000, auto: true}, versions: [{v: 1, spec, at: now, note: 'Versión inicial: señales del indicador tal cual', origin: 'usuario', state: 'principal'}], runs: [], chat: [], sweeps: {}, paper: [],
      journal: [{t: now, kind: 'creación', text: 'Bot creado: entra al cierre de la vela donde Nova Nexus marca LONG o SHORT. TP1 → stop a la entrada, TP2 → stop al TP1, cierra en TP3.'}]};
    S.bots.push(b); made.push(b); }
  return {gone, made};
}
async function main() {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT; if (!raw) return console.log('Sin FIREBASE_SERVICE_ACCOUNT');
  const admin = require('firebase-admin'); admin.initializeApp({credential: admin.credential.cert(JSON.parse(raw))}); const db = admin.firestore(), APPLY = process.env.APPLY === '1';
  const uid = await ownerUid(admin, db); if (!uid) throw new Error('No se encontró la cuenta'); const col = db.collection('users').doc(uid).collection('data'), ref = col.doc('botlab');
  await db.runTransaction(async t => { const d = await t.get(ref); if (!d.exists) throw new Error('Sin bots'); const txt = unz(d.data().items), S = JSON.parse(txt), n0 = S.bots.length, r = change(S, Date.now());
    console.log(`Bots antes: ${n0} · se borran: ${r.gone.length} (${r.gone.map(b => b.name).join(' | ')}) · se crean: ${r.made.length} (${r.made.map(b => b.name).join(' | ')}) · quedan: ${S.bots.length}`); if (!APPLY || !(r.gone.length + r.made.length)) return;
    const str = CPT.pack(S); if (r.gone.length) t.set(col.doc('botlab_respaldo'), {items: gz(txt), at: Date.now()});
    t.set(ref, {items: str.length > 850000 ? gz(str) : str, act: true, updatedAt: admin.firestore.FieldValue.serverTimestamp()}); });
  console.log(APPLY ? 'Guardado en tu cuenta.' : '(Solo vista previa)');
  const F = JSON.parse(unz((await ref.get()).data().items)); for (const b of F.bots) if (b.uni) { const d = await col.doc('botlab_server_' + b.id).get(); if (!d.exists) { console.log(`${b.name}: el servidor aún no lo corre`); continue; } const D = JSON.parse(unz(d.data().items));
    console.log(`${b.name}: encendido ${D.on} · ${D.s.filter(s => !s.out).length} monedas · ${D.s.filter(s => s.open).length} abiertas · ${D.s.reduce((a, s) => a + s.ledger.length, 0)} cerradas · con error ${D.s.filter(s => s.err).length} · última vuelta hace ${Math.round((Date.now() - D.at) / 6e4)} min · ${Math.round(d.data().items.length / 1024)} KB · en observación ${D.s.filter(s => s.off).length} · estables operando: ${D.s.filter(s => !s.out && /USD/.test(s.sym.replace(/USDT$/, ''))).map(s => s.sym).join(', ') || 'ninguna'} · fuera de la lista con operación abierta: ${D.s.filter(s => s.out && s.open).map(s => s.sym).join(', ') || 'ninguna'}`); for (const n of (D.notes || []).slice(-8)) console.log('   nota: ' + n.text); }
}
if (require.main === module) main().catch(e => { console.log('Error:', String(e.message || e).slice(0, 200)); process.exit(1); });
module.exports = {change};
