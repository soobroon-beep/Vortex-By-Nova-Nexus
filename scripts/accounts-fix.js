// VORTEX · Planes de prueba del creador (p. ej. una cuenta para ver cómo se ve el plan Plus).
// Lo corre .github/workflows/plan-grants.yml (al subir cambios a scripts/plan-grants.json, a mano, o cada 6 horas por si esa
// cuenta inicia sesión por primera vez después).
// scripts/plan-grants.json trae el sha-256 del correo (el correo NO se publica en el repo) y el plan.
// Se escribe SOLO en plans/{uid} de esas cuentas, como trialTier/trialEnd: lo mismo que ya entienden el servidor (planTier) y la app (docTier).
// No toca ninguna otra cuenta ni ningún otro dato. Imprime solo conteos (ni correos ni uids completos).
'use strict';
const crypto = require('crypto');
const fs = require('fs'), path = require('path');
const OWNER = 'a8d56a29aa7c5208d7748a84e75e4b14c713c521136174e8a652b7a76ac19b28'; // sha-256 del correo del creador (igual que plans.js)
const sha = e => crypto.createHash('sha256').update(String(e || '').trim().toLowerCase()).digest('hex');
const RANK = {free: 0, plus: 1, infinity: 2};
const grantPatch = (tier, now) => ({trialTier: tier, trialEnd: now + 3650 * 864e5, comp: 'prueba-creador'}); // ~10 años; para quitarlo, borra la línea del archivo y pon trialEnd a 0 a mano
function bestTier(cur, tier, now) {
  const ref = cur.refTier && (!cur.refEnd || +cur.refEnd > now) ? cur.refTier : 'free', pay = cur.payTier && +cur.payEnd > now - 864e5 ? cur.payTier : 'free';
  return [ref, pay, tier].reduce((a, b) => (RANK[b] || 0) > (RANK[a] || 0) ? b : a, 'free');
}
function readGrants(file) {
  let g = []; try { g = JSON.parse(fs.readFileSync(file, 'utf8')).grants || []; } catch {}
  return g.filter(x => x && /^[a-f0-9]{64}$/.test(x.h) && RANK[x.tier] > 0 && x.h !== OWNER);
}

async function main() {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT; if (!raw) return console.log('Sin FIREBASE_SERVICE_ACCOUNT');
  const grants = readGrants(path.join(__dirname, 'plan-grants.json')); if (!grants.length) return console.log('No hay planes de prueba.');
  const admin = require('firebase-admin'); admin.initializeApp({credential: admin.credential.cert(JSON.parse(raw))});
  const db = admin.firestore(), auth = admin.auth(), now = Date.now(), byHash = new Map(grants.map(g => [g.h, g.tier])), found = new Map();
  let tok; do { const r = await auth.listUsers(1000, tok); for (const u of r.users) { const t = byHash.get(sha(u.email)); if (t) found.set(u.uid, t); } tok = r.pageToken; } while (tok);
  for (const [uid, tier] of found) {
    const ref = db.collection('plans').doc(uid), cur = (await ref.get()).data() || {};
    if (cur.trialTier === tier && +cur.trialEnd > now + 300 * 864e5) { console.log(`Plan ${tier}: ya estaba activo (${uid.slice(0, 4)}…)`); continue; }
    await ref.set(Object.assign(grantPatch(tier, now), {tier: bestTier(cur, tier, now), at: now}), {merge: true});
    console.log(`Plan ${tier}: activado (${uid.slice(0, 4)}…)`);
  }
  const pending = grants.length - found.size; if (pending > 0) console.log(`${pending} cuenta(s) de prueba aún no han iniciado sesión en VORTEX: se activa en la siguiente corrida después de que entren.`);
}
if (require.main === module) main().catch(e => { console.error(e.message); process.exit(1); });
module.exports = {grantPatch, bestTier, readGrants, sha};
